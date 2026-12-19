# Sinar Post — Dawn Archipelago Mail Run

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/OxSugX/best-flight-game-20261219-01/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/OxSugX/best-flight-game-20261219-01/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

You are the dawn mail pilot for a small island archipelago. The letters are
loaded, the strip lights are still glowing, and the sun is just clearing the
reef. Take off from **Sinar Bay**, thread the glowing route rings over bays
and jungle islands, land the mail at **Kala Bay** to refuel and patch up,
then thread the Return and Home Rings and land back at Sinar Bay before the
fuel gauge runs dry.

It is a real little flight model, not a rail ride: throttle and energy
matter, climbs bleed speed, slow flight stalls with buffet and a dropping
nose, banked turns tighten with roll, the dawn breeze gusts off the sea, and
every landing is graded — grease it, or bend the gear on rough ground. Score
comes from rings (thread the centre for more), smooth touchdowns, beating
the par time, and bringing fuel and hull home intact.

All art is drawn in code on a canvas — a projected, sun-shaded archipelago
with reef shallows, towns waking up, boats, a lighthouse, and a cream-and-red
bush plane with a lit instrument panel — and all sound is synthesized with
WebAudio (engine, slipstream, ring chimes). No libraries, no network
requests, no external assets.

## How to play

Serve the game locally and open it in a desktop browser:

```sh
node serve.ts        # then open http://localhost:8080
```

- **Enter** start the run · **W/S** (or Shift/Ctrl) throttle · **↑/↓** climb
  and descend · **A/D** or **←/→** bank to turn · mouse: hold and steer
- **F** flaps for slow flight and landing · **Space** brake / airbrake
- **C** cockpit ⇄ chase view · **P** pause · **M** mute · **H** help ·
  **R** restart the run
- Rotate at 55 kt. Below ~44 kt the wing stalls — nose down, power on.
  Land slow, flat and gentle; roll to a stop on a strip to unload the mail,
  refuel and repair. Watch the compass tape's gold bug, the target arrow and
  the minimap to find each ring and strip.

## Handing it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` there with the vendored make.fun library
(`vendor/makefun-game.ts`). The game itself is the static files under `game/`
(`index.html` plus the ES modules in `game/src/`, one job per file: config,
random, terrain, camera, state, input, flight-model, missions, audio,
render-sky, render-terrain, render-aircraft, hud, shots, main).
Screenshot scenes are staged with `?shot=cover|lowpass|cockpit|title&seed=11`
(see `shots.json`).
