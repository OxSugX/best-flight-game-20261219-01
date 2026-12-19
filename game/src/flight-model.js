// flight-model.js — how the mail plane flies: throttle and drag, banked
// turns, stall, wind gusts, ground roll, takeoff, landing grades, damage.
// Arcade-honest: controls answer at every speed, but energy is real — climb
// bleeds speed, dives gain it, and slow flight stalls.

import { WORLD, AIRFIELDS } from './config.js';
import { heightAt, runwayAt } from './terrain.js';
import { clamp, lerp, angleDelta, DEG } from './random.js';

const GRAVITY = 9.81;

// Events the caller (missions/audio) reacts to, returned per step.
export function stepFlight(state, input, dt) {
  const p = state.plane;
  const events = [];
  if (dt <= 0) return events;
  dt = Math.min(dt, 0.05);

  // --- throttle & fuel -----------------------------------------------------
  const engineOn = p.fuel > 0;
  p.throttle = clamp(p.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  if (engineOn && p.throttle > 0.02) {
    p.fuel = Math.max(0, p.fuel - Math.pow(p.throttle, 1.4) * dt * 0.34);
    if (p.fuel === 0) events.push({ type: 'fuel-empty' });
  }
  const thrust = engineOn ? p.throttle : 0;

  // --- attitude ------------------------------------------------------------
  const authority = clamp(p.speed / 30, 0.25, 1); // controls bite with airflow
  const targetRoll = input.roll * 58 * DEG;
  p.roll += clamp(targetRoll - p.roll, -1.9 * dt * authority, 1.9 * dt * authority);
  if (input.roll === 0) p.roll = lerp(p.roll, 0, dt * 1.1); // gentle self-level

  const stallSpeed = WORLD.stallSpeed - (p.flaps ? 4.5 : 0);
  p.stalled = !p.onGround && p.speed < stallSpeed;
  p.buffet = p.stalled ? clamp((stallSpeed - p.speed) / 8, 0, 1) : 0;

  if (!p.onGround) {
    const pitchRate = input.pitch * 0.62 * authority;
    p.pitch += pitchRate * dt;
    if (input.pitch === 0) p.pitch = lerp(p.pitch, 0.015, dt * 0.55);
    if (p.stalled) p.pitch = lerp(p.pitch, -0.22, dt * 1.6); // nose drops
    p.pitch = clamp(p.pitch, -0.62, 0.52);
    // Banked turn: rate grows with tan(roll), eases at speed.
    const turnRate = (GRAVITY * Math.tan(clamp(p.roll, -1.05, 1.05))) / Math.max(p.speed, 16);
    p.heading += clamp(turnRate, -0.85, 0.85) * dt;
  } else {
    p.pitch = lerp(p.pitch, 0, dt * 4);
    p.roll = lerp(p.roll, 0, dt * 4);
    // Ground steering with rudder pedals (A/D), stronger as speed builds.
    p.heading += input.roll * dt * clamp(p.speed / 22, 0, 1) * 0.55;
  }

  // --- energy: thrust, drag, gravity along the flight path -----------------
  const flapDrag = p.flaps ? 0.55 : 0;
  const brakeDrag = input.brake && !p.onGround ? 1.6 : 0;
  let accel = thrust * 8.6 - 0.00165 * p.speed * p.speed - flapDrag - brakeDrag;
  if (!p.onGround) accel -= GRAVITY * Math.sin(p.pitch) * 0.92;
  if (p.onGround) {
    accel -= 0.55;                                   // rolling resistance
    if (input.brake) accel -= 4.2;
    if (p.speed < 0.4 && thrust < 0.12) accel = Math.min(accel, 0);
  }
  p.speed = clamp(p.speed + accel * dt, 0, WORLD.maxSpeed);

  // --- vertical motion -------------------------------------------------------
  const liftFactor = p.onGround ? 0 : clamp((p.speed - stallSpeed * 0.55) / (stallSpeed * 0.75), 0, 1);
  let vy = p.speed * Math.sin(p.pitch) * liftFactor;
  if (!p.onGround && p.speed < stallSpeed + 6) {
    vy -= (stallSpeed + 6 - p.speed) * 0.55;         // mushing sink near the stall
  }
  if (p.flaps && !p.onGround) vy += 0.7;
  p.verticalSpeed = p.onGround ? 0 : vy;

  // --- wind: steady dawn breeze plus slow gusts ----------------------------
  state.windGust = Math.sin(state.time * 0.23) * 0.6 + Math.sin(state.time * 0.071 + 2) * 0.4;
  const windSpeed = WORLD.windSpeed * (1 + state.windGust * 0.45);
  const windFrom = WORLD.windFromDeg * DEG;
  const windX = -Math.sin(windFrom) * windSpeed;
  const windY = -Math.cos(windFrom) * windSpeed;

  // --- integrate position ----------------------------------------------------
  const groundSpeed = p.speed * Math.cos(p.onGround ? 0 : p.pitch);
  p.x += (Math.sin(p.heading) * groundSpeed + (p.onGround ? 0 : windX)) * dt;
  p.y += (Math.cos(p.heading) * groundSpeed + (p.onGround ? 0 : windY)) * dt;
  if (!p.onGround) p.z += vy * dt;

  // --- ground contact ----------------------------------------------------------
  const terrainH = heightAt(p.x, p.y);
  const surfaceH = Math.max(terrainH, 0);
  const onRunway = runwayAt(p.x, p.y, 4);

  if (p.onGround) {
    p.z = surfaceH + WORLD.gearHeight;
    p.groundTimer = (p.groundTimer || 0) + dt;
    // Rotate: enough speed + pull, or the wing simply lifts her off. A short
    // grace after touchdown stops a held flare from bouncing her airborne.
    const rotateSpeed = stallSpeed + 7;
    const settled = p.groundTimer > 1.2 || p.speed > rotateSpeed + 12;
    if (settled && p.speed > rotateSpeed && (input.pitch > 0.25 || p.speed > rotateSpeed + 9)) {
      p.onGround = false;
      p.pitch = Math.max(p.pitch, 0.10);
      events.push({ type: 'takeoff', field: p.groundField });
      p.groundField = null;
    } else if (!onRunway && terrainH < 0.5 && p.speed > 6) {
      // Rolled off the strip into the sea.
      return crash(state, events, 'You rolled off the strip into the bay.');
    } else if (!onRunway && p.speed > 14) {
      // Rough ground at speed tears at the gear.
      p.hull -= dt * 14;
      p.speed -= dt * 9;
      events.push({ type: 'rough-ground' });
      if (p.hull <= 0) return crash(state, events, 'The gear collapsed on rough ground.');
    }
  } else if (p.z <= surfaceH + WORLD.gearHeight) {
    const sink = -vy;
    const bankDeg = Math.abs(p.roll) / DEG;
    if (terrainH < 0.5 && !onRunway) {
      if (p.speed < 24 && sink < 3.5) return crash(state, events, 'You ditched in the bay. The mail is wet, but you are safe.');
      return crash(state, events, 'You hit the water hard.');
    }
    if (sink > 8.5 || bankDeg > 42) {
      return crash(state, events, sink > 8.5 ? 'You slammed into the ground.' : 'A wingtip dug in and cartwheeled the plane.');
    }
    // Touchdown: grade it, take damage for roughness, start the roll.
    p.z = surfaceH + WORLD.gearHeight;
    p.onGround = true;
    p.groundTimer = 0;
    p.groundField = onRunway ? onRunway.field.id : null;
    p.pitch = 0; p.roll = 0;
    let grade, damage = 0;
    if (!onRunway) { grade = 'Rough field'; damage = 16 + sink * 4; }
    else if (sink < 1.2 && bankDeg < 6) grade = 'Greased it';
    else if (sink < 2.6) grade = 'Smooth';
    else if (sink < 4.5) { grade = 'Firm'; damage = 6; }
    else { grade = 'Heavy'; damage = 18; }
    if (p.speed > 46) { damage += 10; grade += ', fast'; }
    p.hull = Math.max(0, p.hull - damage);
    events.push({ type: 'touchdown', field: p.groundField, grade, sink, damage });
    if (p.hull <= 0) return crash(state, events, 'The airframe gave up on that landing.');
  }

  // --- servicing: stopped on a strip, refuel and patch up -------------------
  state.servicing = '';
  if (p.onGround && p.speed < 0.6 && onRunway && p.throttle < 0.08) {
    if (p.fuel < WORLD.fuelCapacity || p.hull < 100) {
      state.servicing = onRunway.field.name;
      p.fuel = Math.min(WORLD.fuelCapacity, p.fuel + dt * 7);
      p.hull = Math.min(100, p.hull + dt * 5);
    }
  }

  // Keep the world bounded with a soft turn-back warning zone.
  const distHome = Math.hypot(p.x, p.y);
  if (distHome > 15000 && !p.onGround) {
    events.push({ type: 'edge-of-chart' });
  }
  return events;
}

function crash(state, events, reason) {
  state.screen = 'crashed';
  state.crashReason = reason;
  state.plane.speed = 0;
  events.push({ type: 'crash', reason });
  return events;
}

// Alignment of the aircraft with a field's runway: 1 = perfectly lined up.
export function runwayAlignment(plane, field) {
  const h = field.headingDeg * DEG;
  const along = Math.abs(Math.cos(angleDelta(plane.heading, h)));
  return along;
}

export function fieldById(id) {
  return AIRFIELDS.find((f) => f.id === id) || AIRFIELDS[0];
}
