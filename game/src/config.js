// Derby Dash constants: stage geometry, teams, formations and difficulty tuning.
'use strict';

const STAGE_W = 1280;
const STAGE_H = 720;

// Pitch rectangle inside the stage; the HUD sits above it, the controls bar below.
const PITCH = { x: 56, y: 78, w: 1168, h: 556 };
PITCH.right = PITCH.x + PITCH.w;
PITCH.bottom = PITCH.y + PITCH.h;
PITCH.cx = PITCH.x + PITCH.w / 2;
PITCH.cy = PITCH.y + PITCH.h / 2;

const GOAL = { mouth: 132, depth: 20, postR: 5 };
GOAL.top = PITCH.cy - GOAL.mouth / 2;
GOAL.bottom = PITCH.cy + GOAL.mouth / 2;

const MATCH_SECONDS = 90;
const PLAYER_R = 13;
const BALL_R = 8;

const TEAMS = {
  azure: {
    id: 'azure', name: 'AZURE FC', short: 'AZU',
    jersey: '#2f7bff', trim: '#bcd8ff', shorts: '#123a7a', skin: '#f2c79b',
    attackDir: 1, human: true,
  },
  crimson: {
    id: 'crimson', name: 'CRIMSON UTD', short: 'CRI',
    jersey: '#e23b3b', trim: '#ffc9b8', shorts: '#6e1414', skin: '#c98a5e',
    attackDir: -1, human: false,
  },
};

// Formation homes as fractions of the pitch for the team defending the left goal
// (Azure). Crimson homes mirror x. Roles: GK, two defenders, midfielder, forward.
const FORMATION = [
  { role: 'GK', fx: 0.035, fy: 0.50 },
  { role: 'DF', fx: 0.20, fy: 0.28 },
  { role: 'DF', fx: 0.20, fy: 0.72 },
  { role: 'MF', fx: 0.38, fy: 0.50 },
  { role: 'FW', fx: 0.46, fy: 0.50 },
];

const DIFFICULTY = {
  easy:   { label: 'Easy',   aiSpeed: 168, aiReact: 0.55, shotSpeed: 470, shotSpread: 0.16, gkSaveR: 24, gkSpeed: 200, pressers: 1, passSkill: 0.55 },
  normal: { label: 'Normal', aiSpeed: 196, aiReact: 0.75, shotSpeed: 545, shotSpread: 0.10, gkSaveR: 29, gkSpeed: 235, pressers: 2, passSkill: 0.75 },
  hard:   { label: 'Hard',   aiSpeed: 224, aiReact: 0.92, shotSpeed: 625, shotSpread: 0.06, gkSaveR: 34, gkSpeed: 272, pressers: 2, passSkill: 0.9 },
};

const HUMAN_SPEED = 215;
const SPRINT_MULT = 1.32;
const BALL_FRICTION = 0.55;      // velocity kept per second at rest decay (exp)
const PASS_SPEED = 430;
const TACKLE_RANGE = 34;
const TACKLE_COOLDOWN = 0.85;
