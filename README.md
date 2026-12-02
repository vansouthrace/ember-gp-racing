[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/vansouthrace/ember-gp-racing/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/vansouthrace/ember-gp-racing/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Ember GP — Cinder Ring

An entry for the [Best Racing Game](https://make.fun/bounty/best-racing-game-20261202-2000) bounty on make.fun: a complete top-down circuit racer, built from scratch with plain canvas and no libraries.

## The game

Four cars, three laps around the Cinder Ring — a circuit with a long main straight, a fast kink, a hairpin and S-curves. You start last on the grid (P4) in the orange Ember #7 and fight forward against three AI rivals (Vex #12, Mira #23, Juno #31), each with its own top speed, acceleration and handling, plus rubber-banding that keeps the field close for the whole race.

- **Driving:** Arrow keys / WASD to steer and accelerate, Space (or holding the mouse) for a nitro boost. Brake early into the hairpin, ride the red-and-white kerbs, and save boost for the main straight.
- **Feel:** drift-friendly arcade physics with tyre marks, skid audio and a synthesized engine note that follows your speed; off-track running is slow and the walls let you slide along them instead of pinning you.
- **Race:** 3-2-1-GO countdown, lap counter, live position, speed readout in km/h, race timer, boost meter, minimap, and a results screen with everyone's times.
- **Also:** `?autodrive=1` runs an attract-mode demo race with the AI driving your car.

## How it works

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored make.fun library.

```sh
node serve.ts            # play at http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots in `screenshots/` are real renders of the game's own code, staged with `?shot=start|play|end` (see `shots.json`): the title grid, a mid-race chase on lap 2, and the results screen.

## Verified by playing it

- Full AI race in attract mode (`?autodrive=1`): laps 1 → 2 → 3, positions changing P3 → P2 → P1, speeds 166–220 km/h, race finished in ~48 s, no console errors.
- Wall test (holding accelerate with no steering into the first corner): the car slides along the wall at ~120 km/h instead of getting pinned — off-track is slow, never a trap.
- Lap counting only starts after crossing the line from the grid and passing all three checkpoints, so no phantom laps.

## Layout

- `game/index.html` — canvas page, no network requests
- `game/src/config.js` — track shape, cars, physics, palette
- `game/src/track.js` — Catmull-Rom centreline, progress, checkpoints
- `game/src/cars.js` — arcade physics, waypoint AI, lap bookkeeping
- `game/src/input.js` — keyboard + mouse
- `game/src/audio.js` — synthesized engine, skid and beeps (WebAudio, no files)
- `game/src/render.js` — track, cars, HUD, minimap, screens
- `game/src/shots.js` — deterministic screenshot staging
- `game/src/main.js` — game loop and states

## License

MIT — see [LICENSE](LICENSE).
