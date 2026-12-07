// Ember Strikers — the pure match simulation. No DOM, no Math.random:
// every draw comes from state.rng, so a seed replays bit-for-bit.
// The browser (render/input/sound/main) only reads this state and feeds it
// one input per frame; the headless tests drive it directly.
import { mulberry32 } from './random.js';
import * as C from './config.js';
import { attackGoal, decidePlayer, formationPos } from './ai.js';

// Re-exported for the browser entry point, which imports its step from here.
export { DT } from './config.js';

const CONFETTI_COLORS = ['#ffd700', '#e8491d', '#ffffff', '#2dd4bf', '#ff7a45'];

function buildPlayers() {
  const players = [];
  for (const team of [C.EMBER, C.TIDE]) {
    team.players.forEach((slot, i) => {
      players.push({
        team: team.id,
        name: slot.name,
        number: slot.number,
        role: slot.role,
        slot: C.SLOT_ORDER[i],
        captain: !!slot.captain,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        facing: { x: team.attack, y: 0 },
        actionCooldown: 0,
        controlled: false,
      });
    });
  }
  return players;
}

export function createMatch(seed) {
  const state = {
    seed: seed >>> 0,
    rng: mulberry32(seed >>> 0),
    phase: 'title', // title | countdown | play | goal | fulltime
    paused: false,
    countdownT: 0,
    goalT: 0,
    timeLeft: C.MATCH_SECONDS,
    elapsed: 0,
    score: { ember: 0, tide: 0 },
    players: buildPlayers(),
    ball: { x: C.FIELD_CX, y: C.FIELD_CY, vx: 0, vy: 0, angle: 0, owner: null, looseT: 0, noTouch: null, noTouchT: 0 },
    controlledIndex: 3, // Kiki #10, the Ember captain
    scorer: null,
    goalScorerTeam: null,
    lastTouch: null,
    lastTouchPlayer: null,
    stats: {
      ember: { shots: 0, saves: 0, touches: 0 },
      tide: { shots: 0, saves: 0, touches: 0 },
    },
    aiShootCd: { ember: 0, tide: 0 },
    confetti: [],
    events: [],
    autopilot: false,
    kickoffTeam: 'ember',
    shootDeniedT: 0,
  };
  placeFormation(state, 'ember');
  state.players[state.controlledIndex].controlled = true;
  return state;
}

// Everyone to their formation spot. At a kick-off the taker stands on the
// centre spot with the ball and the other forwards step just outside the
// centre circle; the opposition waits on its own half.
export function placeFormation(state, kickoffTeam) {
  const attack = C.TEAMS[kickoffTeam].attack;
  for (const p of state.players) {
    const home = formationPos(p);
    p.x = home.x;
    p.y = home.y;
    p.vx = 0;
    p.vy = 0;
    p.facing = { x: C.TEAMS[p.team].attack, y: 0 };
    p.actionCooldown = 0;
  }
  const taker = state.players.find((p) => p.team === kickoffTeam && p.slot === 'FW1');
  const mate = state.players.find((p) => p.team === kickoffTeam && p.slot === 'FW2');
  const foes = state.players.filter((p) => p.team !== kickoffTeam && p.role === 'FW');
  if (taker) {
    taker.x = C.FIELD_CX;
    taker.y = C.FIELD_CY;
  }
  if (mate) {
    mate.x = C.FIELD_CX + 80 * attack;
    mate.y = C.FIELD_CY - 70;
  }
  foes.forEach((f, i) => {
    f.x = C.FIELD_CX - 115 * attack;
    f.y = C.FIELD_CY + (i === 0 ? -60 : 60);
  });
  const b = state.ball;
  b.x = C.FIELD_CX;
  b.y = C.FIELD_CY;
  b.vx = 0;
  b.vy = 0;
  b.owner = taker || null;
  b.looseT = 0;
  b.passTarget = null;
  b.noTouch = null;
  b.noTouchT = 0;
  if (taker) {
    b.x = taker.x + taker.facing.x * C.DRIBBLE_LEAD;
    b.y = taker.y + taker.facing.y * C.DRIBBLE_LEAD;
    state.lastTouch = kickoffTeam;
    state.lastTouchPlayer = taker;
  }
  state.kickoffTeam = kickoffTeam;
}

