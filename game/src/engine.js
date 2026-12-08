// Match engine: players, ball physics, AI, rules (goals, throw-ins, corners,
// goal kicks, fouls), the clock and full-time. Pure simulation; rendering reads it.
'use strict';

const Engine = {
  state: 'menu',           // menu | kickoff | play | goal | reset | fulltime
  paused: false,
  difficulty: 'normal',
  diff: DIFFICULTY.normal,
  clock: 0,
  score: { azure: 0, crimson: 0 },
  players: [],
  ball: { x: PITCH.cx, y: PITCH.cy, vx: 0, vy: 0, owner: null, lastTouch: null, receiver: null, shotOnTarget: false, spin: 0 },
  active: null,            // human-controlled Azure player
  stateT: 0,               // time left in kickoff/goal/reset states
  banner: '',
  bannerSub: '',
  resetKind: '',
  kickoffTeam: 'azure',
  charge: 0,
  prevShootHeld: false,
  confetti: [],
  events: [],
  stats: null,
  shake: 0,

  freshStats() {
    return {
      shots: { azure: 0, crimson: 0 }, onTarget: { azure: 0, crimson: 0 },
      saves: { azure: 0, crimson: 0 }, fouls: { azure: 0, crimson: 0 },
      possession: { azure: 0, crimson: 0 },
    };
  },

  homeOf(teamId, slot) {
    const f = FORMATION[slot];
    const fx = teamId === 'azure' ? f.fx : 1 - f.fx;
    return { x: PITCH.x + fx * PITCH.w, y: PITCH.y + f.fy * PITCH.h };
  },

  createPlayers() {
    this.players = [];
    for (const teamId of ['azure', 'crimson']) {
      FORMATION.forEach((f, slot) => {
        const home = this.homeOf(teamId, slot);
        this.players.push({
          id: `${teamId}-${slot}`, team: teamId, role: f.role, slot,
          x: home.x, y: home.y, vx: 0, vy: 0, home,
          face: teamId === 'azure' ? 0 : Math.PI,
          tackleCd: 0, thinkT: Rng.range(0, 0.25), stun: 0, lunge: 0, holdT: 0, receiveT: 0,
          runPhase: Rng.range(0, 6.28),
        });
      });
    }
  },

  byId(id) { return this.players.find((p) => p.id === id); },
  teamPlayers(teamId) { return this.players.filter((p) => p.team === teamId); },
  goalOf(teamId) { // the goal this team attacks
    return teamId === 'azure'
      ? { x: PITCH.right, y: PITCH.cy }
      : { x: PITCH.x, y: PITCH.cy };
  },
  ownGoalOf(teamId) { return this.goalOf(teamId === 'azure' ? 'crimson' : 'azure'); },

  startMatch(difficulty, seed) {
    this.difficulty = difficulty || 'normal';
    this.diff = DIFFICULTY[this.difficulty];
    Rng.reseed(seed == null ? 1 : seed);
    this.score = { azure: 0, crimson: 0 };
    this.clock = 0;
    this.stats = this.freshStats();
    this.events = [];
    this.createPlayers();
    this.kickoffTeam = 'azure';
    this.setupKickoff('azure');
    this.state = 'kickoff';
    this.stateT = 1.4;
    this.banner = 'KICK OFF';
    this.bannerSub = `${TEAMS.azure.name} vs ${TEAMS.crimson.name} · ${this.diff.label}`;
    Sound.whistle(1);
    this.log('kickoff', { team: 'azure' });
  },

  setupKickoff(teamId) {
    for (const p of this.players) {
      const h = this.homeOf(p.team, p.slot);
      p.x = h.x; p.y = h.y; p.vx = 0; p.vy = 0; p.stun = 0; p.lunge = 0;
      p.face = p.team === 'azure' ? 0 : Math.PI;
    }
    const fw = this.byId(`${teamId}-4`);
    fw.x = PITCH.cx - TEAMS[teamId].attackDir * 18;
    fw.y = PITCH.cy;
    this.ball.x = PITCH.cx; this.ball.y = PITCH.cy;
    this.ball.vx = 0; this.ball.vy = 0;
    this.ball.owner = fw; this.ball.lastTouch = teamId;
    this.ball.receiver = null; this.ball.shotOnTarget = false;
    if (teamId === 'azure') this.active = fw;
    else this.active = this.byId('azure-3');
  },

  log(type, data) { this.events.push(Object.assign({ type, t: this.clock }, data || {})); },

  // ---------- actions ----------
  passBall(p, aim) {
    const mates = this.teamPlayers(p.team).filter((m) => m !== p && m.role !== 'GK');
    if (!mates.length) return;
    let best = null, bestScore = -Infinity;
    for (const m of mates) {
      const dx = m.x - p.x, dy = m.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const align = aim ? (dx / d) * aim.x + (dy / d) * aim.y : 0;
      const forward = (dx / d) * TEAMS[p.team].attackDir;
      const score = align * 2.2 + forward * 0.9 - d / 900 + Rng.range(0, 0.05);
      if (score > bestScore) { bestScore = score; best = m; }
    }
    const lead = 0.28;
    const tx = best.x + best.vx * lead, ty = best.y + best.vy * lead;
    const dx = tx - this.ball.x, dy = ty - this.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    const speed = Math.max(330, Math.min(560, d * 1.9));
    this.ball.vx = (dx / d) * speed; this.ball.vy = (dy / d) * speed;
    this.ball.owner = null; this.ball.receiver = best; this.ball.lastTouch = p.team;
    this.ball.shotOnTarget = false;
    p.face = Math.atan2(dy, dx);
    Sound.pass();
    this.log('pass', { team: p.team, from: p.id, to: best.id });
  },

  shootBall(p, charge, aimAngle) {
    const goal = this.goalOf(p.team);
    let angle = aimAngle;
    if (angle == null) angle = Math.atan2(goal.y - p.y, goal.x - p.x);
    const isHuman = p === this.active && p.team === 'azure';
    const spread = isHuman
      ? (charge > 0.85 ? 0.09 : 0.02)
      : this.diff.shotSpread;
    angle += Rng.range(-spread, spread);
    const speed = isHuman ? 500 + charge * 560 : this.diff.shotSpeed * Rng.range(0.92, 1.08);
    this.ball.vx = Math.cos(angle) * speed;
    this.ball.vy = Math.sin(angle) * speed;
    this.ball.owner = null; this.ball.receiver = null; this.ball.lastTouch = p.team;
    // On target if the trajectory crosses the goal line inside the mouth.
    const tGoal = (goal.x - this.ball.x) / (this.ball.vx || 0.0001);
    const yAt = this.ball.y + this.ball.vy * tGoal;
    this.ball.shotOnTarget = tGoal > 0 && yAt > GOAL.top && yAt < GOAL.bottom;
    this.stats.shots[p.team]++;
    if (this.ball.shotOnTarget) this.stats.onTarget[p.team]++;
    p.face = angle;
    Sound.kick(charge);
    this.log('shot', { team: p.team, by: p.id, onTarget: this.ball.shotOnTarget });
  },

  tackle(p) {
    if (p.tackleCd > 0 || this.state !== 'play') return;
    p.tackleCd = TACKLE_COOLDOWN;
    const carrier = this.ball.owner;
    const dx = this.ball.x - p.x, dy = this.ball.y - p.y;
    const d = Math.hypot(dx, dy);
    p.lunge = 0.22;
    p.face = Math.atan2(dy, dx);
    p.vx += (dx / (d || 1)) * 260; p.vy += (dy / (d || 1)) * 260;
    Sound.tackle();
    if (carrier && carrier.team !== p.team && carrier.receiveT > 0) {
      // Fresh reception: the carrier shields the ball through the first touch.
      this.log('tackle', { team: p.team, by: p.id, won: false });
      return;
    }
    if (carrier && carrier.team !== p.team && d < TACKLE_RANGE + 16) {
      // From behind the carrier a tackle is usually a foul.
      const behind = Math.cos(carrier.face) * (p.x - carrier.x) + Math.sin(carrier.face) * (p.y - carrier.y) < -6;
      if (behind && Rng.chance(0.7)) { this.foul(p, carrier); return; }
      this.ball.owner = p; this.ball.lastTouch = p.team; this.ball.receiver = null;
      carrier.stun = 0.35;
      if (p.team === 'azure') this.active = p;
      this.log('tackle', { team: p.team, by: p.id, won: true });
    } else if (carrier && carrier.team !== p.team && d < TACKLE_RANGE + 42 && Rng.chance(0.35)) {
      this.foul(p, carrier); // lunged through the man, missed the ball
    } else {
      this.log('tackle', { team: p.team, by: p.id, won: false });
    }
  },

  foul(offender, victim) {
    this.stats.fouls[offender.team]++;
    this.log('foul', { team: offender.team, by: offender.id });
    Sound.whistle(2);
    this.beginReset('freekick', victim.team, this.ball.x, this.ball.y,
      'FOUL', `Free kick to ${TEAMS[victim.team].name}`);
  },

  switchActive() {
    const cands = this.teamPlayers('azure').filter((p) => p.role !== 'GK')
      .sort((a, b) => this.distToBall(a) - this.distToBall(b));
    if (!cands.length) return;
    this.active = cands[0] === this.active && cands[1] ? cands[1] : cands[0];
    this.log('switch', { to: this.active.id });
  },

  distToBall(p) { return Math.hypot(p.x - this.ball.x, p.y - this.ball.y); },

  beginReset(kind, teamId, x, y, banner, sub) {
    this.state = 'reset';
    this.resetKind = kind;
    this.stateT = 1.25;
    this.banner = banner; this.bannerSub = sub || '';
    this.ball.x = Math.max(PITCH.x + 10, Math.min(PITCH.right - 10, x));
    this.ball.y = Math.max(PITCH.y + 10, Math.min(PITCH.bottom - 10, y));
    this.ball.vx = 0; this.ball.vy = 0; this.ball.receiver = null; this.ball.shotOnTarget = false;
    const taker = kind === 'goalkick'
      ? this.byId(`${teamId}-0`)
      : this.teamPlayers(teamId).filter((p) => p.role !== 'GK')
          .sort((a, b) => this.distToBall(a) - this.distToBall(b))[0];
    taker.x = this.ball.x - TEAMS[teamId].attackDir * 16;
    taker.y = this.ball.y;
    taker.vx = 0; taker.vy = 0;
    this.ball.owner = taker; this.ball.lastTouch = teamId;
    // Opponents retreat from the restart spot.
    for (const p of this.players) {
      if (p.team === teamId || p === taker) continue;
      const dx = p.x - this.ball.x, dy = p.y - this.ball.y;
      const d = Math.hypot(dx, dy);
      if (d < 78) {
        const push = (78 - d) || 1;
        p.x += (dx / (d || 1)) * push; p.y += (dy / (d || 1)) * push;
        p.x = Math.max(PITCH.x + 14, Math.min(PITCH.right - 14, p.x));
        p.y = Math.max(PITCH.y + 14, Math.min(PITCH.bottom - 14, p.y));
      }
    }
    if (teamId === 'azure' && taker.role !== 'GK') this.active = taker;
    this.log(kind, { team: teamId });
  },

  goalScored(teamId) {
    this.score[teamId]++;
    this.state = 'goal';
    this.stateT = 2.4;
    this.banner = 'GOAL!';
    this.bannerSub = `${TEAMS[teamId].name} score · ${this.score.azure} — ${this.score.crimson}`;
    this.shake = 6;
    this.spawnConfetti(teamId);
    if (teamId === 'azure') Sound.goalCheer(); else Sound.groan();
    Sound.whistle(1);
    this.log('goal', { team: teamId, score: { ...this.score } });
  },

  spawnConfetti(teamId) {
    const colors = teamId === 'azure'
      ? ['#6db3ff', '#ffffff', '#ffd75e', '#2f7bff']
      : ['#ff7d6b', '#ffffff', '#ffd75e', '#e23b3b'];
    for (let i = 0; i < 130; i++) {
      this.confetti.push({
        x: PITCH.cx + Rng.range(-260, 260), y: PITCH.y + Rng.range(-10, 60),
        vx: Rng.range(-60, 60), vy: Rng.range(40, 190),
        rot: Rng.range(0, 6.28), vr: Rng.range(-6, 6),
        w: Rng.range(5, 10), h: Rng.range(3, 6),
        color: Rng.pick(colors), life: Rng.range(1.4, 2.4),
      });
    }
  },

  fullTime() {
    this.state = 'fulltime';
    Sound.whistle(3);
    this.log('fulltime', { score: { ...this.score } });
  },

  // ---------- simulation ----------
  step(dt) {
    if (this.paused) return;
    this.updateConfetti(dt);
    if (this.state === 'menu' || this.state === 'fulltime') return;

    this.clock += dt;
    if (this.clock >= MATCH_SECONDS) { this.clock = MATCH_SECONDS; this.fullTime(); return; }

    if (this.state === 'kickoff') {
      this.stateT -= dt;
      if (this.stateT <= 0) { this.state = 'play'; this.banner = ''; }
      return;
    }
    if (this.state === 'goal') {
      this.stateT -= dt;
      this.updateBallLoose(dt, true);
      if (this.stateT <= 0) {
        const conceder = this.kickoffTeam = this.ball.lastTouch === 'azure' ? 'crimson' : 'azure';
        this.setupKickoff(conceder);
        this.state = 'kickoff'; this.stateT = 0.9;
        this.banner = 'KICK OFF'; this.bannerSub = '';
      }
      return;
    }
    if (this.state === 'reset') {
      this.stateT -= dt;
      if (this.stateT <= 0) { this.state = 'play'; this.banner = ''; }
      return;
    }
    this.updatePlay(dt);
  },

  updateConfetti(dt) {
    for (const c of this.confetti) {
      c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt; c.life -= dt;
      c.vy += 60 * dt;
    }
    this.confetti = this.confetti.filter((c) => c.life > 0 && c.y < STAGE_H + 20);
  },

  updatePlay(dt) {
    const sub = 2;
    const sdt = dt / sub;
    for (let i = 0; i < sub; i++) {
      if (this.state !== 'play') break;
      this.controlHuman(sdt);
      this.controlAI(sdt);
      this.movePlayers(sdt);
      this.updateBall(sdt);
      this.checkRules();
    }
    if (this.ball.owner) this.stats.possession[this.ball.owner.team] += dt;
  },

  controlHuman(dt) {
    const p = this.active;
    if (!p) return;
    const axis = Input.axis();
    const owns = this.ball.owner === p;
    const speed = HUMAN_SPEED * (Input.sprinting() ? SPRINT_MULT : 1) * (owns ? 0.93 : 1);
    p.vx += (axis.x * speed - p.vx) * Math.min(1, dt * 12);
    p.vy += (axis.y * speed - p.vy) * Math.min(1, dt * 12);
    if (axis.x !== 0 || axis.y !== 0) p.face = Math.atan2(axis.y, axis.x);

    if (Input.wasPressed('q') || Input.wasPressed('tab')) this.switchActive();
    if (Input.wasPressed('x') || Input.wasPressed('k')) {
      if (owns) this.passBall(p, (axis.x || axis.y) ? axis : null);
      else if (this.ball.owner && this.ball.owner.team === 'azure' && this.ball.owner.role === 'GK') {
        this.passBall(this.ball.owner, { x: 1, y: 0 });
      }
    }
    if (Input.wasPressed('c') || Input.wasPressed('j')) { if (!owns) this.tackle(p); }

    // Charged shot: hold Space, release to fire.
    const held = Input.shootHeld();
    if (held && owns) this.charge = Input.shootCharge();
    if (!held && this.prevShootHeld && owns && this.charge > 0.03) {
      let aim = null;
      if (axis.x !== 0 || axis.y !== 0) aim = Math.atan2(axis.y, axis.x);
      this.shootBall(p, Math.max(0.25, this.charge), aim);
      this.charge = 0;
    }
    if (!owns) this.charge = 0;
    this.prevShootHeld = held;
  },

  controlAI(dt) {
    const ball = this.ball;
    for (const p of this.players) {
      if (p === this.active && p.team === 'azure') continue;
      if (p.stun > 0) { p.stun -= dt; p.vx *= 0.8; p.vy *= 0.8; continue; }
      p.thinkT -= dt;
      const decide = p.thinkT <= 0;
      if (decide) p.thinkT = 0.22;

      if (p.role === 'GK') { this.aiGoalkeeper(p, dt, decide); continue; }

      const owner = ball.owner;
      const goal = this.goalOf(p.team);
      let tx, ty, speed = p.team === 'crimson' ? this.diff.aiSpeed : HUMAN_SPEED * 0.94;

      if (owner === p) {
        // Dribble toward goal, veering away from the nearest defender.
        tx = goal.x; ty = goal.y + Rng.range(-30, 30);
        const def = this.nearestOpponent(p);
        if (def) {
          const d = Math.hypot(p.x - def.x, p.y - def.y);
          if (d < 110) { tx += (p.x - def.x) * 0.9; ty += (p.y - def.y) * 1.4; }
          if (decide && d < 62 && Rng.chance(this.diff.passSkill)) {
            this.passBall(p, { x: TEAMS[p.team].attackDir, y: (goal.y - p.y) / 300 });
            continue;
          }
        }
        const distGoal = Math.hypot(goal.x - p.x, goal.y - p.y);
        if (decide && distGoal < 330 && Math.abs(p.y - PITCH.cy) < 240) {
          this.shootBall(p, 0.7, null);
          continue;
        }
        speed *= 0.96;
      } else if (owner && owner.team === p.team) {
        const shift = (ball.x - PITCH.cx) * 0.16;
        tx = p.home.x + shift; ty = p.home.y + (ball.y - PITCH.cy) * 0.10;
        if (p.role === 'FW') tx += TEAMS[p.team].attackDir * 46;
      } else if (owner && owner.team !== p.team) {
        const pressers = this.pressersOf(p.team);
        if (pressers.includes(p)) {
          tx = owner.x - TEAMS[p.team].attackDir * 8;
          ty = owner.y;
          speed *= 1.02;
          if (decide && this.distToBall(p) < 44 && p.tackleCd <= 0 && Rng.chance(this.diff.aiReact)) {
            this.tackle(p);
          }
        } else {
          const shift = (ball.x - PITCH.cx) * 0.13;
          tx = p.home.x + shift; ty = p.home.y;
        }
      } else {
        // Loose ball: the closest player of each team chases it.
        const chaser = this.closestToBall(p.team);
        if (chaser === p || ball.receiver === p) {
          tx = ball.x + ball.vx * 0.18; ty = ball.y + ball.vy * 0.18;
          speed *= ball.receiver === p ? 1.12 : 1.03;
        } else {
          tx = p.home.x + (ball.x - PITCH.cx) * 0.10; ty = p.home.y;
        }
      }
      this.steer(p, tx, ty, speed, dt);
    }
  },

  aiGoalkeeper(p, dt, decide) {
    const ball = this.ball;
    const lineX = p.team === 'azure' ? PITCH.x + 16 : PITCH.right - 16;
    if (ball.owner === p) {
      p.holdT += dt;
      this.steer(p, lineX, PITCH.cy, this.diff.gkSpeed * 0.6, dt);
      if (p.holdT > 0.9) {
        p.holdT = 0;
        this.passBall(p, { x: TEAMS[p.team].attackDir, y: Rng.range(-0.4, 0.4) });
      }
      return;
    }
    p.holdT = 0;
    const ballNear = Math.abs(ball.x - lineX) < 130;
    const loose = !ball.owner;
    if (loose && ballNear && this.closestToBall(p.team) === p) {
      this.steer(p, ball.x, ball.y, this.diff.gkSpeed, dt);
      return;
    }
    const ty = Math.max(GOAL.top + 6, Math.min(GOAL.bottom - 6,
      PITCH.cy + (ball.y - PITCH.cy) * 0.82));
    this.steer(p, lineX, ty, this.diff.gkSpeed, dt);
  },

  pressersOf(teamId) {
    const n = teamId === 'crimson' ? this.diff.pressers : 1;
    return this.teamPlayers(teamId).filter((p) => p.role !== 'GK' && p !== this.active)
      .sort((a, b) => this.distToBall(a) - this.distToBall(b)).slice(0, n);
  },

  closestToBall(teamId) {
    return this.teamPlayers(teamId)
      .sort((a, b) => this.distToBall(a) - this.distToBall(b))[0];
  },

  nearestOpponent(p) {
    let best = null, bd = Infinity;
    for (const o of this.players) {
      if (o.team === p.team) continue;
      const d = Math.hypot(o.x - p.x, o.y - p.y);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  },

  steer(p, tx, ty, speed, dt) {
    const dx = tx - p.x, dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) { p.vx *= 0.8; p.vy *= 0.8; return; }
    const sp = Math.min(speed, d * 6);
    p.vx += ((dx / d) * sp - p.vx) * Math.min(1, dt * 9);
    p.vy += ((dy / d) * sp - p.vy) * Math.min(1, dt * 9);
    p.face = Math.atan2(dy, dx);
  },

  movePlayers(dt) {
    for (const p of this.players) {
      if (p.tackleCd > 0) p.tackleCd -= dt;
      if (p.receiveT > 0) p.receiveT -= dt;
      if (p.lunge > 0) p.lunge -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > 20) p.runPhase += dt * sp * 0.055;
      p.x = Math.max(PITCH.x - 6, Math.min(PITCH.right + 6, p.x));
      p.y = Math.max(PITCH.y - 6, Math.min(PITCH.bottom + 6, p.y));
    }
    // Soft separation so players do not stack.
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i], b = this.players[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER_R * 2 - 3;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          a.x -= (dx / d) * push; a.y -= (dy / d) * push;
          b.x += (dx / d) * push; b.y += (dy / d) * push;
        }
      }
    }
  },

  updateBall(dt) {
    const ball = this.ball;
    if (ball.owner) {
      const o = ball.owner;
      const cx = o.x + Math.cos(o.face) * (PLAYER_R + BALL_R + 3);
      const cy = o.y + Math.sin(o.face) * (PLAYER_R + BALL_R + 3);
      ball.x += (cx - ball.x) * Math.min(1, dt * 18);
      ball.y += (cy - ball.y) * Math.min(1, dt * 18);
      ball.vx = o.vx; ball.vy = o.vy;
      ball.spin += Math.hypot(o.vx, o.vy) * dt * 0.04;
      return;
    }
    this.updateBallLoose(dt, false);
    this.ballCollisions();
  },

  updateBallLoose(dt, inNet) {
    const ball = this.ball;
    ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    const decay = Math.exp(-BALL_FRICTION * dt * 2.2);
    ball.vx *= decay; ball.vy *= decay;
    ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.05;
    if (inNet) { ball.vx *= 0.9; ball.vy *= 0.9; }
    // Posts bounce.
    for (const gx of [PITCH.x, PITCH.right]) {
      for (const gy of [GOAL.top, GOAL.bottom]) {
        const dx = ball.x - gx, dy = ball.y - gy;
        const d = Math.hypot(dx, dy);
        if (d < GOAL.postR + BALL_R && d > 0.01) {
          const nx = dx / d, ny = dy / d;
          const dot = ball.vx * nx + ball.vy * ny;
          if (dot < 0) {
            ball.vx -= 2 * dot * nx; ball.vy -= 2 * dot * ny;
            ball.vx *= 0.72; ball.vy *= 0.72;
            ball.x = gx + nx * (GOAL.postR + BALL_R);
            ball.y = gy + ny * (GOAL.postR + BALL_R);
            Sound.post();
            this.log('post', {});
          }
        }
      }
    }
  },

  ballCollisions() {
    const ball = this.ball;
    const speed = Math.hypot(ball.vx, ball.vy);
    for (const p of this.players) {
      const dx = ball.x - p.x, dy = ball.y - p.y;
      const d = Math.hypot(dx, dy);
      if (p.role === 'GK') {
        const towardGoal = (p.team === 'azure' && ball.vx < -40) || (p.team === 'crimson' && ball.vx > 40);
        if (d < this.diff.gkSaveR + BALL_R && towardGoal) {
          this.stats.saves[p.team]++;
          Sound.save();
          if (speed < 640) {
            ball.owner = p; ball.lastTouch = p.team; ball.receiver = null;
            ball.shotOnTarget = false;
            this.log('save', { team: p.team, caught: true });
          } else {
            const ang = Math.atan2(dy, dx) + Rng.range(-0.5, 0.5);
            ball.vx = Math.cos(ang) * speed * 0.45;
            ball.vy = Math.sin(ang) * speed * 0.45;
            ball.lastTouch = p.team; ball.shotOnTarget = false;
            this.log('save', { team: p.team, caught: false });
          }
          return;
        }
      }
      const captureR = PLAYER_R + BALL_R + 2 + (ball.receiver === p ? 9 : 0);
      // The intended receiver reads the pass and takes it first; opponents only
      // intercept a pass once it has slowed down.
      const interceptBlocked = ball.receiver && p.team !== ball.receiver.team && speed >= 270;
      const canCapture = !interceptBlocked && (speed < 400 || (ball.receiver === p && speed < 560));
      if (d < captureR && canCapture && p.stun <= 0) {
        ball.owner = p; ball.lastTouch = p.team; ball.receiver = null;
        ball.shotOnTarget = false;
        p.receiveT = 0.45;
        if (p.team === 'azure' && p.role !== 'GK') this.active = p;
        this.log('capture', { team: p.team, by: p.id });
        return;
      }
      if (d < captureR - 4 && speed >= 400) {
        // Blocked: the ball ricochets off the player.
        const nx = dx / (d || 1), ny = dy / (d || 1);
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx = (ball.vx - 2 * dot * nx) * 0.55;
          ball.vy = (ball.vy - 2 * dot * ny) * 0.55;
          ball.lastTouch = p.team;
          Sound.bounce();
          this.log('block', { team: p.team, by: p.id });
        }
        return;
      }
    }
  },

  checkRules() {
    if (this.state !== 'play') return;
    const ball = this.ball;
    const inMouth = ball.y > GOAL.top && ball.y < GOAL.bottom;
    if (ball.x < PITCH.x - BALL_R && inMouth) { this.goalScored('crimson'); return; }
    if (ball.x > PITCH.right + BALL_R && inMouth) { this.goalScored('azure'); return; }

    if (ball.y < PITCH.y - BALL_R || ball.y > PITCH.bottom + BALL_R) {
      const toTeam = ball.lastTouch === 'azure' ? 'crimson' : 'azure';
      Sound.whistle(1);
      this.beginReset('throwin', toTeam, ball.x, ball.y < PITCH.cy ? PITCH.y + 8 : PITCH.bottom - 8,
        'THROW-IN', `${TEAMS[toTeam].name} ball`);
      return;
    }
    if (ball.x < PITCH.x - BALL_R || ball.x > PITCH.right + BALL_R) {
      const defending = ball.x < PITCH.cx ? 'azure' : 'crimson';
      const attacking = defending === 'azure' ? 'crimson' : 'azure';
      Sound.whistle(1);
      if (ball.lastTouch === attacking) {
        const gk = this.byId(`${defending}-0`);
        this.beginReset('goalkick', defending, gk.x + TEAMS[defending].attackDir * 30, PITCH.cy,
          'GOAL KICK', `${TEAMS[defending].name} restart`);
      } else {
        const cx = ball.x < PITCH.cx ? PITCH.x + 12 : PITCH.right - 12;
        const cy = ball.y < PITCH.cy ? PITCH.y + 12 : PITCH.bottom - 12;
        this.beginReset('corner', attacking, cx, cy,
          'CORNER', `${TEAMS[attacking].name} corner kick`);
      }
    }
  },

  snapshot() {
    return {
      state: this.state, paused: this.paused, clock: Math.round(this.clock * 10) / 10,
      score: { ...this.score },
      ball: { x: Math.round(this.ball.x), y: Math.round(this.ball.y), owner: this.ball.owner ? this.ball.owner.id : null },
      active: this.active ? this.active.id : null,
      difficulty: this.difficulty,
      stats: JSON.parse(JSON.stringify(this.stats)),
      events: this.events.map((e) => e.type),
    };
  },
};
