// Screenshot scenes behind ?shot=grid|play|final|results. Each one plays the real race
// forward from a fresh grid with an autopilot on the player's kart (look ahead on the
// spline, hold a lane, drift the fast corners, fire items), so every frame is a moment
// the game genuinely reaches and the same seed always gives the same frame.
import { STEP } from './config.js';
import { PHASE_FINISH } from './world.js';
import { SCREEN_RACE } from './render.js';
import { angleDiff, clamp } from './random.js';

function autopilot(world) {
  const { state, track } = world;
  const player = state.karts[0];
  const look = 165 + Math.abs(player.speed) * 0.42;
  const lane = Math.sin(state.raceTime * 0.5) * 34;
  const target = track.pointAt(player.progress + look, lane);
  const diff = angleDiff(Math.atan2(target.y - player.y, target.x - player.x), player.angle);
  const curve = track.pointAt(player.progress + 240).curve;
  const top = curve > 0.55 ? 330 : curve > 0.34 ? 392 : 470;
  return {
    steer: clamp(diff * 2.5, -1, 1),
    throttle: player.speed < top ? 1 : 0,
    brake: player.speed > top + 60 && Math.abs(diff) > 0.5,
    drift: Math.abs(diff) > 0.6 && player.speed > 315,
    useItem: !!player.item && state.raceTime % 7 < STEP * 1.5,
    reset: false,
  };
}

function run(world, seconds, until = null) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    world.step(STEP, autopilot(world));
    if (until && until(world.state)) break;
  }
}

export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    run(world, 14.6);                       // pack still together, echo trailing, items live
  } else if (name === 'final') {
    run(world, 150, (s) => s.karts[0].lap >= 3 && s.karts[0].progress % world.track.length > world.track.length * 0.72);
  } else if (name === 'results') {
    run(world, 240, (s) => s.phase === PHASE_FINISH);
    run(world, 0.4);
  } else {
    run(world, 0.55);                       // grid: countdown lights, 8 karts, gantry
  }
  return { screen: SCREEN_RACE };
}