// Start a fresh match: Ember kicks off, 3-2-1, then play.
export function startMatch(state) {
  state.score = { ember: 0, tide: 0 };
  state.timeLeft = C.MATCH_SECONDS;
  state.elapsed = 0;
  state.stats = {
    ember: { shots: 0, saves: 0, touches: 0 },
    tide: { shots: 0, saves: 0, touches: 0 },
  };
  state.aiShootCd = { ember: 0, tide: 0 };
  state.events = [];
  state.confetti = [];
  state.scorer = null;
  state.goalScorerTeam = null;
  state.paused = false;
  state.shootDeniedT = 0;
  placeFormation(state, 'ember');
  state.phase = 'countdown';
  state.countdownT = C.COUNTDOWN_SECONDS;
}

function setupKickoff(state, teamId) {
  placeFormation(state, teamId);
  state.scorer = null;
  state.goalScorerTeam = null;
  state.phase = 'countdown';
  state.countdownT = C.COUNTDOWN_AFTER_GOAL;
}

function spawnConfetti(state, teamId) {
  const gx = teamId === 'ember' ? C.FIELD_RIGHT - 12 : C.FIELD.x + 12;
  const dir = teamId === 'ember' ? -1 : 1; // burst back into the pitch
  state.confetti = [];
  for (let i = 0; i < 130; i++) {
    state.confetti.push({
      x: gx + (state.rng() - 0.5) * 60,
      y: C.FIELD_CY + (state.rng() - 0.5) * 140,
      vx: dir * (40 + state.rng() * 260),
      vy: (state.rng() - 0.5) * 360 - 60,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      size: 3 + state.rng() * 4,
      rot: state.rng() * Math.PI * 2,
      vr: (state.rng() - 0.5) * 12,
    });
  }
}

function updateConfetti(state, dt) {
  for (const c of state.confetti) {
    c.vy += 320 * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.rot += c.vr * dt;
  }
}

function onGoal(state, teamId) {
  state.score[teamId]++;
  const scorer = state.lastTouchPlayer;
  state.scorer = scorer;
  state.goalScorerTeam = teamId;
  state.phase = 'goal';
  state.goalT = C.GOAL_CELEBRATION;
  state.ball.owner = null;
  state.ball.passTarget = null;
  state.ball.noTouch = null;
  state.ball.noTouchT = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  spawnConfetti(state, teamId);
  state.events.push({
    type: 'goal',
    t: state.elapsed,
    team: teamId,
    scorer: scorer ? scorer.name : null,
    score: { ...state.score },
  });
}

// Move a value toward a target by at most maxDelta.
function approach(v, target, maxDelta) {
  if (v < target) return Math.min(v + maxDelta, target);
  if (v > target) return Math.max(v - maxDelta, target);
  return v;
}

function inputToDecision(state, p, input) {
  const len = Math.hypot(input.mx || 0, input.my || 0) || 1;
  const mx = (input.mx || 0) / len;
  const my = (input.my || 0) / len;
  const aimX = input.aimX ?? p.x + p.facing.x * 200;
  const aimY = input.aimY ?? p.y + p.facing.y * 200;
  return {
    mx,
    my,
    sprint: !!input.sprint,
    shoot: !!input.shoot,
    pass: !!input.pass,
    aimX,
    aimY,
  };
}

function tryShoot(state, p, d, isAi) {
  const b = state.ball;
  if (b.owner !== p) return false;
  const speed = Math.hypot(b.vx, b.vy);
  if (speed >= C.SHOT_MAX_BALL_SPEED) {
    if (p.controlled) state.shootDeniedT = 0.8;
    return false;
  }
  if (p.actionCooldown > 0) return false;
  let ax = d.aimX - b.x;
  let ay = d.aimY - b.y;
  const len = Math.hypot(ax, ay) || 1;
  ax /= len;
  ay /= len;
  b.vx = ax * C.SHOT_SPEED;
  b.vy = ay * C.SHOT_SPEED;
  b.owner = null;
  // A short global pause so the ball clears the shooter's body, then only
  // the shooter is kept off the ball — the keeper must be free to save it.
  b.looseT = 0.12;
  b.noTouch = p;
  b.noTouchT = 0.35;
  p.actionCooldown = C.SHOT_COOLDOWN;
  state.stats[p.team].shots++;
  if (isAi) state.aiShootCd[p.team] = C.AI_SHOOT_COOLDOWN;
  state.lastTouch = p.team;
  state.lastTouchPlayer = p;
  state.events.push({ type: 'shot', t: state.elapsed, team: p.team, name: p.name });
  return true;
}

