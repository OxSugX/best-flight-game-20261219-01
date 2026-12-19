// state.js — the whole game state in one object, plus reset to the Sinar Bay
// threshold. Screens: title | flying | paused | crashed | complete.

import { AIRFIELDS, WORLD } from './config.js';
import { DEG } from './random.js';

export function makeState(seed = WORLD.seed) {
  const home = AIRFIELDS[0];
  const h = home.headingDeg * DEG;
  const state = {
    seed,
    screen: 'title',
    view: 'chase',            // chase | cockpit
    time: 0,                  // seconds since page load (animation clock)
    runTime: 0,               // seconds on the mail run
    dayT: 0.06,               // 0 dawn -> 1 mid-morning
    plane: {
      x: home.x - Math.sin(h) * (home.length / 2 - 60),
      y: home.y - Math.cos(h) * (home.length / 2 - 60),
      z: home.elevation + WORLD.gearHeight,
      heading: h, pitch: 0, roll: 0,
      speed: 0, throttle: 0, verticalSpeed: 0,
      fuel: WORLD.fuelCapacity, hull: 100,
      onGround: true, groundField: 'sinar', flaps: false, groundTimer: 99,
      stalled: false, buffet: 0,
    },
    missionIndex: 0,
    score: 0,
    ringsThreaded: 0,
    landings: [],             // {field, grade, sink}
    message: '',              // transient banner line
    messageUntil: 0,
    crashReason: '',
    servicing: '',            // 'refuel' while stopped on a strip
    windGust: 0,
    shot: null,               // screenshot scene name, if staged
    muted: false,
    help: false,
  };
  return state;
}

export function resetRun(state) {
  const fresh = makeState(state.seed);
  fresh.screen = 'flying';
  fresh.view = state.view;
  fresh.muted = state.muted;
  fresh.time = state.time;
  Object.assign(state, fresh);
  return state;
}

export function showMessage(state, text, seconds = 3.2) {
  state.message = text;
  state.messageUntil = state.time + seconds;
}
