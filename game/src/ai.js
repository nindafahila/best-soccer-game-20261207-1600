// Ember Strikers — team AI. Pure functions of the match state: no DOM,
// no Math.random, every guess comes from state.rng so a seed replays.
import * as C from './config.js';

// Centre of the goal this team attacks.
export function attackGoal(teamId) {
  return teamId === 'ember'
    ? { x: C.FIELD_RIGHT, y: C.FIELD_CY }
    : { x: C.FIELD.x, y: C.FIELD_CY };
}

// Centre of the goal this team defends.
export function ownGoal(teamId) {
  return teamId === 'ember'
    ? { x: C.FIELD.x, y: C.FIELD_CY }
    : { x: C.FIELD_RIGHT, y: C.FIELD_CY };
}

// A player's formation anchor on the pitch (fx runs from its own goal
// toward the goal it attacks).
export function formationPos(player) {
  const slot = C.FORMATION[player.slot];
  const fx = slot.fx;
  const x =
    player.team === 'ember'
      ? C.FIELD.x + fx * C.FIELD.w
      : C.FIELD.x + (1 - fx) * C.FIELD.w;
  return { x, y: C.FIELD.y + slot.fy * C.FIELD.h };
}

// A unit move toward (tx, ty); standing still inside 6 px.
export function moveToward(px, py, tx, ty, sprint) {
  const dx = tx - px;
  const dy = ty - py;
  const d = Math.hypot(dx, dy);
  if (d < 6) return { mx: 0, my: 0, sprint: false };
  return { mx: dx / d, my: dy / d, sprint };
}

function idleDecision(aimX, aimY) {
  return { mx: 0, my: 0, sprint: false, shoot: false, pass: false, aimX, aimY };
}

// The teammate furthest toward the opponent goal who is clearly ahead of
// the passer and close enough to reach. Null when nobody qualifies.
export function bestPassMate(state, p, allowKeeper = false) {
  const goal = attackGoal(p.team);
  const myDist = Math.hypot(goal.x - p.x, goal.y - p.y);
  let best = null;
  let bestGain = -Infinity;
  for (const q of state.players) {
    if (q.team !== p.team || q === p) continue;
    if (!allowKeeper && q.role === 'GK') continue;
    const qDist = Math.hypot(goal.x - q.x, goal.y - q.y);
    const gain = myDist - qDist; // positive: the mate is closer to goal
    if (gain < 40) continue;
    if (Math.hypot(q.x - p.x, q.y - p.y) > 650) continue;
    if (gain > bestGain) {
      bestGain = gain;
      best = q;
    }
  }
  return best;
}

// Where a rolling ball will be when this player can reach it: run at the
// meeting point, not at where the ball is now.
export function interceptPoint(px, py, ball) {
  const dist = Math.hypot(ball.x - px, ball.y - py);
  const t = Math.min(Math.max(dist / C.SPRINT_SPEED, 0), 0.6);
  return { x: ball.x + ball.vx * t, y: ball.y + ball.vy * t };
}

// How much closer to the goal q is than p, in px.
export function passGain(state, p, q) {
  const goal = attackGoal(p.team);
  return (
    Math.hypot(goal.x - p.x, goal.y - p.y) - Math.hypot(goal.x - q.x, goal.y - q.y)
  );
}