function tryPass(state, p, d) {
  const b = state.ball;
  if (b.owner !== p || p.actionCooldown > 0) return false;
  // Most advanced teammate in the aim direction.
  const goal = attackGoal(p.team);
  let ax = d.aimX - b.x;
  let ay = d.aimY - b.y;
  const alen = Math.hypot(ax, ay) || 1;
  ax /= alen;
  ay /= alen;
  let best = null;
  let bestScore = -Infinity;
  for (const q of state.players) {
    if (q.team !== p.team || q === p || q.role === 'GK') continue;
    const dx = q.x - b.x;
    const dy = q.y - b.y;
    const dist = Math.hypot(dx, dy) || 1;
    const dot = (dx * ax + dy * ay) / dist;
    if (dot < 0.2) continue;
    const gain = Math.hypot(goal.x - p.x, goal.y - p.y) - Math.hypot(goal.x - q.x, goal.y - q.y);
    const score = dot * 100 + gain;
    if (score > bestScore) {
      bestScore = score;
      best = q;
    }
  }
  if (!best) return false;
  // Lead the receiver: aim where they will be when the ball arrives, and
  // remember them so the AI chases the pass instead of standing still.
  const dx0 = best.x - b.x;
  const dy0 = best.y - b.y;
  const dist0 = Math.hypot(dx0, dy0) || 1;
  const arrive = dist0 / C.PASS_SPEED;
  const tx = best.x + best.vx * arrive;
  const ty = best.y + best.vy * arrive;
  const dx = tx - b.x;
  const dy = ty - b.y;
  const len = Math.hypot(dx, dy) || 1;
  b.vx = (dx / len) * C.PASS_SPEED;
  b.vy = (dy / len) * C.PASS_SPEED;
  b.owner = null;
  b.looseT = 0.12;
  b.noTouch = p;
  b.noTouchT = 0.3;
  b.passTarget = best;
  p.actionCooldown = C.PASS_COOLDOWN;
  state.lastTouch = p.team;
  state.lastTouchPlayer = p;
  state.events.push({ type: 'pass', t: state.elapsed, team: p.team, name: p.name, to: best.name });
  return true;
}

function integratePlayer(state, p, dt) {
  const d = p.decision;
  let speed = d.sprint ? C.SPRINT_SPEED : C.RUN_SPEED;
  // Dribbling slows the carrier: a chasing defender can close the gap.
  if (state.ball.owner === p) speed = Math.min(speed, C.CARRIER_MAX_SPEED);
  const desVx = d.mx * speed;
  const desVy = d.my * speed;
  const rate = desVx === 0 && desVy === 0 ? C.PLAYER_DECEL : C.PLAYER_ACCEL;
  p.vx = approach(p.vx, desVx, rate * dt);
  p.vy = approach(p.vy, desVy, rate * dt);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > 20) {
    p.facing.x = p.vx / sp;
    p.facing.y = p.vy / sp;
  }
}

function separatePlayers(state) {
  const ps = state.players;
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i];
      const b = ps[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = C.PLAYER_R * 2;
      if (d >= min || d === 0) continue;
      const push = (min - d) / 2;
      const nx = dx / d;
      const ny = dy / d;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
    }
  }
}

function clampPlayers(state) {
  for (const p of state.players) {
    if (p.x < C.FIELD.x + C.PLAYER_R) {
      p.x = C.FIELD.x + C.PLAYER_R;
      if (p.vx < 0) p.vx = 0;
    }
    if (p.x > C.FIELD_RIGHT - C.PLAYER_R) {
      p.x = C.FIELD_RIGHT - C.PLAYER_R;
      if (p.vx > 0) p.vx = 0;
    }
    if (p.y < C.FIELD.y + C.PLAYER_R) {
      p.y = C.FIELD.y + C.PLAYER_R;
      if (p.vy < 0) p.vy = 0;
    }
    if (p.y > C.FIELD_BOTTOM - C.PLAYER_R) {
      p.y = C.FIELD_BOTTOM - C.PLAYER_R;
      if (p.vy > 0) p.vy = 0;
    }
  }
}

function goalOrBounceX(state) {
  const b = state.ball;
  if (b.x - C.BALL_R <= C.FIELD.x) {
    if (Math.abs(b.y - C.FIELD_CY) < C.GOAL_HALF) {
      onGoal(state, 'tide');
      return true;
    }
    b.x = C.FIELD.x + C.BALL_R;
    if (b.vx < 0) b.vx = -b.vx * C.WALL_BOUNCE;
  }
  if (b.x + C.BALL_R >= C.FIELD_RIGHT) {
    if (Math.abs(b.y - C.FIELD_CY) < C.GOAL_HALF) {
      onGoal(state, 'ember');
      return true;
    }
    b.x = C.FIELD_RIGHT - C.BALL_R;
    if (b.vx > 0) b.vx = -b.vx * C.WALL_BOUNCE;
  }
  return false;
}

