[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/testheroku000012-hub/echo-lap-gp-frey-20261222/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/testheroku000012-hub/echo-lap-gp-frey-20261222/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Entry for the make.fun bounty [Make the best kart racer game](https://make.fun/bounty/best-kart-racer-game-20261222-1600).

# ♪ Echo Lap GP ♪

![Echo Lap GP — the grid at Bellflower Ring](screenshots/1-grid.jpg)

**Your echo kart has your back.** An original kart racer that runs offline in a desktop
browser from static files — no build step, no network requests, no libraries.

## The twist

A translucent **echo kart** replays your exact racing line a short way behind you,
tethered by a glowing ribbon. It is not a ghost to beat and it cannot crash: it is a
teammate. Drive past an item crate you could not reach and your echo still collects it
into your empty item slot. Thread the glowing **echo rings** across the track to charge
the echo meter — when it fills, an **echo pulse** bursts out, wobbles every rival nearby
and surges you forward. A clean line literally arms your second chance.

## The race

- **Bellflower Ring** — one hand-shaped circuit with kerbs, a start gantry, grandstand,
  windmill, ponds, tents and pine woods, drawn entirely in canvas code.
- **8 karts on a grid**, 3 laps, live places, lap counter, standings tower and minimap.
- **7 rival drivers** (Mira, Boro, Junip, Talo, Wren, Oskar, Luma) with their own lanes,
  pace, item timing and mild rubber-banding — they dodge slicks and each other.
- **Item crates** in rows of three: Turbo Berry, Echo Bell, Bubble Shield, Comet Candy
  and Soap Slick, weighted so racers further back draw stronger comebacks.
- **Drift** through corners to charge a release boost; offroad grass slows you, a stuck
  kart is eased back to the line, wrong-way and final-lap banners keep you honest.
- Countdown lights, results table with best lap, echo pickups and pulses, persistent
  best race time, pause, mute, and a tiny WebAudio synth (no audio files).

## Controls

| Input | Action |
| --- | --- |
| `W` / `↑` | drive |
| `S` / `↓` | brake + reverse |
| `A` `D` / `←` `→` | steer |
| `SHIFT` | drift (release charged = boost) |
| `SPACE` / `E` / click | use item |
| mouse hold | steer toward pointer + drive |
| `R` | back on track |
| `P` / `Esc` | pause |
| `M` | mute |
| `Enter` | start / race again |

## Run it

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Or open `game/index.html` through any static file server. `?seed=N` fixes a race;
`?shot=grid|play|final|results&seed=N` stages the screenshot scenes, each played
forward by an autopilot through the real simulation.

## Layout

- `game/index.html` + `game/src/` — the game: `track.js` (spline circuit), `world.js`
  (physics, AI, items, echo), `render.js` (camera, HUD, screens), `input.js`,
  `audio.js`, `shots.js`, `config.js`, `random.js`, `main.js`.
- `main.ts` — entry program: copies `game/` + `screenshots/` to `/output` and writes
  `dossier.json` with the vendored `vendor/makefun-game.ts`.
- `screenshots/` — four real renders of the game's own code.

MIT licensed. Built for the make.fun kart racer bounty:
https://make.fun/bounty/best-kart-racer-game-20261222-1600
