// shots.js — deterministic screenshot staging. ?shot=cover|lowpass|cockpit|
// title&seed=11 places the aircraft, mission and dawn light for each of the
// four hand-in screenshots. Physics is frozen; the scene is the real game.

import { DEG } from './random.js';

function stage(state, cfg) {
  const p = state.plane;
  Object.assign(p, {
    x: cfg.x, y: cfg.y, z: cfg.z,
    heading: cfg.headingDeg * DEG,
    pitch: (cfg.pitchDeg || 0) * DEG,
    roll: (cfg.rollDeg || 0) * DEG,
    speed: cfg.speed, throttle: cfg.throttle,
    fuel: cfg.fuel ?? 72, hull: cfg.hull ?? 96,
    onGround: false, groundField: null, flaps: !!cfg.flaps,
    verticalSpeed: cfg.verticalSpeed || 0, stalled: false, buffet: 0,
  });
  state.screen = cfg.screen || 'flying';
  state.view = cfg.view || 'chase';
  state.missionIndex = cfg.missionIndex;
  state.score = cfg.score;
  state.ringsThreaded = cfg.ringsThreaded;
  state.runTime = cfg.runTime;
  state.dayT = cfg.dayT;
  state.time = cfg.time;
  state.message = '';
  state.shot = cfg.name;
}

export function applyShot(state, name) {
  switch (name) {
    case 'cover':
      // Home over the bay: Home Ring dead ahead, Sinar Bay strip beyond it,
      // volcano to port, sun climbing to starboard.
      stage(state, {
        name, x: 0, y: -2450, z: 216, headingDeg: 0, pitchDeg: 1.5, rollDeg: -7,
        speed: 47, throttle: 0.74, missionIndex: 5, score: 3150, ringsThreaded: 3,
        runTime: 262, dayT: 0.10, time: 41.3,
      });
      break;
    case 'lowpass':
      // Banked low pass along the Kala coast: town, palms and the strip ahead.
      stage(state, {
        name, x: 5720, y: 1180, z: 122, headingDeg: 352, pitchDeg: 0, rollDeg: 21,
        speed: 56, throttle: 0.82, missionIndex: 3, score: 2050, ringsThreaded: 2,
        runTime: 168, dayT: 0.22, time: 63.7,
      });
      break;
    case 'cockpit':
      // Final approach to Kala Bay from the cockpit, flaps down, gauges lit.
      stage(state, {
        name, x: 5050 - Math.sin(35 * DEG) * 880, y: 3550 - Math.cos(35 * DEG) * 880,
        z: 96, headingDeg: 35, pitchDeg: -3.5, rollDeg: 2,
        speed: 31, throttle: 0.34, flaps: true, verticalSpeed: -2.6,
        missionIndex: 3, score: 2050, ringsThreaded: 2,
        runTime: 196, dayT: 0.30, time: 88.2, view: 'cockpit', fuel: 58,
      });
      break;
    case 'title':
      // Title over a gentle dawn bank above Sinar Bay.
      stage(state, {
        name, x: 1050, y: -2150, z: 300, headingDeg: 22, pitchDeg: 2, rollDeg: -17,
        speed: 48, throttle: 0.7, missionIndex: 0, score: 0, ringsThreaded: 0,
        runTime: 0, dayT: 0.05, time: 12.6, screen: 'title', fuel: 100, hull: 100,
      });
      break;
    default:
      return false;
  }
  return true;
}
