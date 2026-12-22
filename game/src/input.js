// Keyboard + mouse input. Keys drive/steer/drift/item/reset/pause/mute; holding the mouse
// steers toward the pointer and a click confirms menus or fires the held item.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let mouseDown = false, mouseX = 0, mouseY = 0, clickQueued = false;

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (e.repeat) return;
    keys.add(k);
    if (k === 'enter' || k === ' ') actions |= ACTION_CONFIRM;
    if (k === 'p' || k === 'escape') actions |= ACTION_PAUSE;
    if (k === 'm') actions |= ACTION_MUTE;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointerdown', (e) => {
    mouseDown = true; mouseX = e.clientX; mouseY = e.clientY;
    clickQueued = true;
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('pointermove', (e) => { mouseX = e.clientX; mouseY = e.clientY; });
  window.addEventListener('pointerup', () => { mouseDown = false; });

  const down = (...names) => names.some((n) => keys.has(n));

  return {
    takeActions() { const a = actions; actions = 0; return a; },
    takeClick() { const c = clickQueued; clickQueued = false; return c; },
    // steer/throttle/brake/drift/useItem/reset for one simulation step.
    // Mouse steering: pointer left/right of screen centre steers, holding it also drives.
    read(playerAngle) {
      let steer = (down('a', 'arrowleft') ? -1 : 0) + (down('d', 'arrowright') ? 1 : 0);
      let throttle = down('w', 'arrowup') ? 1 : 0;
      if (mouseDown) {
        const dx = mouseX - window.innerWidth / 2;
        if (Math.abs(dx) > 36) steer = Math.max(-1, Math.min(1, dx / 260));
        throttle = 1;
      }
      return {
        steer,
        throttle,
        brake: down('s', 'arrowdown'),
        drift: down('shift'),
        useItem: down(' ', 'e'),
        reset: down('r'),
      };
    },
  };
}
