// Tiny WebAudio synth: countdown beeps, pickup chime, echo arpeggio, item whooshes,
// bump thud and a finish fanfare. No audio files, created lazily on first user gesture.
export function createAudio() {
  let ctx = null, muted = false;
  function ensure() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur = 0.14, type = 'sine', gain = 0.16, when = 0, slideTo = null) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  const NOTES = { count: () => tone(440, 0.16, 'square', 0.1),
    go: () => { tone(880, 0.34, 'square', 0.13); tone(1320, 0.34, 'sine', 0.1, 0.02); },
    pickup: () => { tone(988, 0.1, 'sine', 0.14); tone(1319, 0.14, 'sine', 0.14, 0.07); },
    'echo-pickup': () => [659, 880, 1175, 1568].forEach((f, i) => tone(f, 0.16, 'triangle', 0.15, i * 0.07)),
    'echo-pulse': () => { tone(523, 0.5, 'sine', 0.16, 0, 1568); tone(1047, 0.4, 'triangle', 0.1, 0.08); },
    ring: () => tone(1175, 0.2, 'triangle', 0.12, 0, 1760),
    'drift-boost': () => tone(392, 0.3, 'sawtooth', 0.07, 0, 1047),
    bump: () => tone(110, 0.12, 'square', 0.1, 0, 70),
    hit: () => tone(300, 0.3, 'sawtooth', 0.1, 0, 120),
    'shield-pop': () => tone(1568, 0.18, 'sine', 0.14, 0, 784),
    'final-lap': () => [784, 988, 1175].forEach((f, i) => tone(f, 0.18, 'square', 0.1, i * 0.11)),
    finish: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.34, 'triangle', 0.16, i * 0.13)),
    reset: () => tone(660, 0.16, 'sine', 0.1, 0, 440),
  };
  return {
    unlock: ensure,
    toggleMute() { muted = !muted; return muted; },
    play(event) {
      if (NOTES[event]) NOTES[event]();
      else if (event.startsWith('use-')) tone(740, 0.2, 'triangle', 0.12, 0, 1180);
    },
  };
}
