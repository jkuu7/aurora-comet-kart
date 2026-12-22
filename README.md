# Aurora Comet Kart

[![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/jkuu7/aurora-comet-kart/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/jkuu7/aurora-comet-kart/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

An original pseudo-3D kart racer in the browser. Eight karts line up on a
grid under the aurora — you start 8th — and race 3 laps of a lantern-lit
sky circuit. Drift through bends to charge blue and orange mini-turbos,
grab item boxes for comeback weapons, and find the comet bridge: a glowing
side-deck on the long sweeper that turns the grass shoulder into a shortcut.

## The race

- **8-kart grid, 3 laps.** Countdown launch, lap counter, live position
  tower, minimap with every rival, best-lap timing and a podium results
  screen with the full classification.
- **Drift with intent.** Hold SHIFT while steering: sparks charge blue,
  then orange; release for the mini-turbo. Boost pads reward the brave line.
- **Items that create comebacks.** Item-box rows feed a position-weighted
  roulette — leaders draw Moon Peels and Bubble Shields, the back of the
  pack draws Aurora Stars, homing Comet Shells and Comet Boosts. A shell
  hit spins you exactly once; a shield eats one hit for you.
- **Two circuits, three classes.** Comet Circuit (twilight aurora pass) and
  Lantern Lagoon (dawn causeway), at Cruise, Grand Prix or Comet Class pace.
- **Rivals with temperaments.** Seven named racers with their own colours,
  home lanes, braking nerve, item habits and bridge bravery — plus a whisper
  of rubber-banding so the pack stays honest.
- **Synthesized sound.** Engine pitch follows speed; pickups, boosts, shells
  and spins all have voices, over a quiet aurora arpeggio. No audio files.
- **Deterministic.** One seeded stream drives rivals, roulette and dressing,
  so a seed replays the same race. Screenshot scenes (`?shot=grid|drift|item|finish`)
  stage real race states with an autopilot.

## Controls

- ↑ / W accelerate · ↓ / S brake · ← → / A D steer (mouse hold also steers)
- SHIFT / C drift — release to fire the mini-turbo
- SPACE use item · P pause · R restart · M mute · ENTER start

## Run it

No build step, no dependencies, no network. Serve `game/` with any static
server, or use the bundled one (Node 22+):

```sh
node serve.ts
# open http://localhost:8080
```

Hand-in (copies `game/` and `screenshots/` to `/output`, or
`MAKEFUN_OUTPUT_DIR`, and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Headless playtest — drives whole Grands Prix with the autopilot and asserts
the race rules (grid, laps, items, spins, finish order, determinism):

```sh
node playtest.mjs
```

## Files

- `game/index.html` — page shell; `game/styles.css` — framing
- `game/src/config.js` — road geometry, race rules, roster, circuit palettes
- `game/src/track.js` — circuit construction, item rows, bridge, minimap outline
- `game/src/race.js` — the simulation: karts, drift, items, laps, positions
- `game/src/items.js` — position-weighted item roulette
- `game/src/render.js` — pseudo-3D road, aurora sky, procedural karts
- `game/src/hud.js` — lap counter, position tower, item slot, title, podium
- `game/src/sound.js` — WebAudio engine, music and effects
- `game/src/input.js` — keyboard and mouse
- `game/src/shots.js` — autopilot and screenshot staging
- `game/src/main.js` — screen state machine and fixed-step loop
- `game/src/random.js` — seeded deterministic randomness

MIT licensed. Built for the make.fun bounty
[Make the best kart racer game](https://make.fun/bounty/best-kart-racer-game-20261222-1600).
