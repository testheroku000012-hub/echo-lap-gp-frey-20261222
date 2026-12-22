// Race simulation: 8 karts on a starting grid, arcade drift physics, AI rivals with
// personalities, item boxes, hazards, lap/place tracking and the ECHO partner — a translucent
// replay of your own racing line trailing behind you that still collects what you missed.
// Pure simulation (no DOM), fixed-step, seeded: the same inputs always replay the same race.
import { ECHO, ITEM_KEYS, KART, LAPS, RACER_DEFS } from './config.js';
import { createTrack } from './track.js';
import { angleDiff, clamp } from './random.js';

export const PHASE_GRID = 'grid';       // countdown on the grid
export const PHASE_RACE = 'race';
export const PHASE_FINISH = 'finish';   // player crossed the line; results are in

function makeKart(def, index, track) {
  const row = Math.floor(index / 2), col = index % 2;
  const progress = -70 - row * 78;
  const lateral = col === 0 ? -52 : 52;
  const at = track.pointAt(progress, lateral);
  return {
    index, def, name: def.name, color: def.color, accent: def.accent,
    x: at.x, y: at.y, angle: at.angle, vx: 0, vy: 0, speed: 0,
    progress, lateral, sampleIndex: at.index, lap: 1, place: index + 1,
    item: null, boost: 0, shield: 0, comet: 0, spin: 0, wobble: 0,
    drifting: false, driftCharge: 0, offroad: false, finished: false,
    finishTime: 0, bestLap: Infinity, lapStart: 0, lastLap: 0,
    aiLane: def.lane, aiWobble: index * 1.7, itemTimer: 0, stuck: 0,
    isPlayer: index === 0, wrongWay: false,
  };
}

