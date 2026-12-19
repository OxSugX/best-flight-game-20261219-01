// main.js — wiring: canvas, input, the fixed-step flight loop, event
// reactions (messages, sounds), rendering order, and URL parameters
// (?seed=, ?shot= for screenshots). Exposes window.__SINAR__ for playtests.

import { makeState, resetRun, showMessage } from './state.js';
import { makeInput } from './input.js';
import { stepFlight } from './flight-model.js';
import { stepMissions } from './missions.js';
import { makeAudio } from './audio.js';
import { makeCamera, updateCamera } from './camera.js';
import { renderSky } from './render-sky.js';
import { renderTerrain } from './render-terrain.js';
import { renderAircraftChase, renderCockpitFrame } from './render-aircraft.js';
import { renderHud } from './hud.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 11;
const state = makeState(seed);
const shotName = params.get('shot');
const shotMode = shotName ? applyShot(state, shotName) : false;

const audio = makeAudio();
const cam = makeCamera();

function announce(text) { if (statusEl) statusEl.textContent = text; }

const input = makeInput(canvas, {
  onAnyKey() { if (!shotMode) audio.ensureStarted(); },
  onEnter() {
    if (state.screen === 'title' || state.screen === 'crashed' || state.screen === 'complete') {
      resetRun(state);
      showMessage(state, 'Sinar Bay tower: wind calm, mail aboard. Clear for takeoff!', 4);
      announce('Mail run started. Take off from Sinar Bay.');
      audio.click();
    } else if (state.screen === 'paused') {
      state.screen = 'flying';
    }
  },
  onPause() {
    if (state.screen === 'flying') state.screen = 'paused';
    else if (state.screen === 'paused') state.screen = 'flying';
  },
  onCamera() {
    state.view = state.view === 'chase' ? 'cockpit' : 'chase';
    audio.click();
  },
  onFlaps() {
    if (state.screen === 'flying') {
      state.plane.flaps = !state.plane.flaps;
      showMessage(state, state.plane.flaps ? 'Flaps down' : 'Flaps up', 1.4);
      audio.click();
    }
  },
  onMute() {
    state.muted = !state.muted;
    audio.setMuted(state.muted);
    showMessage(state, state.muted ? 'Sound off' : 'Sound on', 1.4);
  },
  onHelp() { state.help = !state.help; },
  onRestart() {
    if (state.screen === 'flying' || state.screen === 'paused' || state.screen === 'crashed' || state.screen === 'complete') {
      resetRun(state);
      showMessage(state, 'Back on the Sinar Bay threshold. Mail aboard.', 3);
    }
  },
});

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
}
window.addEventListener('resize', resize);
resize();

// React to flight + mission events with banners and sound.
function handleEvents(events) {
  for (const e of events) {
    if (e.type === 'takeoff') {
      showMessage(state, 'Airborne! Climb out over the bay.', 2.6);
    } else if (e.type === 'touchdown') {
      audio.touchdownThud(e.damage > 8);
      showMessage(state, `Touchdown — ${e.grade}${e.damage > 0 ? ` (hull -${Math.round(e.damage)})` : ''}`, 3);
    } else if (e.type === 'ring-chime') {
      audio.ringChime(e.centre);
    } else if (e.type === 'leg-complete') {
      audio.legComplete();
      announce(state.screen === 'complete' ? 'Mail delivered. Run complete.' : 'Leg complete.');
    } else if (e.type === 'fuel-empty') {
      showMessage(state, 'Tank dry! Glide to the nearest strip.', 4);
    } else if (e.type === 'rough-ground') {
      if (!state._roughAt || state.time - state._roughAt > 2.5) {
        state._roughAt = state.time;
        showMessage(state, 'Rough ground — the gear is taking a beating!', 2.2);
      }
    } else if (e.type === 'edge-of-chart') {
      if (!state._edgeAt || state.time - state._edgeAt > 6) {
        state._edgeAt = state.time;
        showMessage(state, 'Edge of the chart — turn back toward the islands.', 3.4);
      }
    } else if (e.type === 'crash') {
      audio.crashNoise();
      announce(`Crashed. ${e.reason}`);
    }
  }
}

let last = performance.now();
let accumulator = 0;
const STEP = 1 / 120;   // fixed physics step, render-rate independent

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  dt = Math.min(dt, 0.1);

  if (!shotMode) {
    state.time += dt;
    if (state.screen === 'flying') {
      state.runTime += dt;
      state.dayT = Math.min(1, state.dayT + dt / 1500); // dawn -> mid-morning over the run
      input.poll(window.innerWidth, window.innerHeight);
      accumulator += dt;
      let guard = 0;
      while (accumulator >= STEP && guard++ < 24) {
        const flightEvents = stepFlight(state, input, STEP);
        const missionEvents = stepMissions(state, flightEvents);
        handleEvents([...flightEvents, ...missionEvents]);
        accumulator -= STEP;
        if (state.screen !== 'flying') { accumulator = 0; break; }
      }
    } else if (state.screen === 'title') {
      // Gentle autopilot bank behind the title card.
      const p = state.plane;
      p.heading -= dt * 0.045;
      p.roll = -0.30 + Math.sin(state.time * 0.4) * 0.05;
      p.x += Math.sin(p.heading) * p.speed * dt;
      p.y += Math.cos(p.heading) * p.speed * dt;
      p.z = 330 + Math.sin(state.time * 0.3) * 14;
    }
    audio.update(state.plane, state.screen === 'flying');
  }

  const shake = state.plane.buffet * 0.35;
  updateCamera(cam, state.plane, state.view, canvas.width, canvas.height, shotMode ? 0 : shake);
  renderSky(ctx, cam, state);
  renderTerrain(ctx, cam, state);
  if (state.view === 'cockpit' && state.screen !== 'title') renderCockpitFrame(ctx, cam, state);
  else renderAircraftChase(ctx, cam, state);
  renderHud(ctx, cam, state);
}
requestAnimationFrame(frame);

// Playtest / debug handle: lets headless checks read state and drive the run.
window.__SINAR__ = {
  state,
  start() { resetRun(state); },
  setControls({ pitch = 0, roll = 0, throttleDelta = 0, brake = false } = {}) {
    input.pitch = pitch; input.roll = roll;
    input.throttleDelta = throttleDelta; input.brake = brake;
  },
  step(seconds) {
    const steps = Math.round(seconds / STEP);
    for (let i = 0; i < steps && state.screen === 'flying'; i++) {
      const flightEvents = stepFlight(state, input, STEP);
      const missionEvents = stepMissions(state, flightEvents);
      handleEvents([...flightEvents, ...missionEvents]);
      state.runTime += STEP;
      state.time += STEP;
    }
    return state;
  },
};
