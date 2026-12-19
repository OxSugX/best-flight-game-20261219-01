# Build plan — Sinar Post: Dawn Archipelago Mail Run

Bounty: best-flight-game-20261219-1200 ($100, no fee, 19 Dec 19:00 – 20 Dec 19:00 WIB).
Judge order: complete flight game in screenshots → fun/depth → feel/polish →
look/originality → source split into clearly named files.

## The game
You are the dawn mail pilot for a small island archipelago. Take off from
Sinar Bay, thread glowing route rings over reefs and jungle islands, land the
mail at Kala Bay strip, then thread the home ring and land back at Sinar Bay
before the fuel runs out. Throttle discipline, stall, wind gusts, hull damage,
landing grades, refuel/repair on the strip, score and par time.

## Rendering
Canvas 2D pseudo-3D: a projected terrain mesh (seeded islands, reefs, jungle,
volcano) with sun shading and dawn fog, scattered trees/houses/boats/lighthouse,
projected runways with markings and PAPI lights, glowing target rings, a
detailed drawn bush plane (banking, prop blur, nav lights) in chase view, and
a full cockpit view (C) with a lit instrument panel. HUD: compass tape, speed
and altitude tapes, round gauges (attitude, airspeed, altimeter, heading,
vertical speed), throttle/fuel/hull bars, mission banner, target arrow,
minimap. All art in code, all sound synthesized with WebAudio, no network.

## Modules (game/src/, one job each)
config.js world data · random.js seeded noise · terrain.js height + biome ·
camera.js projection · state.js game state · input.js keys/mouse ·
flight-model.js physics/stall/ground contact · missions.js legs + scoring ·
audio.js synth engine/wind/chimes · render-sky.js sky/sun/clouds ·
render-terrain.js mesh/objects/runways/rings · render-aircraft.js chase +
cockpit plane · hud.js instruments/screens · shots.js screenshot staging ·
main.js loop wiring.

## Screenshots (1280x720 JPEG, ?shot=<scene>&seed=11)
1. Cover: chase view over the bay, Home Ring ahead, Sinar Bay runway beyond,
   full HUD. 2. Low banked pass over the Kala coast town and lighthouse.
3. Cockpit landing approach, lit gauges, runway centred. 4. Title screen
   over a dawn bank above the bay, mission card and controls.

## Verification
node --check every module; main.ts twice to temp dirs, dossier byte-identical;
grep game/ for network references (none); headless Chromium playtest with
simulated keys (takeoff → flight → ring/landing), zero console errors;
screenshots read visually and iterated.