export function createWorld(rng) {
  const track = createTrack();
  const state = {
    phase: PHASE_GRID, countdown: 3.6, time: 0, raceTime: 0,
    karts: [], boxes: [], slicks: [], pulses: [], popups: [], particles: [],
    echo: { x: 0, y: 0, angle: 0, meter: 0, active: false, collects: 0, pulsesFired: 0 },
    playerHistory: [], banner: '', bannerTimer: 0, finalLapShown: false,
    events: [], shake: 0,
  };

  function reset() {
    state.phase = PHASE_GRID;
    state.countdown = 3.6;
    state.time = 0; state.raceTime = 0;
    state.karts = RACER_DEFS.map((def, i) => makeKart(def, i, track));
    // Player starts mid-grid (4th slot visuals, 1st in our hearts): swap slot with index 3
    // so the camera frames rivals ahead to chase and rivals behind to defend from.
    const p = state.karts[0], other = state.karts[3];
    for (const k of ['x', 'y', 'angle', 'progress', 'lateral', 'sampleIndex']) {
      [p[k], other[k]] = [other[k], p[k]];
    }
    state.boxes = [];
    for (const rowProgress of track.itemRows) {
      for (const lane of [-62, 0, 62]) {
        const at = track.pointAt(rowProgress, lane);
        state.boxes.push({ x: at.x, y: at.y, progress: rowProgress, lane, active: true, respawn: 0, spin: rng.range(0, 6) });
      }
    }
    state.slicks = []; state.pulses = []; state.popups = []; state.particles = [];
    state.echo = { x: p.x, y: p.y, angle: p.angle, meter: 0, active: false, collects: 0, pulsesFired: 0 };
    state.playerHistory = [];
    state.banner = ''; state.bannerTimer = 0; state.finalLapShown = false;
    state.events = []; state.shake = 0;
    updatePlaces();
  }

  function popup(x, y, text, color = '#ffffff', big = false) {
    if (!big && state.popups.length >= 5) return; // cap chatter so pulses stay readable
    state.popups.push({ x, y, text, color, big, age: 0, life: big ? 1.9 : 1.35 });
  }
  function burst(x, y, color, n = 14, speed = 170) {
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, Math.PI * 2), s = rng.range(speed * 0.3, speed);
      state.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, age: 0, life: rng.range(0.35, 0.8), color, r: rng.range(2.5, 6) });
    }
  }
  function banner(text) { state.banner = text; state.bannerTimer = 2.4; }

  function rollItem(kart) {
    // Catch-up weighting: racers further back draw stronger items, leaders draw defence.
    const back = (kart.place - 1) / 7;
    const weights = { turbo: 3 + back * 2, bell: 2 + back * 3, bubble: 3 - back, comet: 0.6 + back * 2.6, soap: 2.4 - back * 1.2 };
    let total = 0; for (const k of ITEM_KEYS) total += weights[k];
    let r = rng.next() * total;
    for (const k of ITEM_KEYS) { r -= weights[k]; if (r <= 0) return k; }
    return 'turbo';
  }

  function giveItem(kart, viaEcho) {
    if (kart.item || kart.finished) return false;
    kart.item = rollItem(kart);
    if (kart.isPlayer) {
      popup(kart.x, kart.y - 56, viaEcho ? 'ECHO PICKED IT UP!' : 'ITEM!', '#ffd166', viaEcho);
      state.events.push(viaEcho ? 'echo-pickup' : 'pickup');
      if (viaEcho) { state.echo.collects++; addEchoMeter(ECHO.meterPerPickup); }
    }
    return true;
  }

  function addEchoMeter(amount) {
    const player = state.karts[0];
    state.echo.meter = clamp(state.echo.meter + amount, 0, 100);
    if (state.echo.meter >= 100 && state.phase === PHASE_RACE && !player.finished) {
      state.echo.meter = 0;
      state.echo.pulsesFired++;
      firePulse(player, ECHO.pulseRadius, true);
      player.boost = Math.max(player.boost, ECHO.pulseBoost);
      popup(player.x, player.y - 84, 'ECHO PULSE!', '#7bdff2', true);
      state.events.push('echo-pulse');
    }
  }

  function firePulse(source, radius, isEcho) {
    state.pulses.push({ x: source.x, y: source.y, r: 20, max: radius, age: 0, color: isEcho ? '#7bdff2' : '#ffd166' });
    for (const kart of state.karts) {
      if (kart === source || kart.finished) continue;
      const d = Math.hypot(kart.x - source.x, kart.y - source.y);
      if (d < radius) hitKart(kart, 'wobble', source);
    }
  }

  function hitKart(kart, kind, source) {
    if (kart.comet > 0) return;
    if (kart.shield > 0) {
      kart.shield = 0;
      popup(kart.x, kart.y - 52, 'BUBBLE POP!', '#7bdff2');
      burst(kart.x, kart.y, '#7bdff2', 16, 150);
      if (kart.isPlayer) state.events.push('shield-pop');
      return;
    }
    if (kind === 'spin') { kart.spin = Math.max(kart.spin, 1.15); }
    else { kart.wobble = Math.max(kart.wobble, 1.5); }
    kart.vx *= 0.45; kart.vy *= 0.45;
    burst(kart.x, kart.y, '#ffffff', 10, 130);
    if (kart.isPlayer) { state.shake = 0.35; state.events.push('hit'); }
    if (source && source.isPlayer && !kart.isPlayer) popup(kart.x, kart.y - 52, 'WOBBLY!', '#ffd166');
  }

  function useItem(kart) {
    if (!kart.item || kart.spin > 0 || state.phase !== PHASE_RACE) return;
    const item = kart.item;
    kart.item = null;
    if (item === 'turbo') { kart.boost = Math.max(kart.boost, 2.2); burst(kart.x, kart.y, '#ff4d6d', 18, 200); }
    else if (item === 'comet') { kart.comet = 4; kart.boost = Math.max(kart.boost, 3.6); burst(kart.x, kart.y, '#c77dff', 26, 240); }
    else if (item === 'bubble') { kart.shield = 7; }
    else if (item === 'bell') { firePulse(kart, 270, false); popup(kart.x, kart.y - 56, 'DING!', '#ffd166'); }
    else if (item === 'soap') {
      const bx = kart.x - Math.cos(kart.angle) * 52, by = kart.y - Math.sin(kart.angle) * 52;
      state.slicks.push({ x: bx, y: by, age: 0, life: 14, owner: kart.index });
    }
    if (kart.isPlayer) state.events.push(`use-${item}`);
  }

  // AI steering: aim at a look-ahead point on the spline with a personal lane that
  // breathes, brake for curvature, dodge slicks and slower karts, use items with intent.
  function aiInput(kart, dt) {
    const look = 150 + Math.abs(kart.speed) * 0.42;
    kart.aiWobble += dt * 0.55;
    let lane = kart.aiLane + Math.sin(kart.aiWobble) * 26;
    for (const slick of state.slicks) {
      const d = Math.hypot(slick.x - kart.x, slick.y - kart.y);
      if (d < 130 && slick.owner !== kart.index) lane += (kart.lateral > 0 ? 55 : -55);
    }
    for (const other of state.karts) {
      if (other === kart) continue;
      const ahead = other.progress - kart.progress;
      if (ahead > 0 && ahead < 95 && Math.abs(other.lateral - kart.lateral) < 42) {
        lane += kart.lateral >= other.lateral ? 58 : -58;
      }
    }
    lane = clamp(lane, -track.half + 34, track.half - 34);
    const target = track.pointAt(kart.progress + look, lane);
    const desired = Math.atan2(target.y - kart.y, target.x - kart.x);
    const diff = angleDiff(desired, kart.angle);
    const curveAhead = track.pointAt(kart.progress + 230).curve;
    let top = KART.topSpeed * kart.def.skill;
    // Mild rubber-banding keeps the pack honest without teleporting anyone.
    const gap = state.karts[0].progress - kart.progress;
    top *= clamp(1 + gap / 9000, 0.94, 1.07);
    if (curveAhead > 0.55) top *= 0.72; else if (curveAhead > 0.34) top *= 0.85;
    const steer = clamp(diff * 2.4, -1, 1);
    const throttle = kart.speed < top ? 1 : 0;
    const brake = kart.speed > top + 55 && Math.abs(diff) > 0.5;
    kart.itemTimer -= dt;
    if (kart.item && kart.itemTimer <= 0) {
      const nearRival = state.karts.some((o) => o !== kart && Math.hypot(o.x - kart.x, o.y - kart.y) < 250);
      if (kart.item === 'bell' ? nearRival : rng.chance(0.012)) { useItem(kart); kart.itemTimer = rng.range(2, 5); }
    }
    return { steer, throttle, brake, drift: Math.abs(diff) > 0.62 && kart.speed > 300 };
  }

  function stepKart(kart, input, dt) {
    const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
    const forward = kart.vx * fx + kart.vy * fy;
    kart.speed = forward;
    kart.offroad = Math.abs(kart.lateral) > track.half - 6;
    const spinning = kart.spin > 0;
    kart.drifting = !!input.drift && Math.abs(input.steer) > 0.25 && forward > 240 && !spinning;

    if (spinning) {
      kart.angle += dt * 9;
      kart.vx *= Math.pow(0.12, dt); kart.vy *= Math.pow(0.12, dt);
    } else {
      const turnRate = kart.drifting ? KART.driftTurn : KART.turn;
      const speedFactor = clamp(Math.abs(forward) / 190, 0, 1) * (forward < 0 ? -1 : 1);
      kart.angle += input.steer * turnRate * speedFactor * dt * (kart.wobble > 0 ? 0.55 : 1);
      if (kart.wobble > 0) kart.angle += Math.sin(state.time * 17 + kart.index) * dt * 1.15;
    }
    const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
    let top = kart.offroad ? KART.offroadTop : KART.topSpeed;
    if (kart.boost > 0) top += 185;
    if (kart.comet > 0) top += 60;
    if (!kart.isPlayer) top *= kart.def.skill * clamp(1 + (state.karts[0].progress - kart.progress) / 9000, 0.94, 1.07);

    if (input.throttle > 0 && !spinning) {
      const power = KART.accel * (kart.boost > 0 ? 1.55 : 1);
      kart.vx += nfx * power * dt; kart.vy += nfy * power * dt;
    }
    if (input.brake && !spinning) {
      if (forward > 24) { kart.vx -= nfx * KART.brake * dt; kart.vy -= nfy * KART.brake * dt; }
      else { kart.vx -= nfx * KART.accel * 0.55 * dt; kart.vy -= nfy * KART.accel * 0.55 * dt; }
    }
    // Grip: kill lateral velocity (less while drifting = the slide), drag toward top speed.
    const latX = -nfy, latY = nfx;
    const lateralVel = kart.vx * latX + kart.vy * latY;
    const grip = kart.drifting ? KART.driftGrip : KART.grip;
    const kill = clamp(grip * dt, 0, 1);
    kart.vx -= latX * lateralVel * kill;
    kart.vy -= latY * lateralVel * kill;
    const fwd2 = kart.vx * nfx + kart.vy * nfy;
    if (fwd2 > top) {
      const excess = (fwd2 - top) * clamp(2.6 * dt, 0, 1);
      kart.vx -= nfx * excess; kart.vy -= nfy * excess;
    }
    const drag = kart.offroad ? 0.55 : 0.12;
    kart.vx *= Math.pow(1 - drag * 0.28, dt * 4);
    kart.vy *= Math.pow(1 - drag * 0.28, dt * 4);
    if (input.throttle === 0 && !input.brake) { kart.vx *= Math.pow(0.45, dt); kart.vy *= Math.pow(0.45, dt); }

    if (kart.drifting) {
      kart.driftCharge = clamp(kart.driftCharge + dt * 0.85, 0, 1);
      if (rng.chance(0.55)) {
        state.particles.push({ x: kart.x - nfx * 22, y: kart.y - nfy * 22, vx: -kart.vx * 0.12 + rng.range(-30, 30), vy: -kart.vy * 0.12 + rng.range(-30, 30), age: 0, life: 0.45, color: kart.driftCharge > 0.65 ? '#ffd166' : '#dfe7ef', r: rng.range(3, 7) });
      }
    } else {
      if (kart.driftCharge > 0.62 && forward > 200) {
        kart.boost = Math.max(kart.boost, 0.55 + kart.driftCharge * 0.75);
        if (kart.isPlayer) { popup(kart.x, kart.y - 56, 'DRIFT BOOST!', '#ffd166'); state.events.push('drift-boost'); }
      }
      kart.driftCharge = Math.max(0, kart.driftCharge - dt * 2.2);
    }

    kart.x += kart.vx * dt;
    kart.y += kart.vy * dt;
    kart.x = clamp(kart.x, 40, 2560);
    kart.y = clamp(kart.y, 40, 1710);

    const near = track.nearest(kart.x, kart.y, kart.sampleIndex);
    kart.sampleIndex = near.index;
    kart.lateral = near.lateral;
    // Unwrap progress across the start line so laps and places never jump backwards.
    let candidate = near.progress;
    const lapsDone = Math.floor(kart.progress / track.length);
    candidate += lapsDone * track.length;
    if (candidate - kart.progress > track.length / 2) candidate -= track.length;
    if (candidate - kart.progress < -track.length / 2) candidate += track.length;
    const prevProgress = kart.progress;
    kart.progress = clamp(candidate, prevProgress - 30, prevProgress + 30);

    // Lap crossing + timing.
    const prevLap = Math.floor(prevProgress / track.length);
    const nowLap = Math.floor(kart.progress / track.length);
    if (nowLap > prevLap && kart.progress > 0) {
      const lapTime = state.raceTime - kart.lapStart;
      if (kart.lapStart > 0 && lapTime > 8) {
        kart.lastLap = lapTime;
        kart.bestLap = Math.min(kart.bestLap, lapTime);
      }
      kart.lapStart = state.raceTime;
      kart.lap = nowLap + 1;
      if (kart.isPlayer && kart.lap === LAPS && !state.finalLapShown) {
        state.finalLapShown = true;
        banner('FINAL LAP!');
        state.events.push('final-lap');
      }
      if (kart.lap > LAPS && !kart.finished) finishKart(kart);
    }
    kart.lap = clamp(Math.floor(Math.max(0, kart.progress) / track.length) + 1, 1, LAPS);
    kart.wrongWay = kart.isPlayer && forward < -40;

    for (const key of ['boost', 'shield', 'comet', 'spin', 'wobble']) {
      kart[key] = Math.max(0, kart[key] - dt);
    }
    // Stuck rescue: a kart wedged offroad for a while is eased back to the racing line.
    if (Math.abs(forward) < 18 && state.phase === PHASE_RACE && !kart.finished) kart.stuck += dt; else kart.stuck = 0;
    if (kart.stuck > 2.6) resetKartToTrack(kart);
  }

  function finishKart(kart) {
    kart.finished = true;
    kart.finishTime = state.raceTime;
    if (kart.isPlayer) {
      state.phase = PHASE_FINISH;
      banner(kart.place === 1 ? 'YOU WIN!' : `FINISHED ${kart.place}${['st', 'nd', 'rd'][kart.place - 1] || 'th'}!`);
      burst(kart.x, kart.y, '#ffd166', 46, 300);
      burst(kart.x, kart.y, kart.color, 36, 240);
      state.events.push('finish');
    }
  }

  function resetKartToTrack(kart) {
    const at = track.pointAt(kart.progress, clamp(kart.lateral, -60, 60));
    kart.x = at.x; kart.y = at.y; kart.angle = at.angle;
    kart.vx = at.tx * 120; kart.vy = at.ty * 120;
    kart.spin = 0; kart.stuck = 0;
    if (kart.isPlayer) { popup(kart.x, kart.y - 56, 'BACK ON TRACK', '#ffffff'); state.events.push('reset'); }
  }

  function collideKarts() {
    for (let i = 0; i < state.karts.length; i++) {
      for (let j = i + 1; j < state.karts.length; j++) {
        const a = state.karts[i], b = state.karts[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = KART.radius * 2 - 4;
        if (d > 0 && d < min) {
          const push = (min - d) / 2, ux = dx / d, uy = dy / d;
          a.x -= ux * push; a.y -= uy * push;
          b.x += ux * push; b.y += uy * push;
          const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
          if (rel < 0) {
            const impulse = -rel * 0.62;
            a.vx -= ux * impulse; a.vy -= uy * impulse;
            b.vx += ux * impulse; b.vy += uy * impulse;
            if (a.comet > 0) hitKart(b, 'spin', a);
            if (b.comet > 0) hitKart(a, 'spin', b);
            if ((a.isPlayer || b.isPlayer) && state.time - (state._lastBump || 0) > 0.35) { state._lastBump = state.time; state.events.push('bump'); }
          }
        }
      }
    }
  }

  function updatePlaces() {
    const sorted = [...state.karts].sort((a, b) =>
      (b.finished - a.finished) || (a.finished && b.finished ? a.finishTime - b.finishTime : b.progress - a.progress));
    sorted.forEach((kart, i) => { kart.place = i + 1; });
    return sorted;
  }

  // The echo: replay the player's lateral line ECHO.trailBehind units back. It collects
  // item boxes the player skipped (only into an empty slot) and its ring crossings feed
  // the meter — driving a clean line literally arms your second chance.
  function updateEcho(dt) {
    const player = state.karts[0];
    state.playerHistory.push({ progress: player.progress, lateral: player.lateral });
    if (state.playerHistory.length > 2400) state.playerHistory.splice(0, 600);
    const echoProgress = player.progress - ECHO.trailBehind;
    state.echo.active = state.phase === PHASE_RACE && echoProgress > -track.length * 0.2;
    if (!state.echo.active) return;
    let lateral = player.lateral;
    for (let i = state.playerHistory.length - 1; i >= 0; i--) {
      if (state.playerHistory[i].progress <= echoProgress) { lateral = state.playerHistory[i].lateral; break; }
    }
    const at = track.pointAt(echoProgress, clamp(lateral, -track.half + 20, track.half - 20));
    state.echo.x = at.x; state.echo.y = at.y; state.echo.angle = at.angle;
    if (rng.chance(0.8)) {
      state.particles.push({ x: at.x + rng.range(-14, 14), y: at.y + rng.range(-14, 14), vx: 0, vy: -16, age: 0, life: 0.6, color: '#7bdff2', r: rng.range(2, 5) });
    }
    for (const box of state.boxes) {
      if (!box.active) continue;
      if (Math.hypot(box.x - at.x, box.y - at.y) < 98) { // echo sweep is wider than a kart
        box.active = false; box.respawn = 7;
        if (!player.item) giveItem(player, true);
        else { // slot full: the echo still banks the crate as a little meter, never wasted
          addEchoMeter(5);
          state.events.push('echo-pickup');
        }
        burst(at.x, at.y, '#7bdff2', 20, 190);
      }
    }
  }

  function checkPickupsAndHazards() {
    for (const kart of state.karts) {
      if (kart.finished) continue;
      for (const box of state.boxes) {
        if (box.active && !kart.item && Math.hypot(box.x - kart.x, box.y - kart.y) < 42) {
          box.active = false; box.respawn = 7;
          giveItem(kart, false);
          burst(box.x, box.y, '#ffd166', 12, 150);
        }
      }
      for (const slick of state.slicks) {
        if (slick.owner !== kart.index && slick.age > 0.7 && Math.hypot(slick.x - kart.x, slick.y - kart.y) < 34) {
          slick.life = 0;
          hitKart(kart, 'spin', state.karts[slick.owner]);
        }
      }
      // Echo-ring gates: only the player charges the meter, rivals just pass through.
      if (kart.isPlayer) {
        for (const ring of track.echoRings) {
          const lapBase = Math.floor(Math.max(0, kart.progress) / track.length) * track.length;
          for (const base of [lapBase - track.length, lapBase, lapBase + track.length]) {
            const gate = base + ring;
            if (kart.progress - 14 < gate && kart.progress + 14 >= gate && Math.abs(kart.lateral) < track.half) {
              if (!kart._ringAt || Math.abs(kart._ringAt - gate) > 10) {
                kart._ringAt = gate;
                addEchoMeter(ECHO.meterPerRing);
                popup(kart.x, kart.y - 70, 'ECHO RING +', '#7bdff2');
                state.events.push('ring');
              }
            }
          }
        }
      }
    }
  }

  // input: {steer -1..1, throttle 0/1, brake, drift, useItem, reset}
  function step(dt, input) {
    state.events = [];
    state.time += dt;
    if (state.bannerTimer > 0) state.bannerTimer -= dt;
    for (const p of state.popups) { p.age += dt; p.y -= dt * 42; }
    state.popups = state.popups.filter((p) => p.age < p.life);
    for (const p of state.particles) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; }
    state.particles = state.particles.filter((p) => p.age < p.life);
    for (const pulse of state.pulses) { pulse.age += dt; pulse.r = 20 + (pulse.max - 20) * clamp(pulse.age / 0.55, 0, 1); }
    state.pulses = state.pulses.filter((p) => p.age < 0.7);
    state.shake = Math.max(0, state.shake - dt);

    if (state.phase === PHASE_GRID) {
      const before = Math.ceil(state.countdown);
      state.countdown -= dt;
      const after = Math.ceil(state.countdown);
      if (after !== before && after >= 0) state.events.push(after === 0 ? 'go' : 'count');
      if (state.countdown <= 0) {
        state.phase = PHASE_RACE;
        banner('GO!');
        for (const kart of state.karts) kart.lapStart = 0;
      }
      return state.events;
    }

    state.raceTime += dt;
    const player = state.karts[0];
    if (input.useItem) useItem(player);
    if (input.reset && !player.finished) resetKartToTrack(player);
    stepKart(player, player.finished ? aiInput(player, dt) : input, dt);
    for (let i = 1; i < state.karts.length; i++) {
      const kart = state.karts[i];
      stepKart(kart, aiInput(kart, dt), dt);
    }
    collideKarts();
    for (const box of state.boxes) {
      box.spin += dt * 2.4;
      if (!box.active) { box.respawn -= dt; if (box.respawn <= 0) box.active = true; }
    }
    for (const slick of state.slicks) { slick.age += dt; slick.life -= dt; }
    state.slicks = state.slicks.filter((s) => s.life > 0);
    updateEcho(dt);
    checkPickupsAndHazards();
    updatePlaces();
    return state.events;
  }

  reset();
  return { state, track, reset, step, updatePlaces, useItem };
}
