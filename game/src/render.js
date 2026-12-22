// Canvas renderer: follow camera with look-ahead, layered circuit (grass, kerbs, asphalt,
// start gantry, echo rings, scenery), detailed top-down karts with drivers, the translucent
// echo partner with its ribbon, particles/popups, and a full race HUD (place, lap, item,
// echo meter, standings tower, minimap) plus title / countdown / pause / results screens.
import { ITEMS, LAPS, TRACK_WIDTH } from './config.js';
import { PHASE_FINISH, PHASE_GRID } from './world.js';
import { clamp, formatTime, ordinal } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';

const FLOWER_COLORS = ['#ff8fab', '#ffd166', '#ffffff', '#c77dff', '#ff6b6b'];
const TENT_COLORS = ['#ef476f', '#118ab2', '#ffd166', '#06d6a0', '#9b5de5'];

export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d');
  let viewW = 1280, viewH = 720;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = window.innerWidth; viewH = window.innerHeight;
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function text(str, x, y, size, color = '#fff', align = 'center', weight = 800) {
    ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(3, size / 7);
    ctx.strokeStyle = 'rgba(10,25,40,0.55)';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }
  function panel(x, y, w, h, fill = 'rgba(8,28,44,0.72)') {
    roundRect(x, y, w, h, 14);
    ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.stroke();
  }

  function drawTrackPath(width, style) {
    ctx.beginPath();
    track.pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath();
    ctx.lineWidth = width;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = style;
    ctx.stroke();
  }

  function drawWorld(state, cam) {
    // Grass with mowing stripes.
    ctx.fillStyle = '#57a64b';
    ctx.fillRect(cam.x - viewW, cam.y - viewH, viewW * 2.4, viewH * 2.4);
    ctx.save();
    ctx.beginPath(); ctx.rect(cam.x - viewW, cam.y - viewH, viewW * 2.4, viewH * 2.4); ctx.clip();
    for (let i = -8; i < 22; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.045)' : 'rgba(0,60,0,0.05)';
      ctx.fillRect(i * 180, cam.y - viewH, 180, viewH * 2.4);
    }
    ctx.restore();
    const sc = track.scenery;
    for (const pond of sc.ponds) {
      ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0.3, 0, Math.PI * 2);
      ctx.fillStyle = '#3d9bd6'; ctx.fill();
      ctx.lineWidth = 7; ctx.strokeStyle = '#e8d8a8'; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(pond.x - pond.rx * 0.3, pond.y - pond.ry * 0.3, pond.rx * 0.42, pond.ry * 0.3, 0.3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fill();
    }
    for (const f of sc.flowers) {
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = FLOWER_COLORS[f.c]; ctx.fill();
    }
    // Kerbs (alternating red/white dashes under the asphalt edge), then asphalt, then dashes.
    drawTrackPath(TRACK_WIDTH + 26, '#e63946');
    ctx.save();
    ctx.setLineDash([46, 46]);
    drawTrackPath(TRACK_WIDTH + 26, '#f8f9fa');
    ctx.restore();
    drawTrackPath(TRACK_WIDTH, '#3c4450');
    drawTrackPath(TRACK_WIDTH - 14, '#454f5c');
    ctx.save();
    ctx.setLineDash([34, 40]);
    drawTrackPath(6, 'rgba(255,255,255,0.75)');
    ctx.restore();
    // Start/finish checker strip.
    const start = track.pointAt(0, 0);
    ctx.save();
    ctx.translate(start.x, start.y); ctx.rotate(start.angle);
    const cell = TRACK_WIDTH / 8;
    for (let r = 0; r < 2; r++) for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#14181f' : '#ffffff';
      ctx.fillRect(-cell / 2 + r * cell * 0.62, -TRACK_WIDTH / 2 + c * cell, cell * 0.62, cell);
    }
    ctx.restore();
    drawGantry(start);
    // Echo rings: glowing gates across the track.
    for (const ring of track.echoRings) {
      const at = track.pointAt(ring, 0);
      const pulse = 0.65 + Math.sin(state.time * 3.2 + ring) * 0.25;
      ctx.save();
      ctx.translate(at.x, at.y); ctx.rotate(at.angle);
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, track.half - 4, 0, 0, Math.PI * 2);
      ctx.lineWidth = 9;
      ctx.strokeStyle = `rgba(123,223,242,${pulse})`;
      ctx.shadowColor = '#7bdff2'; ctx.shadowBlur = 18;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.save();
      if (Math.cos(at.angle) < 0) ctx.rotate(Math.PI);
      ctx.fillStyle = '#0b3550';
      roundRect(-34, -track.half - 34, 68, 24, 8); ctx.fill();
      text('ECHO', 0, -track.half - 21, 15, '#aef1ff');
      ctx.restore();
      ctx.restore();
    }
    // Slicks.
    for (const slick of state.slicks) {
      ctx.beginPath(); ctx.ellipse(slick.x, slick.y, 30, 20, slick.age, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(184,241,204,0.75)'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.stroke();
      text('🧼', slick.x, slick.y, 20);
    }
    // Item boxes: spinning glowing crates with a ? — the pickup row every kart hunts.
    for (const box of state.boxes) {
      if (!box.active) continue;
      const bob = Math.sin(state.time * 4 + box.spin) * 5;
      ctx.save();
      ctx.translate(box.x, box.y + bob); ctx.rotate(Math.sin(box.spin) * 0.35);
      ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 22;
      roundRect(-21, -21, 42, 42, 9);
      const grad = ctx.createLinearGradient(-21, -21, 21, 21);
      grad.addColorStop(0, '#ffe29a'); grad.addColorStop(0.55, '#ffb703'); grad.addColorStop(1, '#fb8500');
      ctx.fillStyle = grad; ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 3.5; ctx.strokeStyle = '#7c4a03'; ctx.stroke();
      text('?', 0, 2, 30, '#5c3600');
      ctx.restore();
    }
    drawScenery(state);
  }

  function drawGantry(start) {
    ctx.save();
    ctx.translate(start.x, start.y); ctx.rotate(start.angle);
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#22303f';
      ctx.fillRect(-9, side * (track.half + 16) - 9, 18, 18);
      ctx.fillStyle = '#e63946';
      ctx.fillRect(-9, side * (track.half + 16) - 9, 18, 6);
    }
    ctx.fillStyle = '#12283d';
    roundRect(-16, -track.half - 26, 32, (track.half + 26) * 2, 10); ctx.fill();
    ctx.save();
    ctx.rotate(Math.PI / 2);
    text('🏁 ECHO LAP GP 🏁', 0, 0, 26, '#ffd166');
    ctx.restore();
    ctx.restore();
  }

  function drawScenery(state) {
    const sc = track.scenery;
    for (const tent of sc.tents) {
      ctx.save(); ctx.translate(tent.x, tent.y);
      ctx.beginPath(); ctx.moveTo(-52, 30); ctx.lineTo(0, -46); ctx.lineTo(52, 30); ctx.closePath();
      ctx.fillStyle = TENT_COLORS[tent.c % TENT_COLORS.length]; ctx.fill();
      ctx.beginPath(); ctx.moveTo(-52, 30); ctx.lineTo(0, -46); ctx.lineTo(0, 30); ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(-16, 30); ctx.lineTo(0, -2); ctx.lineTo(16, 30); ctx.closePath();
      ctx.fillStyle = '#263238'; ctx.fill();
      ctx.restore();
    }
    // Grandstand with a crowd of dots.
    const g = sc.grandstand;
    ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(0.5);
    roundRect(-150, -56, 300, 112, 12); ctx.fillStyle = '#5b7a99'; ctx.fill();
    for (let r = 0; r < 4; r++) for (let c = 0; c < 26; c++) {
      ctx.beginPath();
      ctx.arc(-132 + c * 10.4 + (r % 2) * 4, -38 + r * 24, 4.4, 0, Math.PI * 2);
      ctx.fillStyle = FLOWER_COLORS[(r * 7 + c * 3) % FLOWER_COLORS.length]; ctx.fill();
    }
    roundRect(-160, -78, 320, 26, 10); ctx.fillStyle = '#e63946'; ctx.fill();
    text('BELLFLOWER RING', 0, -64, 19, '#ffffff');
    ctx.restore();
    // Windmill.
    const w = sc.windmill;
    ctx.save(); ctx.translate(w.x, w.y);
    ctx.beginPath(); ctx.arc(0, 0, 58, 0, Math.PI * 2); ctx.fillStyle = '#6fbf5a'; ctx.fill();
    ctx.fillStyle = '#f4f1de';
    ctx.beginPath(); ctx.moveTo(-22, 44); ctx.lineTo(-13, -38); ctx.lineTo(13, -38); ctx.lineTo(22, 44); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e4572e';
    ctx.beginPath(); ctx.moveTo(-17, -36); ctx.lineTo(0, -62); ctx.lineTo(17, -36); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(0, -30); ctx.rotate(state.time * 0.7);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillRect(-5, -66, 10, 62);
      ctx.fillStyle = '#ffd166'; ctx.fillRect(-5, -66, 10, 16);
    }
    ctx.restore();
    ctx.restore();
    for (const tree of sc.trees) {
      ctx.beginPath(); ctx.ellipse(tree.x + 8, tree.y + 10, tree.r, tree.r * 0.72, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(20,60,25,0.30)'; ctx.fill();
      ctx.beginPath(); ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      ctx.fillStyle = tree.hue > 0.82 ? '#e98bb0' : (tree.hue > 0.45 ? '#2e7d32' : '#388e3c');
      ctx.fill();
      ctx.beginPath(); ctx.arc(tree.x - tree.r * 0.3, tree.y - tree.r * 0.32, tree.r * 0.55, 0, Math.PI * 2);
      ctx.fillStyle = tree.hue > 0.82 ? '#f6b8d0' : '#43a047'; ctx.fill();
      ctx.beginPath(); ctx.arc(tree.x, tree.y, tree.r * 0.16, 0, Math.PI * 2);
      ctx.fillStyle = '#6d4c2f'; ctx.fill();
    }
  }

  function drawKart(kart, state, ghost = false) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    if (!ghost) {
      ctx.beginPath(); ctx.ellipse(5, 9, 34, 21, kart.angle, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(10,20,15,0.32)'; ctx.fill();
    }
    ctx.rotate(kart.angle);
    if (ghost) ctx.globalAlpha = 0.62;
    // Boost flames.
    if (!ghost && kart.boost > 0) {
      const flick = 26 + Math.sin(state.time * 42 + kart.index * 3) * 9;
      ctx.beginPath();
      ctx.moveTo(-30, -9); ctx.lineTo(-30 - flick, 0); ctx.lineTo(-30, 9); ctx.closePath();
      ctx.fillStyle = kart.comet > 0 ? '#c77dff' : '#ff9f1c'; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-30, -5); ctx.lineTo(-30 - flick * 0.62, 0); ctx.lineTo(-30, 5); ctx.closePath();
      ctx.fillStyle = '#ffe66d'; ctx.fill();
    }
    // Wheels.
    ctx.fillStyle = '#161a20';
    for (const [wx, wy] of [[19, -21], [19, 21], [-20, -22], [-20, 22]]) {
      roundRect(wx - 10, wy - 6, 20, 12, 5); ctx.fill();
      ctx.fillStyle = '#cfd8dc'; ctx.beginPath(); ctx.arc(wx, wy, 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#161a20';
    }
    // Body: nose, side pods, seat, spoiler.
    ctx.beginPath();
    ctx.moveTo(38, 0); ctx.quadraticCurveTo(34, -15, 14, -17);
    ctx.lineTo(-24, -17); ctx.quadraticCurveTo(-34, -16, -34, -6);
    ctx.lineTo(-34, 6); ctx.quadraticCurveTo(-34, 16, -24, 17);
    ctx.lineTo(14, 17); ctx.quadraticCurveTo(34, 15, 38, 0); ctx.closePath();
    ctx.fillStyle = ghost ? '#9be7ff' : kart.color; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = ghost ? '#e6fbff' : 'rgba(10,25,40,0.65)'; ctx.stroke();
    ctx.fillStyle = ghost ? 'rgba(255,255,255,0.75)' : kart.accent;
    roundRect(12, -6, 24, 12, 6); ctx.fill();                    // nose stripe
    roundRect(-38, -21, 11, 42, 4); ctx.fill();                  // spoiler
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(-4, 0, 11.5, 0, Math.PI * 2); ctx.fill();  // number roundel
    text(ghost ? '♪' : String(kart.index + 1), -4, 1, 15, '#12283d');
    // Driver: suit, helmet with visor, little scarf that streams with speed.
    ctx.beginPath(); ctx.arc(-13, 0, 10, 0, Math.PI * 2);
    ctx.fillStyle = ghost ? '#d8f7ff' : kart.accent; ctx.fill();
    const scarf = clamp(Math.abs(kart.speed || 0) / 16, 0, 26);
    ctx.beginPath();
    ctx.moveTo(-18, -3); ctx.quadraticCurveTo(-26 - scarf, -8 + Math.sin(state.time * 11 + kart.index) * 4, -30 - scarf, 1);
    ctx.quadraticCurveTo(-24 - scarf * 0.6, 5, -17, 4); ctx.closePath();
    ctx.fillStyle = ghost ? '#ffffff' : '#ffffff'; ctx.fill();
    ctx.beginPath(); ctx.arc(-11, 0, 8.6, 0, Math.PI * 2);
    ctx.fillStyle = ghost ? '#eafcff' : kart.color; ctx.fill();
    ctx.lineWidth = 2.4; ctx.strokeStyle = 'rgba(10,25,40,0.6)'; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-6.5, 0, 4.6, 6.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#16324a'; ctx.fill();
    ctx.restore();

    if (!ghost && kart.shield > 0) {
      ctx.beginPath(); ctx.arc(kart.x, kart.y, 46 + Math.sin(state.time * 6) * 3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(123,223,242,0.20)'; ctx.fill();
      ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(174,241,255,0.9)'; ctx.stroke();
    }
    if (!ghost && kart.comet > 0) {
      ctx.beginPath(); ctx.arc(kart.x, kart.y, 48, 0, Math.PI * 2);
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(199,125,255,0.85)'; ctx.stroke();
    }
    // Name tag (player + echo get a badge so the pair reads instantly).
    if (ghost) {
      panel(kart.x - 44, kart.y - 66, 88, 26, 'rgba(11,53,80,0.82)');
      text('♪ ECHO', kart.x, kart.y - 52, 16, '#aef1ff');
    } else if (kart.isPlayer) {
      panel(kart.x - 38, kart.y - 66, 76, 26, 'rgba(90,55,0,0.82)');
      text('▼ YOU', kart.x, kart.y - 52, 16, '#ffd166');
    } else {
      text(kart.name, kart.x, kart.y - 42, 14, 'rgba(255,255,255,0.92)');
    }
    if (!ghost && kart.item) {
      ctx.beginPath(); ctx.arc(kart.x + 30, kart.y - 34, 15, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(8,28,44,0.85)'; ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = ITEMS[kart.item].color; ctx.stroke();
      text(ITEMS[kart.item].icon, kart.x + 30, kart.y - 33, 17);
    }
  }

  function drawEchoRibbon(state) {
    const player = state.karts[0], echo = state.echo;
    if (!echo.active) return;
    ctx.save();
    ctx.setLineDash([3, 13]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(echo.x, echo.y);
    const midX = (echo.x + player.x) / 2, midY = (echo.y + player.y) / 2 - 26;
    ctx.quadraticCurveTo(midX, midY, player.x, player.y);
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(123,223,242,0.75)';
    ctx.shadowColor = '#7bdff2'; ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.restore();
  }

  function drawMinimap(state, x, y, w, h) {
    panel(x, y, w, h, 'rgba(8,28,44,0.88)');
    const sx = (px) => x + 14 + (px / 2600) * (w - 28);
    const sy = (py) => y + 14 + (py / 1750) * (h - 28);
    ctx.beginPath();
    track.pts.forEach((p, i) => { if (i === 0) ctx.moveTo(sx(p.x), sy(p.y)); else ctx.lineTo(sx(p.x), sy(p.y)); });
    ctx.closePath();
    ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.stroke();
    ctx.lineWidth = 5; ctx.strokeStyle = '#3c4450'; ctx.stroke();
    if (state.echo.active) {
      ctx.beginPath(); ctx.arc(sx(state.echo.x), sy(state.echo.y), 5, 0, Math.PI * 2);
      ctx.fillStyle = '#7bdff2'; ctx.fill();
    }
    for (const kart of state.karts) {
      ctx.beginPath(); ctx.arc(sx(kart.x), sy(kart.y), kart.isPlayer ? 7 : 5, 0, Math.PI * 2);
      ctx.fillStyle = kart.color; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)'; ctx.stroke();
    }
  }

  function drawHud(state, sorted, best) {
    const player = state.karts[0];
    // Place + lap, top-left.
    panel(18, 16, 218, 104);
    text(ordinal(player.place), 76, 52, 52, player.place === 1 ? '#ffd166' : '#ffffff');
    text(`of 8`, 140, 66, 19, '#bcd6e8', 'left');
    text(`LAP ${player.lap}/${LAPS}`, 76, 98, 24, '#7bdff2');
    text(formatTime(state.raceTime), 168, 98, 20, '#ffffff', 'left');
    // Standings tower, left under place.
    panel(18, 132, 178, 8 * 27 + 16, 'rgba(8,28,44,0.55)');
    sorted.forEach((kart, i) => {
      const yy = 152 + i * 27;
      if (kart.isPlayer) { roundRect(26, yy - 12, 162, 24, 7); ctx.fillStyle = 'rgba(255,209,102,0.28)'; ctx.fill(); }
      ctx.beginPath(); ctx.arc(46, yy, 8, 0, Math.PI * 2); ctx.fillStyle = kart.color; ctx.fill();
      text(`${i + 1}. ${kart.name}`, 62, yy, 16, kart.isPlayer ? '#ffd166' : '#e8f2fa', 'left');
      if (kart.finished) text('🏁', 178, yy, 15);
    });
    // Item slot + echo meter, bottom-right.
    const ix = viewW - 252, iy = viewH - 150;
    panel(ix, iy, 234, 132);
    text('ITEM  [SPACE]', ix + 117, iy + 22, 15, '#bcd6e8');
    roundRect(ix + 18, iy + 36, 62, 62, 12);
    ctx.fillStyle = player.item ? 'rgba(255,209,102,0.25)' : 'rgba(255,255,255,0.08)'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = player.item ? ITEMS[player.item].color : 'rgba(255,255,255,0.3)'; ctx.stroke();
    if (player.item) {
      text(ITEMS[player.item].icon, ix + 49, iy + 68, 38);
      text(ITEMS[player.item].name, ix + 92, iy + 56, 19, '#ffffff', 'left');
      text(ITEMS[player.item].blurb, ix + 92, iy + 80, 14, '#bcd6e8', 'left', 600);
    } else {
      text('—', ix + 49, iy + 68, 34, 'rgba(255,255,255,0.5)');
      text('grab a ? crate', ix + 92, iy + 56, 17, '#bcd6e8', 'left');
      text('or let ECHO fetch it', ix + 92, iy + 80, 14, '#7bdff2', 'left', 600);
    }
    text('♪ ECHO', ix + 18, iy + 116, 15, '#7bdff2', 'left');
    roundRect(ix + 92, iy + 107, 124, 16, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
    if (state.echo.meter > 0) {
      roundRect(ix + 92, iy + 107, Math.max(16, 124 * state.echo.meter / 100), 16, 8);
      ctx.fillStyle = '#7bdff2'; ctx.fill();
    }
    // Speed + drift, bottom-left.
    panel(18, viewH - 104, 196, 86);
    text(`${Math.round(Math.abs(player.speed) * 0.62)}`, 78, viewH - 66, 42, '#ffffff');
    text('km/h', 132, viewH - 52, 16, '#bcd6e8', 'left');
    roundRect(34, viewH - 36, 164, 11, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
    if (player.driftCharge > 0.02) {
      roundRect(34, viewH - 36, Math.max(11, 164 * player.driftCharge), 11, 6);
      ctx.fillStyle = player.driftCharge > 0.62 ? '#ffd166' : '#7bdff2'; ctx.fill();
    }
    text('DRIFT', 116, viewH - 92, 13, '#bcd6e8');
    drawMinimap(state, viewW - 252, 16, 234, 168);
    if (best > 0) text(`best ${formatTime(best)}`, viewW - 135, 200, 15, 'rgba(255,255,255,0.85)');
    if (player.wrongWay) text('⚠ WRONG WAY!', viewW / 2, 92, 34, '#ff6b6b');
    if (player.offroad && state.phase !== PHASE_GRID) text('offroad — slow!', viewW / 2, viewH - 42, 18, 'rgba(255,255,255,0.85)');
    text('W/↑ drive · A D steer · SHIFT drift · SPACE item · R reset · P pause · M mute', viewW / 2, viewH - 16, 14, 'rgba(255,255,255,0.75)', 'center', 600);
  }

  function drawTitle(state) {
    ctx.fillStyle = 'rgba(6,24,40,0.42)';
    ctx.fillRect(0, 0, viewW, viewH);
    panel(viewW / 2 - 430, 54, 860, 300, 'rgba(8,28,44,0.88)');
    text('♪ ECHO LAP GP ♪', viewW / 2, 118, 68, '#ffd166');
    text('Your echo kart replays your line behind you — and still collects what you missed.', viewW / 2, 168, 21, '#e8f2fa', 'center', 600);
    text('3 laps · 8 karts · item crates · echo rings charge a pulse that wobbles rivals', viewW / 2, 202, 19, '#7bdff2', 'center', 600);
    const lines = [
      ['W / ↑', 'drive'], ['S / ↓', 'brake + reverse'], ['A D / ← →', 'steer'],
      ['SHIFT', 'drift (release = boost)'], ['SPACE / click', 'use item'], ['R', 'back on track'],
    ];
    lines.forEach(([key, what], i) => {
      const col = i % 3, row = Math.floor(i / 3);
      const x = viewW / 2 - 390 + col * 272, y = 248 + row * 44;
      roundRect(x, y - 17, 118, 34, 8); ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
      text(key, x + 59, y, 15, '#ffd166');
      text(what, x + 128, y, 15, '#e8f2fa', 'left', 600);
    });
    const blink = Math.sin(state.time * 4) > -0.25;
    if (blink) text('▶  PRESS ENTER OR CLICK TO RACE  ◀', viewW / 2, 402, 30, '#ffffff');
    text('Bellflower Ring · finish first — your echo has your back', viewW / 2, viewH - 34, 17, 'rgba(255,255,255,0.9)', 'center', 600);
  }

  function drawResults(state, sorted, best) {
    ctx.fillStyle = 'rgba(6,24,40,0.45)';
    ctx.fillRect(0, 0, viewW, viewH);
    const player = state.karts[0];
    panel(viewW / 2 - 340, 60, 680, 560, 'rgba(8,28,44,0.92)');
    text(player.place === 1 ? '🏆 YOU WIN!' : `🏁 FINISHED ${ordinal(player.place)}`, viewW / 2, 116, 52, player.place === 1 ? '#ffd166' : '#ffffff');
    text(`time ${formatTime(player.finishTime)} · best lap ${formatTime(player.bestLap)} · echo pickups ${state.echo.collects} · echo pulses ${state.echo.pulsesFired}`,
      viewW / 2, 160, 18, '#7bdff2', 'center', 600);
    sorted.forEach((kart, i) => {
      const y = 206 + i * 42;
      if (kart.isPlayer) { roundRect(viewW / 2 - 300, y - 18, 600, 38, 10); ctx.fillStyle = 'rgba(255,209,102,0.25)'; ctx.fill(); }
      ctx.beginPath(); ctx.arc(viewW / 2 - 262, y, 12, 0, Math.PI * 2); ctx.fillStyle = kart.color; ctx.fill();
      text(`${i + 1}`, viewW / 2 - 262, y, 15, '#12283d');
      text(kart.name, viewW / 2 - 238, y, 22, kart.isPlayer ? '#ffd166' : '#e8f2fa', 'left');
      text(kart.finished ? formatTime(kart.finishTime) : `lap ${kart.lap}`, viewW / 2 + 280, y, 20, '#bcd6e8', 'right');
    });
    if (best > 0) text(`your best race ${formatTime(best)}`, viewW / 2, 552, 17, '#bcd6e8', 'center', 600);
    text('ENTER / click — race again', viewW / 2, 588, 24, '#ffffff');
  }

  function draw(state, screen, sorted, best) {
    const player = state.karts[0];
    const zoom = clamp(Math.min(viewW / 1420, viewH / 820), 0.55, 1.05);
    const lookX = player.x + Math.cos(player.angle) * 130;
    const lookY = player.y + Math.sin(player.angle) * 130;
    const shakeX = state.shake > 0 ? Math.sin(state.time * 70) * state.shake * 16 : 0;
    const shakeY = state.shake > 0 ? Math.cos(state.time * 63) * state.shake * 13 : 0;
    ctx.save();
    ctx.translate(viewW / 2 + shakeX, viewH / 2 + shakeY);
    ctx.scale(zoom, zoom);
    ctx.translate(-lookX, -lookY);
    drawWorld(state, { x: lookX, y: lookY });
    drawEchoRibbon(state);
    if (state.echo.active) {
      drawKart({ x: state.echo.x, y: state.echo.y, angle: state.echo.angle, color: '#9be7ff', accent: '#ffffff', index: 0, speed: player.speed, boost: 0, shield: 0, comet: 0, item: null, isPlayer: false, name: 'ECHO' }, state, true);
    }
    const byY = [...state.karts].sort((a, b) => a.y - b.y);
    for (const kart of byY) drawKart(kart, state);
    for (const pulse of state.pulses) {
      ctx.beginPath(); ctx.arc(pulse.x, pulse.y, pulse.r, 0, Math.PI * 2);
      ctx.lineWidth = 10 * (1 - pulse.age / 0.7) + 2;
      ctx.strokeStyle = pulse.color; ctx.globalAlpha = clamp(1 - pulse.age / 0.7, 0, 1);
      ctx.stroke(); ctx.globalAlpha = 1;
      text('♪', pulse.x, pulse.y - pulse.r, 34, pulse.color);
    }
    for (const p of state.particles) {
      ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.color; ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const popup of state.popups) {
      ctx.globalAlpha = clamp(1 - popup.age / popup.life, 0, 1);
      text(popup.text, popup.x, popup.y, popup.big ? 36 : 23, popup.color);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    if (screen === SCREEN_TITLE) { drawTitle(state); return; }
    drawHud(state, sorted, best);
    if (state.phase === PHASE_GRID) {
      const n = Math.min(3, Math.ceil(state.countdown));
      panel(viewW / 2 - 210, 86, 420, 150, 'rgba(8,28,44,0.78)');
      text(n > 0 ? String(n) : 'GO!', viewW / 2, 142, 76, n === 1 ? '#ff6b6b' : '#ffd166');
      text('on the grid — 3 laps, finish first!', viewW / 2, 202, 19, '#e8f2fa', 'center', 600);
      // Start lights.
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.arc(viewW / 2 - 44 + i * 44, 262, 15, 0, Math.PI * 2);
        ctx.fillStyle = n <= 3 - i ? '#ff4757' : 'rgba(255,255,255,0.25)'; ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
      }
    }
    if (state.bannerTimer > 0 && state.phase !== PHASE_GRID) {
      const scale = 1 + Math.max(0, state.bannerTimer - 2.1) * 0.9;
      text(state.banner, viewW / 2, 118, Math.round(54 * scale), '#ffd166');
    }
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(6,24,40,0.55)'; ctx.fillRect(0, 0, viewW, viewH);
      panel(viewW / 2 - 260, viewH / 2 - 110, 520, 220, 'rgba(8,28,44,0.92)');
      text('⏸ PAUSED', viewW / 2, viewH / 2 - 52, 46, '#ffffff');
      text('P / ENTER — resume · R — back on track', viewW / 2, viewH / 2 + 8, 19, '#bcd6e8', 'center', 600);
      text('your echo waits with you ♪', viewW / 2, viewH / 2 + 48, 17, '#7bdff2', 'center', 600);
    }
    if (state.phase === PHASE_FINISH) drawResults(state, sorted, best);
  }

  return { draw, resize };
}