function updateBall(state, dt) {
  const b = state.ball;
  if (b.owner) {
    const o = b.owner;
    b.x = o.x + o.facing.x * C.DRIBBLE_LEAD;
    b.y = o.y + o.facing.y * C.DRIBBLE_LEAD;
    b.vx = o.vx + o.facing.x * C.DRIBBLE_PUSH;
    b.vy = o.vy + o.facing.y * C.DRIBBLE_PUSH;
    b.angle += Math.hypot(b.vx, b.vy) * dt * 0.02;
    // Tackle first: a keeper on the line meets a dribbled ball before it
    // can cross. Only then does the goal-line wall judge the ball.
    for (const p of state.players) {
      if (p.team === o.team) continue;
      if (Math.hypot(p.x - b.x, p.y - b.y) >= C.PLAYER_R + C.BALL_R + C.TACKLE_REACH) continue;
      let nx = b.x - p.x;
      let ny = b.y - p.y;
      const l = Math.hypot(nx, ny) || 1;
      nx /= l;
      ny /= l;
      // The ball squirts sideways off the tackle, so the carrier cannot
      // just pick it straight back up — it becomes a real scramble.
      const side = state.rng() < 0.5 ? 1 : -1;
      b.vx = -ny * side * 300 + p.vx * 0.3;
      b.vy = nx * side * 300 + p.vy * 0.3;
      b.owner = null;
      b.looseT = 0.12;
      b.noTouch = o;
      b.noTouchT = 0.35;
      // A tackle at the line stops the ball there: pull it back inside so
      // its edge hanging over the line is not read as a goal next step.
      if (b.x + C.BALL_R > C.FIELD_RIGHT) b.x = C.FIELD_RIGHT - C.BALL_R;
      if (b.x - C.BALL_R < C.FIELD.x) b.x = C.FIELD.x + C.BALL_R;
      state.events.push({ type: 'tackle', t: state.elapsed, team: p.team, name: p.name });
      break;
    }
    if (b.owner) {
      // A dribbled ball carried over the line is a goal; otherwise the
      // goal-line wall holds it (the carrier is clamped inside the pitch).
      if (goalOrBounceX(state)) return;
      if (b.y - C.BALL_R < C.FIELD.y) b.y = C.FIELD.y + C.BALL_R;
      if (b.y + C.BALL_R > C.FIELD_BOTTOM) b.y = C.FIELD_BOTTOM - C.BALL_R;
    }
    return;
  }

  // Free ball: roll, grass friction, walls, goals, traps and blocks.
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const fr = Math.pow(C.BALL_FRICTION, dt);
  b.vx *= fr;
  b.vy *= fr;
  b.angle += Math.hypot(b.vx, b.vy) * dt * 0.02;
  if (Math.hypot(b.vx, b.vy) < 4) {
    b.vx = 0;
    b.vy = 0;
  }
  if (b.y - C.BALL_R < C.FIELD.y) {
    b.y = C.FIELD.y + C.BALL_R;
    if (b.vy < 0) b.vy = -b.vy * C.WALL_BOUNCE;
  }
  if (b.y + C.BALL_R > C.FIELD_BOTTOM) {
    b.y = C.FIELD_BOTTOM - C.BALL_R;
    if (b.vy > 0) b.vy = -b.vy * C.WALL_BOUNCE;
  }
  // Traps and blocks meet the ball BEFORE the goal line judges it: a
  // keeper standing on the line saves a shot that reaches them, even when
  // the ball's edge is already kissing the line.
  if (b.looseT <= 0) {
    const near = [...state.players].sort(
      (a, c) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 - ((c.x - b.x) ** 2 + (c.y - b.y) ** 2),
    );
    for (const p of near) {
      // A keeper's dive covers a little more ground than a field player's
      // body: that is what turns a shot a pixel past them into a save.
      const reach = C.PLAYER_R + C.BALL_R + (p.role === 'GK' ? C.GK_SAVE_REACH : 4);
      if (Math.hypot(p.x - b.x, p.y - b.y) > reach) continue;
      // The player who just released the ball is kept off it briefly.
      if (p === b.noTouch && b.noTouchT > 0) continue;
      const speed = Math.hypot(b.vx, b.vy);
      if (speed <= 430) {
        // Trap it. A keeper smothering a real shot earns a save.
        if (speed > 260 && p.role === 'GK') state.stats[p.team].saves++;
        b.owner = p;
        b.passTarget = null;
        state.stats[p.team].touches++;
        state.lastTouch = p.team;
        state.lastTouchPlayer = p;
        break;
      }
      // A fast ball: body block (or a keeper save) deflects it away. Bodies
      // overlap, so a ball already touching a player bounces off even when
      // its centre is drifting past them — otherwise shots slip through a
      // keeper standing on the line.
      const d = Math.hypot(p.x - b.x, p.y - b.y);
      let nx = b.x - p.x;
      let ny = b.y - p.y;
      const l = Math.hypot(nx, ny) || 1;
      nx /= l;
      ny /= l;
      const vn = b.vx * nx + b.vy * ny;
      if (d < C.PLAYER_R + C.BALL_R + (p.role === 'GK' ? C.GK_SAVE_REACH : 0) || vn < 0) {
        b.vx = (b.vx - 2 * vn * nx) * 0.5 + (state.rng() - 0.5) * 80;
        b.vy = (b.vy - 2 * vn * ny) * 0.5 + (state.rng() - 0.5) * 80;
        if (p.role === 'GK') state.stats[p.team].saves++;
        b.passTarget = null;
        b.looseT = 0.12;
        state.events.push({
          type: p.role === 'GK' ? 'save' : 'block',
          t: state.elapsed,
          team: p.team,
          name: p.name,
        });
      }
      break; // only the nearest player meets the ball each step
    }
  }
  if (b.owner) return; // trapped it on the line
  if (goalOrBounceX(state)) return;
}

