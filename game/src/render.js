// Canvas rendering: striped pitch with full line markings, goals with nets,
// sprite players with run bob, the ball, HUD, banners and goal confetti.
'use strict';

const Render = {
  ctx: null,
  trail: [],
  time: 0,

  init(canvas) { this.ctx = canvas.getContext('2d'); },

  draw(dt) {
    const ctx = this.ctx;
    this.time += dt;
    ctx.save();
    if (Engine.shake > 0) {
      Engine.shake = Math.max(0, Engine.shake - dt * 14);
      ctx.translate((Math.random() - 0.5) * Engine.shake, (Math.random() - 0.5) * Engine.shake);
    }
    this.drawSurround(ctx);
    this.drawPitch(ctx);
    this.drawGoals(ctx);
    this.drawTrail(ctx);
    const sorted = [...Engine.players].sort((a, b) => a.y - b.y);
    for (const p of sorted) this.drawPlayer(ctx, p);
    this.drawBall(ctx);
    this.drawConfetti(ctx);
    ctx.restore();
    this.drawHud(ctx);
    this.drawBanner(ctx);
  },

  drawSurround(ctx) {
    ctx.fillStyle = '#0e2f1a';
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    ctx.fillStyle = '#123d21';
    ctx.fillRect(0, 64, STAGE_W, STAGE_H - 64);
  },

  drawPitch(ctx) {
    const bands = 12;
    const bw = PITCH.w / bands;
    for (let i = 0; i < bands; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#3f9e4d' : '#379145';
      ctx.fillRect(PITCH.x + i * bw, PITCH.y, bw + 1, PITCH.h);
    }
    ctx.strokeStyle = 'rgba(255,255,255,.92)';
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH.cx, PITCH.y); ctx.lineTo(PITCH.cx, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(PITCH.cx, PITCH.cy, 74, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(PITCH.cx, PITCH.cy, 4, 0, Math.PI * 2); ctx.fill();
    // Penalty and six-yard boxes, spots and D arcs.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.right;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(gx, gx + dir * 150), PITCH.cy - 150, 150, 300);
      ctx.strokeRect(Math.min(gx, gx + dir * 58), PITCH.cy - 82, 58, 164);
      ctx.beginPath(); ctx.arc(gx + dir * 104, PITCH.cy, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.arc(gx + dir * 104, PITCH.cy, 62, side === 0 ? -0.95 : Math.PI - 0.95, side === 0 ? 0.95 : Math.PI + 0.95);
      ctx.stroke();
    }
    // Corner arcs.
    const corners = [
      [PITCH.x, PITCH.y, 0], [PITCH.right, PITCH.y, Math.PI / 2],
      [PITCH.right, PITCH.bottom, Math.PI], [PITCH.x, PITCH.bottom, -Math.PI / 2],
    ];
    for (const [cx, cy, a0] of corners) {
      ctx.beginPath(); ctx.arc(cx, cy, 12, a0, a0 + Math.PI / 2); ctx.stroke();
    }
  },

  drawGoals(ctx) {
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x - GOAL.depth : PITCH.right;
      ctx.fillStyle = 'rgba(255,255,255,.14)';
      ctx.fillRect(gx, GOAL.top, GOAL.depth, GOAL.mouth);
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.lineWidth = 1;
      for (let x = gx; x <= gx + GOAL.depth; x += 5) {
        ctx.beginPath(); ctx.moveTo(x, GOAL.top); ctx.lineTo(x, GOAL.bottom); ctx.stroke();
      }
      for (let y = GOAL.top; y <= GOAL.bottom; y += 8) {
        ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx + GOAL.depth, y); ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      for (const gy of [GOAL.top, GOAL.bottom]) {
        ctx.beginPath(); ctx.arc(side === 0 ? PITCH.x : PITCH.right, gy, GOAL.postR, 0, Math.PI * 2); ctx.fill();
      }
    }
  },

  drawTrail(ctx) {
    const ball = Engine.ball;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (!ball.owner && speed > 260) {
      this.trail.push({ x: ball.x, y: ball.y, life: 0.22 });
    }
    this.trail = this.trail.filter((t) => (t.life -= 0.016) > 0);
    for (const t of this.trail) {
      ctx.fillStyle = `rgba(255,255,255,${t.life * 1.1})`;
      ctx.beginPath(); ctx.arc(t.x, t.y, BALL_R * 0.7, 0, Math.PI * 2); ctx.fill();
    }
  },

  drawPlayer(ctx, p) {
    const team = TEAMS[p.team];
    const isGK = p.role === 'GK';
    const jersey = isGK ? (p.team === 'azure' ? '#f5b301' : '#7c4dff') : team.jersey;
    const bob = Math.sin(p.runPhase) * 1.6;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + PLAYER_R + 3, PLAYER_R * 0.95, 5, 0, 0, Math.PI * 2); ctx.fill();
    // Active marker.
    if (p === Engine.active && Engine.state !== 'menu') {
      const pulse = 3 + Math.sin(this.time * 6) * 1.6;
      ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R + 6 + pulse * 0.4, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffd75e';
      ctx.beginPath();
      ctx.moveTo(p.x - 7, p.y - PLAYER_R - 16); ctx.lineTo(p.x + 7, p.y - PLAYER_R - 16);
      ctx.lineTo(p.x, p.y - PLAYER_R - 7); ctx.closePath(); ctx.fill();
    }
    // Body.
    ctx.fillStyle = jersey;
    ctx.beginPath(); ctx.arc(p.x, p.y + bob * 0.3, PLAYER_R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1.5; ctx.stroke();
    // Shorts band and trim.
    ctx.fillStyle = team.shorts;
    ctx.beginPath(); ctx.arc(p.x, p.y + bob * 0.3, PLAYER_R, Math.PI * 0.18, Math.PI * 0.82); ctx.fill();
    ctx.strokeStyle = team.trim; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y + bob * 0.3, PLAYER_R - 3, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    // Head.
    ctx.fillStyle = team.skin;
    ctx.beginPath(); ctx.arc(p.x, p.y + bob * 0.3 - 2, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.lineWidth = 1; ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(p.face) * (PLAYER_R - 2), p.y + Math.sin(p.face) * (PLAYER_R - 2));
    ctx.lineTo(p.x + Math.cos(p.face) * (PLAYER_R + 4), p.y + Math.sin(p.face) * (PLAYER_R + 4));
    ctx.stroke();
    // Role label.
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.font = '700 9px Arial'; ctx.textAlign = 'center';
    ctx.fillText(p.role, p.x, p.y + PLAYER_R + 12);
    // Shot charge bar.
    if (p === Engine.active && Engine.charge > 0.02) {
      const w = 44;
      ctx.fillStyle = 'rgba(0,0,0,.5)';
      ctx.fillRect(p.x - w / 2, p.y - PLAYER_R - 26, w, 6);
      ctx.fillStyle = Engine.charge > 0.85 ? '#ff5a3c' : '#ffd75e';
      ctx.fillRect(p.x - w / 2, p.y - PLAYER_R - 26, w * Engine.charge, 6);
    }
  },

  drawBall(ctx) {
    const ball = Engine.ball;
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath(); ctx.ellipse(ball.x, ball.y + BALL_R + 2, BALL_R * 0.9, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#222';
    for (let i = 0; i < 5; i++) {
      const a = ball.spin + (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(ball.x + Math.cos(a) * 4.4, ball.y + Math.sin(a) * 4.4, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath(); ctx.arc(ball.x, ball.y, 2.1, 0, Math.PI * 2); ctx.fill();
  },

  drawConfetti(ctx) {
    for (const c of Engine.confetti) {
      ctx.save();
      ctx.translate(c.x, c.y); ctx.rotate(c.rot);
      ctx.globalAlpha = Math.min(1, c.life);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  },

  fmtClock(s) {
    const m = Math.floor(s / 60), sec = Math.floor(s % 60);
    return `${m}:${String(sec).padStart(2, '0')}`;
  },

  drawHud(ctx) {
    ctx.fillStyle = '#08130c';
    ctx.fillRect(0, 0, STAGE_W, 64);
    ctx.fillStyle = '#0e2f1a';
    ctx.fillRect(0, 646, STAGE_W, STAGE_H - 646);
    ctx.textAlign = 'center';
    // Score block.
    ctx.font = '800 17px Arial';
    ctx.fillStyle = '#6db3ff';
    ctx.fillText(TEAMS.azure.name, PITCH.cx - 190, 26);
    ctx.fillStyle = '#ff7d6b';
    ctx.fillText(TEAMS.crimson.name, PITCH.cx + 190, 26);
    ctx.font = '900 34px Arial';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${Engine.score.azure} — ${Engine.score.crimson}`, PITCH.cx, 40);
    ctx.font = '700 15px Arial';
    ctx.fillStyle = '#ffd75e';
    const left = Math.max(0, MATCH_SECONDS - Engine.clock);
    ctx.fillText(`${this.fmtClock(Engine.clock)} · ${Math.ceil(left)}s left`, PITCH.cx, 60);
    ctx.font = '700 13px Arial';
    ctx.fillStyle = '#cfe3cf';
    ctx.textAlign = 'left';
    ctx.fillText(`Shots ${Engine.stats ? Engine.stats.shots.azure : 0}–${Engine.stats ? Engine.stats.shots.crimson : 0} · ${Engine.diff.label}`, 18, 40);
    ctx.textAlign = 'right';
    ctx.fillText(Engine.state === 'play' ? '● LIVE' : Engine.state.toUpperCase(), STAGE_W - 70, 40);
    // Bottom controls bar.
    ctx.textAlign = 'center';
    ctx.font = '600 14.5px Arial';
    ctx.fillStyle = '#d7e8d7';
    ctx.fillText('WASD/Arrows move · Shift sprint · Space hold-release shoot · X pass · C tackle · Q switch · P pause · M mute',
      PITCH.cx, 678);
    ctx.font = '600 12.5px Arial';
    ctx.fillStyle = '#9fc4a5';
    ctx.fillText('DERBY DASH — first to outscore in 90 seconds wins. Fouls give free kicks; out of bounds restarts play.', PITCH.cx, 700);
  },

  drawBanner(ctx) {
    if (!Engine.banner || Engine.state === 'menu' || Engine.state === 'fulltime') return;
    ctx.save();
    ctx.textAlign = 'center';
    const big = Engine.state === 'goal';
    ctx.font = `900 ${big ? 92 : 46}px Arial`;
    ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(0,0,0,.55)';
    const y = big ? PITCH.cy - 30 : 150;
    ctx.strokeText(Engine.banner, PITCH.cx, y);
    ctx.fillStyle = big ? '#ffd75e' : '#ffffff';
    ctx.fillText(Engine.banner, PITCH.cx, y);
    if (Engine.bannerSub) {
      ctx.font = '700 21px Arial';
      ctx.lineWidth = 5;
      ctx.strokeText(Engine.bannerSub, PITCH.cx, y + 36);
      ctx.fillStyle = '#eef6ee';
      ctx.fillText(Engine.bannerSub, PITCH.cx, y + 36);
    }
    ctx.restore();
  },
};
