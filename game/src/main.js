// Boot, UI wiring, the frame loop, deterministic screenshot scenes (?shot=)
// and the window.__soccer hooks the headless playthrough test drives.
'use strict';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1);
const shotMode = params.get('shot');

const ui = {
  menu: document.getElementById('menu'),
  pause: document.getElementById('pause'),
  fulltime: document.getElementById('fulltime'),
  start: document.getElementById('start-btn'),
  resume: document.getElementById('resume-btn'),
  restart: document.getElementById('restart-btn'),
  quit: document.getElementById('quit-btn'),
  rematch: document.getElementById('rematch-btn'),
  ftMenu: document.getElementById('ft-menu-btn'),
  ftTitle: document.getElementById('ft-title'),
  ftScore: document.getElementById('ft-score'),
  ftStats: document.getElementById('ft-stats'),
  pauseScore: document.getElementById('pause-score'),
  mute: document.getElementById('mute-btn'),
  diffs: [...document.querySelectorAll('.diff')],
};

let chosenDifficulty = 'normal';

function showOnly(panel) {
  for (const p of [ui.menu, ui.pause, ui.fulltime]) p.classList.toggle('hidden', p !== panel);
}

function toMenu() {
  Engine.state = 'menu';
  Engine.paused = false;
  Engine.score = { azure: 0, crimson: 0 };
  Engine.clock = 0;
  Engine.stats = Engine.freshStats();
  Engine.banner = '';
  Engine.createPlayers();
  Engine.setupKickoff('azure');
  showOnly(ui.menu);
  ui.start.focus();
}

function startFromMenu() {
  Sound.ensure(); Sound.click();
  Engine.startMatch(chosenDifficulty, seed);
  showOnly(null);
}

function showFullTime() {
  const a = Engine.score.azure, c = Engine.score.crimson;
  ui.ftTitle.textContent = a > c ? 'AZURE WIN! 🏆' : a < c ? 'CRIMSON WIN' : 'DRAW';
  ui.ftScore.textContent = `${a} — ${c}`;
  const s = Engine.stats;
  const possTotal = Math.max(0.01, s.possession.azure + s.possession.crimson);
  const rows = [
    ['Shots', s.shots.azure, s.shots.crimson],
    ['On target', s.onTarget.azure, s.onTarget.crimson],
    ['Saves', s.saves.azure, s.saves.crimson],
    ['Fouls', s.fouls.azure, s.fouls.crimson],
    ['Possession', `${Math.round((s.possession.azure / possTotal) * 100)}%`, `${Math.round((s.possession.crimson / possTotal) * 100)}%`],
  ];
  ui.ftStats.innerHTML = '<tr><th>AZU</th><th></th><th>CRI</th></tr>' +
    rows.map(([label, av, cv]) => `<tr><td>${av}</td><td>${label}</td><td>${cv}</td></tr>`).join('');
  showOnly(ui.fulltime);
  ui.rematch.focus();
}

function setPaused(on) {
  if (Engine.state === 'menu' || Engine.state === 'fulltime') return;
  Engine.paused = on;
  if (on) {
    ui.pauseScore.textContent = `Azure ${Engine.score.azure} — ${Engine.score.crimson} Crimson · ${Render.fmtClock(Engine.clock)}`;
    showOnly(ui.pause);
    ui.resume.focus();
  } else {
    showOnly(null);
  }
}

ui.diffs.forEach((btn) => btn.addEventListener('click', () => {
  chosenDifficulty = btn.dataset.diff;
  ui.diffs.forEach((b) => b.classList.toggle('selected', b === btn));
  Sound.ensure(); Sound.click();
}));
ui.start.addEventListener('click', startFromMenu);
ui.resume.addEventListener('click', () => setPaused(false));
ui.restart.addEventListener('click', () => { Engine.startMatch(chosenDifficulty, seed); showOnly(null); });
ui.quit.addEventListener('click', toMenu);
ui.rematch.addEventListener('click', () => { Engine.startMatch(chosenDifficulty, seed); showOnly(null); });
ui.ftMenu.addEventListener('click', toMenu);
ui.mute.addEventListener('click', () => {
  Sound.ensure();
  ui.mute.textContent = Sound.toggleMute() ? '🔇' : '🔊';
});