function decideWithBall(state, p) {
  const goal = attackGoal(p.team);
  const b = state.ball;
  const distGoal = Math.hypot(goal.x - p.x, goal.y - p.y);
  const ballSpeed = Math.hypot(b.vx, b.vy);

  // In range: plant the feet, then shoot at the far corner from the keeper.
  if (distGoal < C.SHOOT_RANGE && state.aiShootCd[p.team] <= 0) {
    if (ballSpeed >= C.SHOT_MAX_BALL_SPEED) {
      return idleDecision(goal.x, goal.y);
    }
    const gk = state.players.find((q) => q.team !== p.team && q.role === 'GK');
    const aimY = gk && gk.y > C.FIELD_CY ? C.FIELD_CY - 52 : C.FIELD_CY + 52;
    return {
      mx: 0,
      my: 0,
      sprint: false,
      shoot: true,
      pass: false,
      aimX: goal.x + (p.team === 'ember' ? -6 : 6),
      aimY: aimY + (state.rng() - 0.5) * 110,
    };
  }

  // A mate is further up the pitch: lay it off when pressed, or when the
  // mate is far further up — otherwise keep the ball and drive at goal.
  const mate = bestPassMate(state, p);
  if (mate) {
    let nearestFoe = Infinity;
    for (const q of state.players) {
      if (q.team === p.team) continue;
      nearestFoe = Math.min(nearestFoe, Math.hypot(q.x - p.x, q.y - p.y));
    }
    if (nearestFoe < 80 || passGain(state, p, mate) > 150) {
      return { mx: 0, my: 0, sprint: false, shoot: false, pass: true, aimX: mate.x, aimY: mate.y };
    }
  }

  // Otherwise dribble at the goal, swerving around a defender in the way.
  let dx = goal.x - p.x;
  let dy = goal.y - p.y;
  const dl = Math.hypot(dx, dy) || 1;
  dx /= dl;
  dy /= dl;
  let blocker = null;
  let blockerD = Infinity;
  for (const q of state.players) {
    if (q.team === p.team) continue;
    const ox = q.x - p.x;
    const oy = q.y - p.y;
    const od = Math.hypot(ox, oy);
    if (od >= 35 || od >= blockerD) continue;
    if ((ox * dx + oy * dy) / (od || 1) < 0.55) continue; // not in our path
    blocker = q;
    blockerD = od;
  }
  if (blocker) {
    const side = (blocker.y - p.y) * dx - (blocker.x - p.x) * dy > 0 ? -1 : 1;
    const a = 0.35 * side;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const rx = dx * cos - dy * sin;
    const ry = dx * sin + dy * cos;
    dx = rx;
    dy = ry;
  }
  return {
    mx: dx,
    my: dy,
    sprint: distGoal > 420,
    shoot: false,
    pass: false,
    aimX: goal.x,
    aimY: goal.y,
  };
}

function decideKeeper(state, p) {
  const b = state.ball;
  const own = ownGoal(p.team);
  const inward = p.team === 'ember' ? 1 : -1; // into the pitch from our line
  const lineX = p.team === 'ember' ? C.FIELD.x + 26 : C.FIELD_RIGHT - 26;

  // We have it: clear it upfield to the furthest mate.
  if (b.owner === p) {
    const mate = bestPassMate(state, p, true);
    if (mate) {
      return { mx: 0, my: 0, sprint: false, shoot: false, pass: true, aimX: mate.x, aimY: mate.y };
    }
    const goal = attackGoal(p.team);
    return { mx: 0, my: 0, sprint: false, shoot: true, pass: false, aimX: goal.x, aimY: goal.y };
  }

  // A fast ball is flying at our goal: cut the angle, with a small guess.
  const speed = Math.hypot(b.vx, b.vy);
  const flyingAtUs = p.team === 'ember' ? b.vx < -60 : b.vx > 60;
  if (!b.owner && speed > 320 && flyingAtUs) {
    const t = (own.x - b.x) / (b.vx || 1);
    if (t > 0 && t < 1.2) {
      const yPred = b.y + b.vy * t;
      if (Math.abs(yPred - C.FIELD_CY) < C.GOAL_HALF + 60) {
        const guess = (state.rng() - 0.5) * 12;
        return {
          ...moveToward(p.x, p.y, own.x + inward * 14, yPred + guess, true),
          shoot: false,
          pass: false,
          aimX: b.x,
          aimY: b.y,
        };
      }
    }
  }

  // A loose ball close to goal: step out a little to smother it. A carrier
  // dribbling in does NOT drag us off the line — that only opens the goal.
  const dGoal = Math.hypot(b.x - own.x, b.y - C.FIELD_CY);
  if (!b.owner && dGoal < 130) {
    const along = (b.x - lineX) * inward;
    const clamped = Math.min(Math.max(along, -10), 50);
    return {
      ...moveToward(p.x, p.y, lineX + clamped * inward, b.y, true),
      shoot: false,
      pass: false,
      aimX: b.x,
      aimY: b.y,
    };
  }

  // Otherwise hold the line, shuffled 50% of the way toward the ball.
  const y = C.FIELD_CY + (b.y - C.FIELD_CY) * C.GK_SHIFT;
  return {
    ...moveToward(p.x, p.y, lineX, y, false),
    shoot: false,
    pass: false,
    aimX: b.x,
    aimY: b.y,
  };
}

