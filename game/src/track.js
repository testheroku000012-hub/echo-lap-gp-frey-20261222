// The circuit: a closed Catmull-Rom loop ("Bellflower Ring") sampled into 480 points with
// arc-length progress, tangents, normals, kerbs, echo-ring gates, item rows and scenery anchors.
// Progress along the spline is the single source of truth for laps, places and the echo kart.
import { TRACK_WIDTH } from './config.js';
import { clamp } from './random.js';

const CONTROL = [
  [520, 1320], [430, 980], [560, 640], [900, 470], [1240, 560], [1420, 330],
  [1780, 300], [2080, 480], [2240, 800], [2050, 1080], [2140, 1360], [1780, 1480],
  [1450, 1330], [1180, 1470], [850, 1440],
];
export const SAMPLES = 480;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function createTrack() {
  const pts = [];
  const per = SAMPLES / CONTROL.length;
  for (let i = 0; i < CONTROL.length; i++) {
    const p0 = CONTROL[(i - 1 + CONTROL.length) % CONTROL.length];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % CONTROL.length];
    const p3 = CONTROL[(i + 2) % CONTROL.length];
    for (let j = 0; j < per; j++) {
      const [x, y] = catmull(p0, p1, p2, p3, j / per);
      pts.push({ x, y, dist: 0, tx: 1, ty: 0, nx: 0, ny: 1, curve: 0 });
    }
  }
  let length = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    a.dist = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[(i - 2 + pts.length) % pts.length];
    const next = pts[(i + 2) % pts.length];
    const dx = next.x - prev.x, dy = next.y - prev.y;
    const m = Math.hypot(dx, dy) || 1;
    pts[i].tx = dx / m; pts[i].ty = dy / m;
    pts[i].nx = -pts[i].ty; pts[i].ny = pts[i].tx;
    const a1 = Math.atan2(pts[i].ty, pts[i].tx);
    const far = pts[(i + 14) % pts.length];
    let d = Math.atan2(far.ty, far.tx) - a1;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    pts[i].curve = Math.abs(d);
  }
  const half = TRACK_WIDTH / 2;

  function pointAt(progress, lateral = 0) {
    const wrapped = ((progress % length) + length) % length;
    // binary search the sample whose dist <= wrapped
    let lo = 0, hi = pts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (pts[mid].dist <= wrapped) lo = mid; else hi = mid - 1;
    }
    const a = pts[lo], b = pts[(lo + 1) % pts.length];
    const seg = ((b.dist - a.dist) + length) % length || 1;
    const t = clamp((wrapped - a.dist) / seg, 0, 1);
    const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
    const tx = a.tx + (b.tx - a.tx) * t, ty = a.ty + (b.ty - a.ty) * t;
    const m = Math.hypot(tx, ty) || 1;
    return {
      x: x + (-ty / m) * lateral, y: y + (tx / m) * lateral,
      cx: x, cy: y, tx: tx / m, ty: ty / m, nx: -ty / m, ny: tx / m,
      angle: Math.atan2(ty, tx), curve: a.curve, index: lo,
    };
  }

  // Nearest sample near a hint index (karts move continuously, so a local window is exact
  // and cheap); falls back to a coarse full scan when the hint is far away (respawn/reset).
  function nearest(x, y, hint = -1) {
    let best = -1, bestD = Infinity;
    const scan = (i) => {
      const p = pts[((i % pts.length) + pts.length) % pts.length];
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bestD) { bestD = d; best = ((i % pts.length) + pts.length) % pts.length; }
    };
    if (hint >= 0) { for (let i = hint - 26; i <= hint + 26; i++) scan(i); }
    if (hint < 0 || bestD > 320 * 320) {
      best = -1; bestD = Infinity;
      for (let i = 0; i < pts.length; i += 2) scan(i);
      const c = best;
      for (let i = c - 3; i <= c + 3; i++) scan(i);
    }
    const p = pts[best];
    const lateral = (x - p.x) * p.nx + (y - p.y) * p.ny;
    const along = (x - p.x) * p.tx + (y - p.y) * p.ty;
    return { index: best, progress: p.dist + along, lateral, dist: Math.sqrt(bestD), point: p };
  }

  // Item rows and echo rings sit at fixed fractions of the lap so every lap replays the
  // same decisions: which lane, which ring, what your echo can still collect behind you.
  const itemRows = [0.09, 0.24, 0.39, 0.55, 0.70, 0.86].map((f) => f * length);
  const echoRings = [0.16, 0.32, 0.47, 0.63, 0.78, 0.94].map((f) => f * length);
  const scenery = buildScenery(pts, half);

  return { pts, length, half, pointAt, nearest, itemRows, echoRings, scenery, name: 'Bellflower Ring' };
}

// Deterministic scenery anchors kept clear of the asphalt: pine clusters, ponds, tents,
// grandstand, windmill hill and flag poles the renderer draws around the circuit.
function buildScenery(pts, half) {
  let seed = 1234567;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const clear = (x, y, pad) => pts.every((p, i) => i % 3 !== 0 || (p.x - x) ** 2 + (p.y - y) ** 2 > (half + pad) ** 2);
  const trees = [], flowers = [], tents = [];
  for (let i = 0; i < 900 && trees.length < 150; i++) {
    const x = 60 + rnd() * 2480, y = 60 + rnd() * 1630;
    if (clear(x, y, 55)) trees.push({ x, y, r: 22 + rnd() * 30, hue: rnd() });
  }
  for (let i = 0; i < 500 && flowers.length < 220; i++) {
    const x = 40 + rnd() * 2520, y = 40 + rnd() * 1670;
    if (clear(x, y, 18)) flowers.push({ x, y, c: Math.floor(rnd() * 5), r: 3 + rnd() * 4 });
  }
  for (const [x, y] of [[1080, 900], [1680, 900], [760, 1080], [1960, 1240], [1300, 1120]]) {
    if (clear(x, y, 70)) tents.push({ x, y, c: tents.length });
  }
  return {
    trees, flowers, tents,
    ponds: [{ x: 1580, y: 760, rx: 190, ry: 105 }, { x: 700, y: 300, rx: 150, ry: 80 }],
    grandstand: { x: 300, y: 1470 },
    windmill: { x: 1150, y: 210 },
  };
}
