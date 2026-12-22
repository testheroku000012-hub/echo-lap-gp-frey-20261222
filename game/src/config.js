// ECHO LAP GP — tuning constants. One place for every number the race feel depends on:
// kart physics, drift, items, the echo partner, laps and the fixed simulation step.
export const STEP = 1 / 60;
export const LAPS = 3;
export const RACERS = 8;
export const TRACK_WIDTH = 230;
export const WORLD = { width: 2600, height: 1750 };
export const KART = {
  accel: 330, brake: 520, reverse: 150, topSpeed: 455, offroadTop: 205,
  grip: 7.5, driftGrip: 2.1, turn: 2.55, driftTurn: 3.35, radius: 24,
};
export const ECHO = {
  trailBehind: 260,          // track units behind the player where the echo kart replays your line
  sweepRadius: 98,           // the echo collects crates in a wider sweep than a kart can touch
  meterPerRing: 22,          // echo-ring gates fill the meter
  meterPerPickup: 18,
  pulseRadius: 300,          // full meter auto-pulses: rivals inside wobble, you surge
  pulseBoost: 1.1,
};
export const ITEMS = {
  turbo:  { name: 'Turbo Berry',   icon: '🍓', color: '#ff4d6d', blurb: '2.2s berry boost' },
  bell:   { name: 'Echo Bell',     icon: '🔔', color: '#ffd166', blurb: 'ring rivals wobbly' },
  bubble: { name: 'Bubble Shield', icon: '🫧', color: '#7bdff2', blurb: 'blocks one hit' },
  comet:  { name: 'Comet Candy',   icon: '☄️', color: '#c77dff', blurb: 'fast + untouchable' },
  soap:   { name: 'Soap Slick',    icon: '🧼', color: '#b8f1cc', blurb: 'drop a spin trap' },
};
export const ITEM_KEYS = Object.keys(ITEMS);
export const RACER_DEFS = [
  { name: 'YOU',   driver: 'Pip',  color: '#ffcf3f', accent: '#e4572e', skill: 1.0,  lane: 0 },
  { name: 'MIRA',  driver: 'Mira', color: '#ef476f', accent: '#ffd166', skill: 0.985, lane: -55 },
  { name: 'BORO',  driver: 'Boro', color: '#118ab2', accent: '#ffffff', skill: 0.972, lane: 50 },
  { name: 'JUNIP', driver: 'Junip',color: '#06d6a0', accent: '#073b4c', skill: 0.965, lane: -30 },
  { name: 'TALO',  driver: 'Talo', color: '#9b5de5', accent: '#f1fa8c', skill: 0.958, lane: 62 },
  { name: 'WREN',  driver: 'Wren', color: '#f15bb5', accent: '#fee440', skill: 0.95,  lane: -68 },
  { name: 'OSKAR', driver: 'Oskar',color: '#00bbf9', accent: '#00296b', skill: 0.943, lane: 28 },
  { name: 'LUMA',  driver: 'Luma', color: '#fb8500', accent: '#023047', skill: 0.936, lane: -12 },
];
export const BEST_KEY = 'echo-lap-gp-best';
