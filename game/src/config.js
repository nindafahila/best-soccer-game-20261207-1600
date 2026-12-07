// Ember Strikers — every number the simulation and the renderer agree on.
// One place for the pitch, the players, the ball and the match clock.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// The pitch: x 80..1200, y 96..624, centre (640, 360).
export const FIELD = { x: 80, y: 96, w: 1120, h: 528 };
export const FIELD_RIGHT = FIELD.x + FIELD.w; // 1200
export const FIELD_BOTTOM = FIELD.y + FIELD.h; // 624
export const FIELD_CX = FIELD.x + FIELD.w / 2; // 640
export const FIELD_CY = FIELD.y + FIELD.h / 2; // 360

export const GOAL_MOUTH = 150; // height of the goal opening, in px
export const GOAL_HALF = GOAL_MOUTH / 2; // 75
export const GOAL_DEPTH = 34; // how deep the net reads

export const BALL_R = 8;
export const PLAYER_R = 14;

export const DT = 1 / 60; // fixed simulation step
export const RUN_SPEED = 238; // px/s
export const SPRINT_SPEED = 308; // px/s
export const PLAYER_ACCEL = 1500; // px/s^2 getting up to speed
export const PLAYER_DECEL = 2200; // px/s^2 stopping

export const SHOT_SPEED = 820; // px/s
export const SHOT_MAX_BALL_SPEED = 260; // ball must be this slow to shoot
export const SHOT_COOLDOWN = 0.8; // seconds per player
export const PASS_SPEED = 430; // px/s
export const PASS_COOLDOWN = 0.35; // seconds per player
export const BALL_FRICTION = 0.85; // ball speed factor per second on grass
export const WALL_BOUNCE = 0.55; // speed kept after a wall bounce
export const DRIBBLE_PUSH = 45; // extra px/s the ball gets while dribbled
export const DRIBBLE_LEAD = 12; // px ahead of the carrier the ball sits
export const CARRIER_MAX_SPEED = 262; // px/s: dribbling is slower than sprinting
export const TACKLE_REACH = 12; // px past body contact a tackle can reach
export const GK_SAVE_REACH = 12; // extra px a keeper's dive covers on a save

export const MATCH_SECONDS = 120; // a 2:00 match
export const COUNTDOWN_SECONDS = 3; // 3-2-1 at kick-off
export const COUNTDOWN_AFTER_GOAL = 1.5; // shorter count after a goal
export const GOAL_CELEBRATION = 2.6; // seconds the GOAL banner stays up

export const SWITCH_HYSTERESIS = 30; // px: control only switches past this gap
export const AI_SHOOT_COOLDOWN = 2.0; // seconds per team, stops AI spam
export const SHOOT_RANGE = 330; // px from goal inside which AI shoots
export const GK_SHIFT = 0.35; // how far the keeper shuffles toward the ball

// Formation slots as fractions of the pitch, measured from the team's own
// goal toward the goal it attacks (fx) and top to bottom (fy).
export const FORMATION = {
  GK: { fx: 0.055, fy: 0.5 },
  DF1: { fx: 0.27, fy: 0.27 },
  DF2: { fx: 0.27, fy: 0.73 },
  FW1: { fx: 0.47, fy: 0.36 },
  FW2: { fx: 0.47, fy: 0.64 },
};
export const SLOT_ORDER = ['GK', 'DF1', 'DF2', 'FW1', 'FW2'];

export const EMBER = {
  id: 'ember',
  name: 'Ember Strikers',
  short: 'EMBER',
  color: '#e8491d',
  dark: '#a82f0c',
  light: '#ff7a45',
  gkColor: '#f5b301',
  attack: 1, // attacks the right-hand goal
  players: [
    { name: 'Bara', number: 1, role: 'GK' },
    { name: 'Sinta', number: 2, role: 'DF' },
    { name: 'Raka', number: 3, role: 'DF' },
    { name: 'Kiki', number: 10, role: 'FW', captain: true },
    { name: 'Danu', number: 9, role: 'FW' },
  ],
};

export const TIDE = {
  id: 'tide',
  name: 'Tide Rovers',
  short: 'TIDE',
  color: '#0ea5a4',
  dark: '#0b6f6e',
  light: '#2dd4bf',
  gkColor: '#38bdf8',
  attack: -1, // attacks the left-hand goal
  players: [
    { name: 'Ombak', number: 1, role: 'GK' },
    { name: 'Nara', number: 4, role: 'DF' },
    { name: 'Timo', number: 5, role: 'DF' },
    { name: 'Luna', number: 11, role: 'FW' },
    { name: 'Ivo', number: 7, role: 'FW' },
  ],
};

export const TEAMS = { ember: EMBER, tide: TIDE };