// Deterministic scenes for the entry screenshots: real game states, frozen.
function setupShot(mode) {
  Engine.startMatch('normal', seed);
  Engine.state = 'play';
  Engine.banner = '';
  if (mode === 'menu') {
    toMenu();
    // A lively backdrop behind the panel: kickoff formation, ball at centre.
    return;
  }
  if (mode === 'play') {
    Engine.clock = 37;
    Engine.score = { azure: 1, crimson: 1 };
    Engine.stats.shots = { azure: 4, crimson: 3 };
    const mf = Engine.byId('azure-3');
    mf.x = 740; mf.y = 320; mf.face = 0.15;
    Engine.ball.owner = mf; Engine.ball.lastTouch = 'azure';
    Engine.ball.x = mf.x + 24; Engine.ball.y = mf.y + 4;
    Engine.active = mf;
    const fw = Engine.byId('azure-4'); fw.x = 930; fw.y = 250;
    const df1 = Engine.byId('azure-1'); df1.x = 380; df1.y = 240;
    const df2 = Engine.byId('azure-2'); df2.x = 380; df2.y = 470;
    const gk = Engine.byId('azure-0'); gk.x = PITCH.x + 16; gk.y = 340;
    const c1 = Engine.byId('crimson-1'); c1.x = 820; c1.y = 300; c1.face = Math.PI;
    const c2 = Engine.byId('crimson-2'); c2.x = 980; c2.y = 430; c2.face = Math.PI;
    const c3 = Engine.byId('crimson-3'); c3.x = 620; c3.y = 420; c3.face = Math.PI;
    const c4 = Engine.byId('crimson-4'); c4.x = 300; c4.y = 350; c4.face = Math.PI;
    const cgk = Engine.byId('crimson-0'); cgk.x = PITCH.right - 16; cgk.y = 330;
    showOnly(null);
    return;
  }
  if (mode === 'goal') {
    Engine.clock = 58;
    Engine.score = { azure: 1, crimson: 1 };
    Engine.stats.shots = { azure: 5, crimson: 4 };
    Engine.stats.onTarget = { azure: 3, crimson: 2 };
    Engine.ball.x = PITCH.right - 6; Engine.ball.y = PITCH.cy + 18;
    Engine.ball.owner = null; Engine.ball.lastTouch = 'azure';
    Engine.ball.vx = 60; Engine.ball.vy = 8;
    const fw = Engine.byId('azure-4'); fw.x = 1050; fw.y = 330; fw.face = 0;
    Engine.active = fw;
    const mf = Engine.byId('azure-3'); mf.x = 860; mf.y = 420;
    const cgk = Engine.byId('crimson-0'); cgk.x = PITCH.right - 30; cgk.y = 300;
    Engine.goalScored('azure');
    Engine.stateT = 99; // hold the celebration frame
    showOnly(null);
    return;
  }
  if (mode === 'end') {
    Engine.clock = MATCH_SECONDS;
    Engine.score = { azure: 3, crimson: 2 };
    Engine.stats.shots = { azure: 9, crimson: 7 };
    Engine.stats.onTarget = { azure: 6, crimson: 4 };
    Engine.stats.saves = { azure: 3, crimson: 3 };
    Engine.stats.fouls = { azure: 2, crimson: 3 };
    Engine.stats.possession = { azure: 47, crimson: 38 };
    Engine.state = 'fulltime';
    showFullTime();
  }
}

// Test hooks: the headless playthrough drives real keys plus these state nudges.
window.__soccer = {
  engine: Engine,
  start: (diff) => { chosenDifficulty = diff || 'normal'; startFromMenu(); },
  setClock: (s) => { Engine.clock = s; },
  giveBall: (teamId, x, y) => {
    const p = Engine.byId(`${teamId}-4`);
    if (x != null) { p.x = x; p.y = y; }
    Engine.ball.owner = p; Engine.ball.lastTouch = teamId;
    Engine.ball.x = p.x + 20; Engine.ball.y = p.y;
    if (teamId === 'azure') Engine.active = p;
  },
  placeBallLoose: (x, y, vx, vy, lastTouch) => {
    Engine.ball.owner = null; Engine.ball.x = x; Engine.ball.y = y;
    Engine.ball.vx = vx; Engine.ball.vy = vy; Engine.ball.lastTouch = lastTouch || 'azure';
  },
  snapshot: () => Engine.snapshot(),
};

Input.init();
Render.init(document.getElementById('game'));
Engine.stats = Engine.freshStats();
if (shotMode) setupShot(shotMode);
else toMenu();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (Input.wasPressed('p') || Input.wasPressed('escape')) setPaused(!Engine.paused);
  if (Input.wasPressed('m')) ui.mute.textContent = Sound.toggleMute() ? '🔇' : '🔊';
  const wasFulltime = Engine.state === 'fulltime';
  Engine.step(dt);
  if (!wasFulltime && Engine.state === 'fulltime' && !shotMode) showFullTime();
  Render.draw(dt);
  Input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
