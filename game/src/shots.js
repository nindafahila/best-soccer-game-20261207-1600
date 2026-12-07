// Ember Strikers — screenshot staging (?shot=...&seed=N).
// No DOM, no loop, no sound: build a match, drive the controlled player
// with a simple autopilot (chase the ball, shoot when close, otherwise
// dribble at the goal) and stop the moment a scene's condition holds.
// A scene that needs goals tries seeds upward from the given one, at most 6.
import * as C from './config.js';
import { createMatch, startMatch, stepWorld } from './world.js';
import { attackGoal, decidePlayer, interceptPoint, moveToward } from './ai.js';

export const SHOT_NAMES = ['kickoff', 'play', 'goal', 'fulltime'];
const MAX_SEEDS = 6;

// The autopilot's input for the controlled player this step.
export function autopilotDecision(state) {
  const p = state.players[state.controlledIndex];
  const b = state.ball;
  const goal = attackGoal('ember');
  const distGoal = Math.hypot(goal.x - p.x, goal.y - p.y);
  if (b.owner === p) {
    const ballSpeed = Math.hypot(b.vx, b.vy);
    // Dribble in close before shooting: a shot from 330 px gives the
    // keeper time to set, a shot from ~220 px does not.
    if (distGoal < 220) {
      if (ballSpeed >= C.SHOT_MAX_BALL_SPEED) {
        // Plant the feet so the shot is legal.
        return { mx: 0, my: 0, sprint: false, shoot: false, pass: false, aimX: goal.x, aimY: goal.y };
      }
      const gk = state.players.find((q) => q.team === 'tide' && q.role === 'GK');
      const aimY = gk && gk.y > C.FIELD_CY ? C.FIELD_CY - 52 : C.FIELD_CY + 52;
      return {
        mx: 0,
        my: 0,
        sprint: false,
        shoot: true,
        pass: false,
        aimX: goal.x - 6,
        aimY: aimY + (state.rng() - 0.5) * 40,
      };
    }
    return decidePlayer(state, p);
  }
  // Chase the ball (the meeting point when it is rolling free).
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

// One attempt at one scene from one seed. Returns {state, seedUsed, ok, detail}.
function tryStage(name, seed) {
  const state = createMatch(seed);
  state.autopilot = true;
  startMatch(state);
  const maxSteps = 60 * 300; // five minutes of simulation, plenty
  for (let i = 0; i < maxSteps; i++) {
    stepWorld(state, autopilotDecision(state), C.DT);
    if (name === 'play') {
      // The clock reads 1:23 for a whole second (82 < timeLeft <= 83).
      // Sample the END of that second, not the first step in it: the play
      // has a second to settle, so the frame shows the attack developed
      // instead of the ball still stuck where the goal left it.
      if (
        state.phase === 'play' &&
        state.score.ember === 1 &&
        state.score.tide === 0 &&
        state.timeLeft <= 82.05 &&
        state.timeLeft > 82
      ) {
        return { state, seedUsed: seed, ok: true, detail: `1-0, ${state.timeLeft.toFixed(1)}s left` };
      }
      if (state.phase === 'fulltime' || state.score.tide > 0 || state.score.ember > 1) {
        return { state, seedUsed: seed, ok: false, detail: `drifted to ${state.score.ember}-${state.score.tide}` };
      }
      if (state.timeLeft <= 82) {
        return { state, seedUsed: seed, ok: false, detail: `missed the 1:23 window (${state.score.ember}-${state.score.tide})` };
      }
    }
    if (name === 'goal') {
      if (
        state.phase === 'goal' &&
        state.scorer &&
        state.scorer.name === 'Kiki' &&
        state.score.ember === 1 &&
        state.score.tide === 0
      ) {
        // Step a little into the celebration so the confetti has spread.
        for (let j = 0; j < 36; j++) stepWorld(state, autopilotDecision(state), C.DT);
        return { state, seedUsed: seed, ok: true, detail: 'Kiki scored, 1-0' };
      }
      if (state.score.ember > 0 || state.score.tide > 0) {
        return { state, seedUsed: seed, ok: false, detail: `first goal by ${state.scorer ? state.scorer.name : '?'}` };
      }
      if (state.phase === 'fulltime') {
        return { state, seedUsed: seed, ok: false, detail: 'full time, no Kiki goal' };
      }
    }
    if (name === 'fulltime') {
      if (state.phase === 'fulltime') {
        if (state.score.ember === 2 && state.score.tide === 1) {
          return { state, seedUsed: seed, ok: true, detail: 'full time 2-1' };
        }
        return { state, seedUsed: seed, ok: false, detail: `full time ${state.score.ember}-${state.score.tide}` };
      }
    }
  }
  return { state, seedUsed: seed, ok: false, detail: 'step budget exhausted' };
}

// Stage one named scene. `kickoff` needs no simulation at all.
export function stageScene(name, seed) {
  if (name === 'kickoff') {
    return { state: createMatch(seed), seedUsed: seed, ok: true, detail: 'title screen' };
  }
  let last = null;
  for (let s = seed; s < seed + MAX_SEEDS; s++) {
    const r = tryStage(name, s);
    if (r.ok) return r;
    last = r;
  }
  return {
    state: last ? last.state : null,
    seedUsed: null,
    ok: false,
    detail: `no seed in ${seed}..${seed + MAX_SEEDS - 1} staged ${name} (last: ${last ? last.detail : 'none'})`,
  };
}