function autoSwitch(state) {
  if (state.phase !== 'play') return;
  const controlled = state.players[state.controlledIndex];
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== 'ember' || p.role === 'GK') continue;
    const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (!best || best === controlled) return;
  const cd = Math.hypot(controlled.x - state.ball.x, controlled.y - state.ball.y);
  if (bestD < cd - C.SWITCH_HYSTERESIS) {
    controlled.controlled = false;
    state.controlledIndex = state.players.indexOf(best);
    best.controlled = true;
    state.events.push({ type: 'switch', t: state.elapsed, name: best.name });
  }
}

// One fixed step. `input` drives the controlled player
// ({mx, my, sprint, aimX, aimY, shoot, pass}); it is ignored outside play.
export function stepWorld(state, input, dt = C.DT) {
  if (state.paused) return;
  if (state.phase === 'countdown') {
    state.countdownT -= dt;
    if (state.countdownT <= 0) {
      state.countdownT = 0;
      state.phase = 'play';
    }
    return;
  }
  if (state.phase === 'goal') {
    state.goalT -= dt;
    updateConfetti(state, dt);
    if (state.goalT <= 0) {
      const conceding = state.goalScorerTeam === 'ember' ? 'tide' : 'ember';
      setupKickoff(state, conceding);
    }
    return;
  }
  if (state.phase !== 'play') return;

  state.elapsed += dt;
  state.timeLeft -= dt;
  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    state.phase = 'fulltime';
    state.events.push({ type: 'fulltime', t: state.elapsed, score: { ...state.score } });
    return;
  }
  for (const p of state.players) {
    if (p.actionCooldown > 0) p.actionCooldown -= dt;
  }
  if (state.aiShootCd.ember > 0) state.aiShootCd.ember -= dt;
  if (state.aiShootCd.tide > 0) state.aiShootCd.tide -= dt;
  if (state.shootDeniedT > 0) state.shootDeniedT -= dt;
  if (state.ball.looseT > 0) state.ball.looseT -= dt;
  if (state.ball.noTouchT > 0) {
    state.ball.noTouchT -= dt;
    if (state.ball.noTouchT <= 0) state.ball.noTouch = null;
  }

  const controlled = state.players[state.controlledIndex];
  for (const p of state.players) {
    if (p === controlled && !state.autopilot) {
      p.decision = inputToDecision(state, p, input || {});
    } else {
      p.decision = decidePlayer(state, p);
    }
  }
  for (const p of state.players) {
    if (p.decision.shoot) {
      tryShoot(state, p, p.decision, p !== controlled || state.autopilot);
    } else if (p.decision.pass) {
      tryPass(state, p, p.decision);
    }
  }
  for (const p of state.players) integratePlayer(state, p, dt);
  separatePlayers(state);
  clampPlayers(state);
  updateBall(state, dt);
  autoSwitch(state);
}

// A short text summary of the result, for the full-time screen.
export function resultText(state) {
  if (state.score.ember > state.score.tide) return 'Ember Strikers lift the Solar Cup!';
  if (state.score.tide > state.score.ember) return 'Tide Rovers lift the Solar Cup!';
  return 'Dead level after two minutes — honours shared.';
}
