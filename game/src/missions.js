// missions.js — the mail run itself: ordered legs (take off, thread rings,
// land and deliver), target tracking for the HUD arrow, scoring and grades.

import { MISSIONS, RINGS, WORLD } from './config.js';
import { fieldById } from './flight-model.js';
import { showMessage } from './state.js';
import { clamp } from './random.js';

export function currentMission(state) {
  return MISSIONS[state.missionIndex] || null;
}

export function ringById(id) {
  return RINGS.find((r) => r.id === id);
}

// World position the pilot should aim at for the current leg.
export function missionTarget(state) {
  const mission = currentMission(state);
  if (!mission) return null;
  if (mission.kind === 'ring') {
    const ring = ringById(mission.ring);
    return { x: ring.x, y: ring.y, z: ring.z, name: ring.name, radius: ring.radius };
  }
  const field = fieldById(mission.field);
  return { x: field.x, y: field.y, z: field.elevation + 60, name: field.name, radius: 0 };
}

export function distanceToTarget(state) {
  const target = missionTarget(state);
  if (!target) return 0;
  const p = state.plane;
  return Math.hypot(target.x - p.x, target.y - p.y, target.z - p.z);
}

function advanceLeg(state, bonus, banner) {
  const mission = currentMission(state);
  const gained = mission.points + bonus;
  state.score += gained;
  state.missionIndex += 1;
  const next = currentMission(state);
  showMessage(state, `${banner}  +${gained}${next ? ` — next: ${next.title}` : ''}`, 4.2);
  return { type: 'leg-complete', gained, finished: !next };
}

// Check the current leg against the aircraft each step. `flightEvents` are
// the takeoff/touchdown events from the flight model this step.
export function stepMissions(state, flightEvents) {
  const events = [];
  const mission = currentMission(state);
  if (!mission || state.screen !== 'flying') return events;
  const p = state.plane;

  for (const e of flightEvents) {
    if (e.type === 'touchdown') {
      state.landings.push({ field: e.field, grade: e.grade, sink: e.sink });
      if (e.grade === 'Greased it') state.score += 150;
      else if (e.grade === 'Smooth') state.score += 75;
    }
  }

  if (mission.kind === 'takeoff') {
    if (!p.onGround && p.z > fieldById(mission.field).elevation + 45) {
      events.push(advanceLeg(state, 0, 'Airborne with the mail'));
    }
  } else if (mission.kind === 'ring') {
    const ring = ringById(mission.ring);
    const d = Math.hypot(ring.x - p.x, ring.y - p.y, ring.z - p.z);
    if (d < ring.radius * 0.92 && !p.onGround) {
      state.ringsThreaded += 1;
      // Centre bonus: threading the middle pays more than clipping the edge.
      const centreBonus = Math.round(300 * clamp(1 - d / ring.radius, 0, 1));
      events.push(advanceLeg(state, centreBonus, `${ring.name} threaded`));
      events.push({ type: 'ring-chime', centre: centreBonus > 180 });
    }
  } else if (mission.kind === 'land') {
    const stoppedHere = p.onGround && p.groundField === mission.field && p.speed < 0.8;
    if (stoppedHere) {
      if (mission.final) {
        const timeBonus = Math.max(0, Math.round((WORLD.parSeconds - state.runTime) * 2));
        const fuelBonus = Math.round(p.fuel * 4);
        const hullBonus = Math.round(p.hull * 3);
        events.push(advanceLeg(state, timeBonus + fuelBonus + hullBonus, 'Mail delivered, home for breakfast'));
        state.screen = 'complete';
        state.finalBonuses = { timeBonus, fuelBonus, hullBonus };
      } else {
        events.push(advanceLeg(state, 0, `Mail delivered at ${fieldById(mission.field).name}`));
      }
    }
  }
  return events;
}

// Letter grade for the finished run.
export function runGrade(state) {
  const s = state.score;
  if (s >= 4600) return 'S — Postmaster of the Dawn';
  if (s >= 4000) return 'A — First-Class Pilot';
  if (s >= 3300) return 'B — Reliable Mail Runner';
  if (s >= 2500) return 'C — The Mail Got There';
  return 'D — Barely Delivered';
}

export function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
