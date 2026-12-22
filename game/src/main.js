// Boot and the one loop: fixed 1/60 s simulation steps, renderer paints each frame.
// Screens: title (grid behind it) -> countdown -> race -> results, with pause anywhere.
// ?seed=N fixes the race; ?shot=grid|play|final|results stages that scene for screenshots.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, PHASE_FINISH } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_RACE, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, world.track);
const audio = createAudio();

function readBest() {
  try { return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0; }
  catch { return 0; }
}
function saveBest(value) {
  try { window.localStorage.setItem(BEST_KEY, String(value)); } catch { /* private window */ }
}

if (shot) {
  const scene = stageShot(shot, world);
  let painted = 0;
  const paint = () => {
    renderer.draw(world.state, scene.screen, world.updatePlaces(), 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let announcedFinish = false;

  function announce(message) { status.textContent = message; }
  function startRace() {
    world.reset();
    accumulator = 0;
    announcedFinish = false;
    screen = SCREEN_RACE;
    audio.unlock();
    announce('On the grid. Three laps. Your echo kart follows your line and collects items you miss.');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, 0.25);
    last = now;
    const actions = input.takeActions();
    const clicked = input.takeClick();
    if (actions & ACTION_MUTE) announce(audio.toggleMute() ? 'Muted.' : 'Sound on.');
    if (screen === SCREEN_TITLE && (actions & ACTION_CONFIRM)) startRace();
    else if (screen === SCREEN_RACE && world.state.phase === PHASE_FINISH && (actions & ACTION_CONFIRM)) startRace();
    else if (screen === SCREEN_RACE && (actions & ACTION_PAUSE)) { screen = SCREEN_PAUSED; announce('Paused.'); }
    else if (screen === SCREEN_PAUSED && (actions & (ACTION_PAUSE | ACTION_CONFIRM))) { screen = SCREEN_RACE; announce('Racing.'); }

    if (screen === SCREEN_RACE) {
      const controls = input.read(world.state.karts[0].angle);
      if (clicked && world.state.phase !== PHASE_FINISH) controls.useItem = true;
      let first = true;
      while (accumulator >= STEP) {
        const stepInput = first ? controls : { ...controls, useItem: false, reset: false };
        first = false;
        const events = world.step(STEP, stepInput);
        for (const event of events) audio.play(event);
        accumulator -= STEP;
        if (world.state.phase === PHASE_FINISH && !announcedFinish) {
          announcedFinish = true;
          const player = world.state.karts[0];
          if (best === 0 || player.finishTime < best) { best = player.finishTime; saveBest(best); }
          announce(`Finished place ${player.place} of 8 in ${player.finishTime.toFixed(1)} seconds. Press Enter to race again.`);
        }
      }
    } else {
      accumulator = 0;
      if (screen === SCREEN_TITLE) world.state.time += STEP; // title backdrop stays alive
    }
    renderer.draw(world.state, screen, world.updatePlaces(), best);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) screen = SCREEN_PAUSED;
  });
  announce('Echo Lap GP. Press Enter or click to race.');
  requestAnimationFrame(frame);
}