// One decision for one player: {mx, my, sprint, shoot, pass, aimX, aimY}.
export function decidePlayer(state, p) {
  if (p.role === 'GK') return decideKeeper(state, p);
  const b = state.ball;
  if (b.owner === p) return decideWithBall(state, p);

  // A teammate has it: push up in support, off to one side of the carrier.
  if (b.owner && b.owner.team === p.team) {
    const dir = p.team === 'ember' ? 1 : -1;
    const side = p.number % 2 === 0 ? -130 : 130;
    const tx = Math.min(Math.max(b.owner.x + dir * 140, C.FIELD.x + 24), C.FIELD_RIGHT - 24);
    const ty = Math.min(Math.max(b.owner.y + side, C.FIELD.y + 24), C.FIELD_BOTTOM - 24);
    return {
      ...moveToward(p.x, p.y, tx, ty, false),
      shoot: false,
      pass: false,
      aimX: b.x,
      aimY: b.y,
    };
  }

  // The pass is coming to us: run to the meeting point, fast.
  if (!b.owner && b.passTarget === p) {
    const pt = interceptPoint(p.x, p.y, b);
    return {
      ...moveToward(p.x, p.y, pt.x, pt.y, true),
      shoot: false,
      pass: false,
      aimX: pt.x,
      aimY: pt.y,
    };
  }

  // Rank the outfielders by distance to the ball: nearest hunts it, and
  // when an opponent carries it the second-nearest screens goal-side of
  // the carrier, so the run at goal meets a body instead of open grass.
  const mates = state.players
    .filter((q) => q.team === p.team && q.role !== 'GK')
    .sort((a, c) => Math.hypot(a.x - b.x, a.y - b.y) - Math.hypot(c.x - b.x, c.y - b.y));
  if (mates[0] === p) {
    const pt = b.owner ? { x: b.x, y: b.y } : interceptPoint(p.x, p.y, b);
    const d = Math.hypot(pt.x - p.x, pt.y - p.y);
    return {
      ...moveToward(p.x, p.y, pt.x, pt.y, d > 260),
      shoot: false,
      pass: false,
      aimX: pt.x,
      aimY: pt.y,
    };
  }
  if (b.owner && b.owner.team !== p.team && mates[1] === p) {
    const goal = attackGoal(b.owner.team);
    const dx = goal.x - b.owner.x;
    const dy = goal.y - b.owner.y;
    const dl = Math.hypot(dx, dy) || 1;
    const tx = Math.min(
      Math.max(b.owner.x + (dx / dl) * 45, C.FIELD.x + 24),
      C.FIELD_RIGHT - 24,
    );
    const ty = Math.min(
      Math.max(b.owner.y + (dy / dl) * 45, C.FIELD.y + 24),
      C.FIELD_BOTTOM - 24,
    );
    const d = Math.hypot(tx - p.x, ty - p.y);
    return {
      ...moveToward(p.x, p.y, tx, ty, d > 120),
      shoot: false,
      pass: false,
      aimX: b.x,
      aimY: b.y,
    };
  }
  // The rest hold a formation that shifts with the ball.
  const home = formationPos(p);
  const ax = home.x + (b.x - C.FIELD_CX) * 0.15;
  const ay = home.y + (b.y - C.FIELD_CY) * 0.12;
  const cx = Math.min(Math.max(ax, C.FIELD.x + 24), C.FIELD_RIGHT - 24);
  const cy = Math.min(Math.max(ay, C.FIELD.y + 24), C.FIELD_BOTTOM - 24);
  return {
    ...moveToward(p.x, p.y, cx, cy, false),
    shoot: false,
    pass: false,
    aimX: b.x,
    aimY: b.y,
  };
}
