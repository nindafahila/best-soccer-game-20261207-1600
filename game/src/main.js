// Ember Strikers — browser entry point.
// Two modes: screenshot mode (?shot=kickoff|play|goal|fulltime&seed=N)
// stages one frame synchronously and stops; normal mode runs the match
// on requestAnimationFrame with a fixed 1/60 s accumulator.
import { createMatch, startMatch, stepWorld, DT } from './world.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createSound } from './sound.js';
import { stageScene } from './shots.js';

const params = new URLSearchParams(location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isFinite(seedParam) ? seedParam >>> 0 : (Math.random() * 0x7fffffff) | 0;
const shot = params.get('shot');

const canvas = document.getElementById('game');
canvas.width = 1280;
canvas.height = 720;
const status = document.getElementById('status');

function announce(state) {
  if (!status) return;
  if (state.phase === 'title') status.textContent = 'Ember Strikers. Tekan Enter untuk kick-off.';
  else if (state.phase === 'play') status.textContent = `Ember ${state.score.ember}, Tide ${state.score.tide}.`;
  else if (state.phase === 'goal') status.textContent = `Gol! ${state.scorer ? state.scorer.name : ''}. Ember ${state.score.ember}, Tide ${state.score.tide}.`;
  else if (state.phase === 'fulltime') status.textContent = `Full time. Ember ${state.score.ember}, Tide ${state.score.tide}.`;
}

if (shot) {
  // Screenshot mode: one staged frame, no loop, no sound.
  const { state, ok, detail } = stageScene(shot, seed);
  const renderer = createRenderer(canvas);
  if (state) {
    renderer.render(state, { mouse: { x: 640, y: 360, inside: false }, now: 0, muted: false });
    announce(state);
  }
  document.title = `Ember Strikers — ${shot}`;
  window.__shot = { ok, detail, shot, seed };
} else {
  let state = createMatch(seed);
  const renderer = createRenderer(canvas);
  const input = createInput(canvas);
  const sound = createSound();
  let prevPhase = state.phase;
  let prevScore = `${state.score.ember}-${state.score.tide}`;
  let last = performance.now();
  let acc = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;

    const keys = input.read();
    if (keys.mute) sound.toggleMute();
    if (state.phase === 'title' && keys.start) {
      startMatch(state);
      sound.whistle(false);
      sound.startCrowd();
      sound.click();
    } else if (state.phase !== 'title' && keys.restart) {
      state = createMatch((Math.random() * 0x7fffffff) | 0);
      startMatch(state);
      sound.whistle(false);
      sound.startCrowd();
    } else if (keys.pause && (state.phase === 'play' || state.phase === 'countdown')) {
      state.paused = !state.paused;
      sound.click();
    }
    input.consume();

    if (!state.paused) {
      acc += dt;
      let first = true;
      while (acc >= DT) {
        // Edge-triggered actions only fire on the first step of the frame.
        const stepInput = first ? keys : { ...keys, shoot: false, pass: false };
        stepWorld(state, stepInput, DT);
        first = false;
        acc -= DT;
      }
    }

    if (state.phase !== prevPhase) {
      if (state.phase === 'goal') sound.goalCheer();
      if (state.phase === 'fulltime') {
        sound.whistle(true);
        sound.stopCrowd();
      }
      prevPhase = state.phase;
      announce(state);
    }
    const scoreNow = `${state.score.ember}-${state.score.tide}`;
    if (scoreNow !== prevScore) {
      prevScore = scoreNow;
      announce(state);
    }

    renderer.render(state, {
      mouse: input.mouse,
      now,
      muted: sound.muted,
    });
  }

  announce(state);
  requestAnimationFrame(frame);
}
