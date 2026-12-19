// hud.js — everything the pilot reads: compass tape, speed/altitude tapes,
// the lit instrument panel (attitude, airspeed, altimeter, heading, vertical
// speed), throttle/fuel/hull bars, mission banner, target arrow, minimap,
// warnings, and the title / pause / crash / complete / help screens.

import { WORLD, ISLANDS, AIRFIELDS, RINGS } from './config.js';
import { currentMission, missionTarget, distanceToTarget, runGrade, formatClock } from './missions.js';
import { roundRect } from './render-terrain.js';
import { clamp, lerp, angleDelta, DEG } from './random.js';

const KT = 1.94384, FT = 3.28084;
const PANEL = 'rgba(24,32,42,0.88)';
const PANEL_EDGE = 'rgba(246,234,210,0.28)';
const TEXT = '#f6ead2';
const DIM = 'rgba(246,234,210,0.66)';
const GOLD = '#ffb84d';
const RED = '#ff6a55';
const GREEN = '#7fe0a8';

export function headingDeg(plane) {
  return ((plane.heading / DEG) % 360 + 360) % 360;
}

export function renderHud(ctx, cam, state) {
  const w = cam.width, h = cam.height;
  if (state.screen === 'title') { renderTitle(ctx, cam, state); return; }

  renderCompassTape(ctx, cam, state);
  renderSpeedTape(ctx, cam, state);
  renderAltitudeTape(ctx, cam, state);
  renderMissionBanner(ctx, cam, state);
  renderTargetArrow(ctx, cam, state);
  renderMinimap(ctx, cam, state);
  if (state.view === 'cockpit') renderCockpitPanel(ctx, cam, state);
  else renderChasePanel(ctx, cam, state);
  renderWarnings(ctx, cam, state);
  renderMessage(ctx, cam, state);

  // Score + clock, top-left under the tape.
  ctx.textAlign = 'left';
  ctx.font = '700 21px system-ui, sans-serif';
  ctx.fillStyle = TEXT;
  shadowText(ctx, `SCORE ${state.score.toLocaleString('en-US')}`, 22, 86);
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  shadowText(ctx, `TIME ${formatClock(state.runTime)}  ·  PAR ${formatClock(WORLD.parSeconds)}`, 22, 110);
  ctx.fillStyle = DIM;
  shadowText(ctx, state.view === 'cockpit' ? 'C chase view · P pause · H help' : 'C cockpit · P pause · H help', 22, h - 18);

  if (state.screen === 'paused') renderPaused(ctx, cam, state);
  if (state.screen === 'crashed') renderCrashed(ctx, cam, state);
  if (state.screen === 'complete') renderComplete(ctx, cam, state);
  if (state.help) renderHelp(ctx, cam, state);
  renderVignette(ctx, cam);
}

function shadowText(ctx, text, x, y) {
  ctx.save();
  ctx.shadowColor = 'rgba(10,16,24,0.75)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 1.5;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function panelBox(ctx, x, y, w, h, r = 12) {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

// --- compass tape across the top ---------------------------------------------
function renderCompassTape(ctx, cam, state) {
  const w = cam.width;
  const tapeW = Math.min(560, w * 0.46), tapeH = 44;
  const x0 = w / 2 - tapeW / 2, y0 = 14;
  panelBox(ctx, x0, y0, tapeW, tapeH, 10);
  const hdg = headingDeg(state.plane);
  const pxPerDeg = tapeW / 110;
  ctx.save();
  roundRect(ctx, x0, y0, tapeW, tapeH, 10);
  ctx.clip();
  ctx.textAlign = 'center';
  const cardinals = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const x = w / 2 + (d - (hdg - Math.round(hdg / 5) * 5)) * pxPerDeg;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? TEXT : DIM;
    ctx.lineWidth = major ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y0 + tapeH - 8);
    ctx.lineTo(x, y0 + tapeH - (major ? 20 : 14));
    ctx.stroke();
    if (major) {
      ctx.font = cardinals[deg] ? '800 19px system-ui, sans-serif' : '700 14px system-ui, sans-serif';
      ctx.fillStyle = deg === 0 ? GOLD : TEXT;
      ctx.fillText(cardinals[deg] || String(deg / 10).padStart(2, '0'), x, y0 + 21);
    }
  }
  // Target bug on the tape.
  const target = missionTarget(state);
  if (target) {
    const bearing = Math.atan2(target.x - state.plane.x, target.y - state.plane.y) / DEG;
    const delta = ((bearing - hdg + 540) % 360) - 180;
    if (Math.abs(delta) < 55) {
      const x = w / 2 + delta * pxPerDeg;
      ctx.beginPath();
      ctx.moveTo(x, y0 + tapeH - 3);
      ctx.lineTo(x - 7, y0 + tapeH - 14);
      ctx.lineTo(x + 7, y0 + tapeH - 14);
      ctx.closePath();
      ctx.fillStyle = GOLD;
      ctx.fill();
    }
  }
  ctx.restore();
  // Centre caret + digital heading.
  ctx.beginPath();
  ctx.moveTo(w / 2, y0 + tapeH + 2);
  ctx.lineTo(w / 2 - 9, y0 + tapeH + 14);
  ctx.lineTo(w / 2 + 9, y0 + tapeH + 14);
  ctx.closePath();
  ctx.fillStyle = GOLD;
  ctx.fill();
  ctx.font = '800 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = TEXT;
  shadowText(ctx, `${String(Math.round(hdg)).padStart(3, '0')}°`, w / 2, y0 + tapeH + 38);
}

// --- speed & altitude tapes -----------------------------------------------------
function tape(ctx, x, y, w, h, value, step, label, unit, colour, warnBelow = null) {
  panelBox(ctx, x, y, w, h, 10);
  ctx.save();
  roundRect(ctx, x, y, w, h, 10);
  ctx.clip();
  const pxPerUnit = h / (step * 6);
  ctx.textAlign = 'center';
  for (let i = -4; i <= 4; i++) {
    const v = Math.round(value / step) * step + i * step;
    if (v < 0) continue;
    const yy = y + h / 2 - (v - value) * pxPerUnit;
    ctx.strokeStyle = DIM;
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + w - 16, yy); ctx.lineTo(x + w - 6, yy); ctx.stroke();
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillStyle = warnBelow !== null && v < warnBelow ? RED : DIM;
    ctx.fillText(String(v), x + w / 2 - 6, yy + 4.5);
  }
  ctx.restore();
  // Current value window.
  const winY = y + h / 2 - 19;
  roundRect(ctx, x - 4, winY, w + 8, 38, 8);
  ctx.fillStyle = 'rgba(16,24,34,0.95)';
  ctx.fill();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = '800 23px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = warnBelow !== null && value < warnBelow ? RED : TEXT;
  ctx.fillText(String(Math.round(value)), x + w / 2, winY + 27);
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText(`${label} ${unit}`, x + w / 2, y - 9);
}

function renderSpeedTape(ctx, cam, state) {
  const knots = state.plane.speed * KT;
  tape(ctx, 22, cam.height * 0.375, 84, cam.height * 0.30, knots, 10, 'SPEED', 'KT', GOLD, 44);
}

function renderAltitudeTape(ctx, cam, state) {
  const feet = state.plane.z * FT;
  tape(ctx, cam.width - 106, cam.height * 0.375, 84, cam.height * 0.30, feet, 200, 'ALT', 'FT', '#7fd4e0');
  // Vertical speed readout under the tape.
  const fpm = Math.round(state.plane.verticalSpeed * FT * 60 / 50) * 50;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = fpm < -600 ? RED : DIM;
  shadowText(ctx, `${fpm > 0 ? '▲' : fpm < 0 ? '▼' : '—'} ${Math.abs(fpm)} FPM`, cam.width - 64, cam.height * 0.375 + cam.height * 0.30 + 28);
}

// --- mission banner ---------------------------------------------------------------
function renderMissionBanner(ctx, cam, state) {
  const mission = currentMission(state);
  if (!mission) return;
  const w = cam.width;
  const dist = distanceToTarget(state);
  // Ring legs also get a vertical cue: threading the centre pays a bonus,
  // but distance alone never told the pilot whether to climb or descend.
  // Landing legs skip it — on short final a "climb" cue would be wrong.
  let heightText = '';
  if (mission.kind === 'ring') {
    const target = missionTarget(state);
    const dzFt = (target.z - state.plane.z) * FT;
    heightText = Math.abs(dzFt) < 25
      ? ' · on ring height'
      : ` · ${dzFt > 0 ? '▲ climb' : '▼ descend'} ${Math.round(Math.abs(dzFt) / 10) * 10} ft`;
  }
  const distText = mission.kind === 'takeoff' ? '' : ` · ${(dist / 1000).toFixed(1)} km${heightText}`;
  const title = `${state.missionIndex + 1}/${7}  ${mission.title}${distText}`;
  ctx.font = '800 20px system-ui, sans-serif';
  const titleW = ctx.measureText(title).width;
  ctx.font = '600 14.5px system-ui, sans-serif';
  const detailW = ctx.measureText(mission.detail).width + 150;
  const tw = Math.max(titleW, detailW, 340) + 44;
  const x = w / 2 - tw / 2, y = 104;
  panelBox(ctx, x, y, tw, 58, 12);
  // Gold progress pips for the legs.
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.arc(x + 24 + i * 17, y + 17, 5, 0, Math.PI * 2);
    ctx.fillStyle = i < state.missionIndex ? GREEN : i === state.missionIndex ? GOLD : 'rgba(246,234,210,0.25)';
    ctx.fill();
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = TEXT;
  ctx.fillText(title, x + 24, y + 44);
  ctx.font = '600 14.5px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText(mission.detail, x + 150, y + 20);
}

// --- target arrow at screen edge ----------------------------------------------------
function renderTargetArrow(ctx, cam, state) {
  const target = missionTarget(state);
  if (!target || state.screen !== 'flying') return;
  const p = state.plane;
  const bearing = Math.atan2(target.x - p.x, target.y - p.y);
  const delta = angleDelta(bearing, p.heading);
  if (Math.abs(delta) < 0.5) return; // roughly ahead: the ring/strip shows itself
  const w = cam.width, h = cam.height;
  const cx = w / 2, cy = h * 0.44;
  const rx = w * 0.40, ry = h * 0.30;
  const a = delta - Math.PI / 2; // screen angle, 0 delta = up
  const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a + Math.PI / 2);
  const pulse = 1 + Math.sin(state.time * 4) * 0.12;
  ctx.scale(pulse, pulse);
  ctx.beginPath();
  ctx.moveTo(0, -17); ctx.lineTo(12, 12); ctx.lineTo(0, 5); ctx.lineTo(-12, 12);
  ctx.closePath();
  ctx.fillStyle = GOLD;
  ctx.fill();
  ctx.strokeStyle = 'rgba(23,34,46,0.8)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  shadowText(ctx, target.name, x, y + 32);
}

// --- minimap ---------------------------------------------------------------------------
function renderMinimap(ctx, cam, state) {
  const size = 152;
  const x = cam.width - size - 22, y = 80;
  panelBox(ctx, x, y, size, size, 14);
  ctx.save();
  roundRect(ctx, x, y, size, size, 14);
  ctx.clip();
  ctx.fillStyle = 'rgba(20,74,96,0.92)';
  ctx.fillRect(x, y, size, size);
  const scale = size / 16500;
  const mx = (wx) => x + size / 2 + wx * scale;
  const my = (wy) => y + size / 2 - wy * scale;
  for (const isle of ISLANDS) {
    ctx.beginPath();
    ctx.ellipse(mx(isle.x), my(isle.y), isle.r * scale * 1.35, isle.r * scale * 1.35, 0, 0, Math.PI * 2);
    ctx.fillStyle = isle.peak > 250 ? '#8a7a5e' : '#4d8a58';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(mx(isle.x), my(isle.y), isle.r * scale * 0.8, isle.r * scale * 0.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(46,110,66,0.85)';
    ctx.fill();
  }
  for (const field of AIRFIELDS) {
    ctx.save();
    ctx.translate(mx(field.x), my(field.y));
    ctx.rotate(field.headingDeg * DEG);
    ctx.fillStyle = '#f6ead2';
    ctx.fillRect(-1.6, -9, 3.2, 18);
    ctx.restore();
  }
  const mission = currentMission(state);
  RINGS.forEach((ring, i) => {
    const active = mission && mission.kind === 'ring' && mission.ring === ring.id;
    ctx.beginPath();
    ctx.arc(mx(ring.x), my(ring.y), active ? 6 + Math.sin(state.time * 4) * 1.4 : 4, 0, Math.PI * 2);
    ctx.strokeStyle = active ? GOLD : 'rgba(127,224,216,0.8)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  });
  // Route line to target.
  const target = missionTarget(state);
  if (target) {
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = 'rgba(255,184,77,0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(mx(state.plane.x), my(state.plane.y));
    ctx.lineTo(mx(target.x), my(target.y));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Aircraft wedge.
  ctx.save();
  ctx.translate(mx(state.plane.x), my(state.plane.y));
  ctx.rotate(state.plane.heading);
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = 'rgba(23,34,46,0.9)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = TEXT;
  ctx.fillText('N', x + 9, y + 19);
  ctx.restore();
}

// --- instrument panel (chase: compact cluster; cockpit: full panel) -------------------
function gaugeBezel(ctx, x, y, r) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#141c26';
  ctx.fill();
  ctx.strokeStyle = 'rgba(246,234,210,0.4)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r - 3.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,196,110,0.35)';   // panel light ring
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawAttitude(ctx, x, y, r, plane) {
  gaugeBezel(ctx, x, y, r);
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r - 4, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  const pitchPx = clamp(plane.pitch, -0.6, 0.6) * r * 1.15;
  ctx.fillStyle = '#4d84b8';
  ctx.fillRect(-r, -r + pitchPx, r * 2, r);
  ctx.fillStyle = '#8a6a48';
  ctx.fillRect(-r, pitchPx, r * 2, r);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r, pitchPx); ctx.lineTo(r, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.4;
  for (const off of [-0.45, -0.22, 0.22, 0.45]) {
    ctx.beginPath();
    ctx.moveTo(-r * 0.32, pitchPx + off * r);
    ctx.lineTo(r * 0.32, pitchPx + off * r);
    ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol.
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.2, y); ctx.lineTo(x - r * 0.2, y + r * 0.14);
  ctx.moveTo(x + r * 0.62, y); ctx.lineTo(x + r * 0.2, y); ctx.lineTo(x + r * 0.2, y + r * 0.14);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI * 2);
  ctx.fillStyle = GOLD; ctx.fill();
  gaugeLabel(ctx, x, y + r + 15, 'ATTITUDE');
}

function gaugeLabel(ctx, x, y, text) {
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = DIM;
  ctx.fillText(text, x, y);
}

function drawDial(ctx, x, y, r, value, min, max, label, unit, colour, format = (v) => String(Math.round(v))) {
  gaugeBezel(ctx, x, y, r);
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  ctx.textAlign = 'center';
  for (let i = 0; i <= 10; i++) {
    const a = a0 + (i / 10) * (a1 - a0);
    const major = i % 2 === 0;
    ctx.strokeStyle = major ? TEXT : DIM;
    ctx.lineWidth = major ? 2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 8), y + Math.sin(a) * (r - 8));
    ctx.lineTo(x + Math.cos(a) * (r - (major ? 17 : 13)), y + Math.sin(a) * (r - (major ? 17 : 13)));
    ctx.stroke();
  }
  const t = clamp((value - min) / (max - min), 0, 1);
  const a = a0 + t * (a1 - a0);
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(a) * r * 0.18, y - Math.sin(a) * r * 0.18);
  ctx.lineTo(x + Math.cos(a) * (r - 12), y + Math.sin(a) * (r - 12));
  ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 4.4, 0, Math.PI * 2);
  ctx.fillStyle = TEXT; ctx.fill();
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillStyle = TEXT;
  ctx.fillText(format(value), x, y + r * 0.52);
  gaugeLabel(ctx, x, y + r + 15, `${label} ${unit}`);
}

function drawHeadingDial(ctx, x, y, r, plane) {
  gaugeBezel(ctx, x, y, r);
  const hdg = headingDeg(plane);
  ctx.textAlign = 'center';
  const cardinals = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
  for (let d = 0; d < 360; d += 15) {
    const a = (d - hdg) * DEG - Math.PI / 2;
    const major = d % 90 === 0;
    ctx.strokeStyle = major ? TEXT : DIM;
    ctx.lineWidth = major ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 7), y + Math.sin(a) * (r - 7));
    ctx.lineTo(x + Math.cos(a) * (r - (major ? 16 : 12)), y + Math.sin(a) * (r - (major ? 16 : 12)));
    ctx.stroke();
    if (major) {
      ctx.font = '800 14px system-ui, sans-serif';
      ctx.fillStyle = d === 0 ? GOLD : TEXT;
      ctx.fillText(cardinals[d], x + Math.cos(a) * (r - 26), y + Math.sin(a) * (r - 26) + 5);
    }
  }
  // Fixed lubber + aircraft symbol.
  ctx.beginPath();
  ctx.moveTo(x, y - r + 3); ctx.lineTo(x - 6, y - r + 14); ctx.lineTo(x + 6, y - r + 14);
  ctx.closePath();
  ctx.fillStyle = GOLD; ctx.fill();
  ctx.strokeStyle = TEXT;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(x, y - 13); ctx.lineTo(x, y + 11);
  ctx.moveTo(x - 13, y - 3); ctx.lineTo(x + 13, y - 3);
  ctx.moveTo(x - 7, y + 11); ctx.lineTo(x + 7, y + 11);
  ctx.stroke();
  gaugeLabel(ctx, x, y + r + 15, 'HEADING');
}

function bar(ctx, x, y, w, h, frac, colour, label, valueText) {
  ctx.font = '700 11.5px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.fillText(label, x, y - 5);
  ctx.textAlign = 'right';
  ctx.fillStyle = TEXT;
  ctx.fillText(valueText, x + w, y - 5);
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(246,234,210,0.16)';
  ctx.fill();
  if (frac > 0.005) {
    roundRect(ctx, x, y, Math.max(h, w * clamp(frac, 0, 1)), h, h / 2);
    ctx.fillStyle = colour;
    ctx.fill();
  }
}

function renderChasePanel(ctx, cam, state) {
  const p = state.plane;
  const w = cam.width, h = cam.height;
  const panelW = Math.min(760, w * 0.64), panelH = 132;
  const x = w / 2 - panelW / 2, y = h - panelH - 14;
  panelBox(ctx, x, y, panelW, panelH, 16);
  const gy = y + 56, gr = 42;
  const slots = [0.115, 0.285, 0.455, 0.625];
  drawAttitude(ctx, x + panelW * slots[0], gy, gr, p);
  drawDial(ctx, x + panelW * slots[1], gy, gr, p.speed * KT, 0, 140, 'SPEED', 'KT', GOLD);
  drawDial(ctx, x + panelW * slots[2], gy, gr, p.z * FT, 0, 4000, 'ALTITUDE', 'FT', '#7fd4e0',
    (v) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v)));
  drawHeadingDial(ctx, x + panelW * slots[3], gy, gr, p);
  // Right stack: throttle / fuel / hull.
  const bx = x + panelW * 0.735, bw = panelW * 0.235;
  bar(ctx, bx, y + 30, bw, 11, p.throttle, GOLD, 'THROTTLE', `${Math.round(p.throttle * 100)}%`);
  bar(ctx, bx, y + 66, bw, 11, p.fuel / WORLD.fuelCapacity, p.fuel < 18 ? RED : GREEN, 'FUEL', `${Math.round(p.fuel)}`);
  bar(ctx, bx, y + 102, bw, 11, p.hull / 100, p.hull < 35 ? RED : '#7fd4e0', 'HULL', `${Math.round(p.hull)}%`);
  if (p.flaps) {
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = GREEN;
    ctx.fillText('FLAPS', bx, y + 126);
  }
}

function renderCockpitPanel(ctx, cam, state) {
  const p = state.plane;
  const w = cam.width, h = cam.height;
  const panelH = Math.min(252, h * 0.36);
  const y = h - panelH;
  // Panel slab with a lit top edge.
  const grad = ctx.createLinearGradient(0, y, 0, h);
  grad.addColorStop(0, '#2c3846');
  grad.addColorStop(0.12, '#232f3c');
  grad.addColorStop(1, '#161f29');
  ctx.fillStyle = grad;
  ctx.fillRect(0, y, w, panelH);
  ctx.fillStyle = 'rgba(255,196,110,0.55)';
  ctx.fillRect(0, y, w, 3);
  // Rivets.
  ctx.fillStyle = 'rgba(246,234,210,0.35)';
  for (let rx = 26; rx < w; rx += 64) {
    ctx.beginPath(); ctx.arc(rx, y + 14, 2.6, 0, Math.PI * 2); ctx.fill();
  }
  const gy = y + panelH * 0.46;
  const gr = Math.min(74, panelH * 0.31);
  const cx = w / 2;
  drawDial(ctx, cx - gr * 4.35, gy, gr, p.speed * KT, 0, 140, 'SPEED', 'KT', GOLD);
  drawAttitude(ctx, cx - gr * 2.18, gy, gr, p);
  drawDial(ctx, cx, gy, gr, p.z * FT, 0, 4000, 'ALTITUDE', 'FT', '#7fd4e0',
    (v) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v)));
  drawHeadingDial(ctx, cx + gr * 2.18, gy, gr, p);
  drawDial(ctx, cx + gr * 4.35, gy, gr, p.verticalSpeed * FT * 60, -1500, 1500, 'VERT SPEED', 'FPM', GREEN,
    (v) => `${v > 0 ? '+' : ''}${Math.round(v / 50) * 50}`);
  // Throttle quadrant + fuel/hull on the right, placard on the left.
  const bx = w - 238, bw = 196;
  bar(ctx, bx, y + 44, bw, 13, p.throttle, GOLD, 'THROTTLE', `${Math.round(p.throttle * 100)}%`);
  bar(ctx, bx, y + 88, bw, 13, p.fuel / WORLD.fuelCapacity, p.fuel < 18 ? RED : GREEN, 'FUEL', `${Math.round(p.fuel)}`);
  bar(ctx, bx, y + 132, bw, 13, p.hull / 100, p.hull < 35 ? RED : '#7fd4e0', 'HULL', `${Math.round(p.hull)}%`);
  ctx.textAlign = 'left';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillStyle = GOLD;
  ctx.fillText('SINAR POST', 30, y + 48);
  ctx.font = '600 13.5px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('PK-SNR · dawn mail', 30, y + 72);
  ctx.fillText(p.flaps ? 'FLAPS DOWN' : 'flaps up (F)', 30, y + 98);
  if (p.flaps) { ctx.fillStyle = GREEN; ctx.fillText('FLAPS DOWN', 30, y + 98); }
  // Yoke hint at the bottom centre.
  ctx.save();
  ctx.translate(cx, h + 58);
  ctx.rotate(p.roll * 0.55);
  ctx.strokeStyle = '#0f151d';
  ctx.lineWidth = 17;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, 86, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(246,234,210,0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 86, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
  ctx.restore();
}

// --- warnings & transient message --------------------------------------------------------
function renderWarnings(ctx, cam, state) {
  const p = state.plane;
  const warnings = [];
  if (p.stalled) warnings.push(['STALL — nose down, add power', RED]);
  else if (!p.onGround && p.speed * KT < 52) warnings.push(['LOW SPEED', GOLD]);
  if (p.fuel <= 0) warnings.push(['FUEL EMPTY — glide to a strip', RED]);
  else if (p.fuel < 16) warnings.push(['LOW FUEL — land to refuel', GOLD]);
  if (p.hull < 35) warnings.push(['HULL CRITICAL — land gently', RED]);
  if (state.servicing) warnings.push([`Servicing at ${state.servicing}: refuelling + repairs…`, GREEN]);
  if (!p.onGround && p.verticalSpeed < -7 && p.z < 220) warnings.push(['SINK RATE', RED]);
  warnings.forEach(([text, colour], i) => {
    const blink = colour === RED && Math.sin(state.time * 6) > 0.25;
    ctx.font = '800 19px system-ui, sans-serif';
    const tw = ctx.measureText(text).width + 40;
    const x = cam.width / 2 - tw / 2, y = cam.height * 0.215 + i * 46;
    roundRect(ctx, x, y, tw, 38, 10);
    ctx.fillStyle = blink ? 'rgba(120,26,18,0.88)' : PANEL;
    ctx.fill();
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = colour === RED ? '#ffd9d2' : colour;
    ctx.fillText(text, cam.width / 2, y + 26);
  });
}

function renderMessage(ctx, cam, state) {
  if (!state.message || state.time > state.messageUntil) return;
  const alpha = clamp((state.messageUntil - state.time) / 0.6, 0, 1);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '800 23px system-ui, sans-serif';
  const tw = ctx.measureText(state.message).width + 52;
  const x = cam.width / 2 - tw / 2, y = cam.height * 0.30;
  panelBox(ctx, x, y, tw, 52, 14);
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.fillText(state.message, cam.width / 2, y + 35);
  ctx.restore();
}

function renderVignette(ctx, cam) {
  const g = ctx.createRadialGradient(cam.width / 2, cam.height / 2, cam.height * 0.52, cam.width / 2, cam.height / 2, cam.height * 1.02);
  g.addColorStop(0, 'rgba(10,16,26,0)');
  g.addColorStop(1, 'rgba(10,16,26,0.30)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cam.width, cam.height);
}

// --- screens --------------------------------------------------------------------------------
function renderTitle(ctx, cam, state) {
  const w = cam.width, h = cam.height;
  renderVignette(ctx, cam);
  // Left title block over the live dawn scene.
  const x = w * 0.045, y = h * 0.075;
  ctx.textAlign = 'left';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillStyle = GOLD;
  shadowText(ctx, 'THE DAWN MAIL RUN', x, y);
  ctx.font = '900 76px system-ui, sans-serif';
  ctx.fillStyle = TEXT;
  shadowText(ctx, 'SINAR POST', x - 4, y + 74);
  ctx.font = '600 21px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(246,234,210,0.92)';
  shadowText(ctx, 'Fly the mail across a waking archipelago:', x, y + 112);
  shadowText(ctx, 'thread the rings, land the letters, beat the fuel gauge.', x, y + 140);

  const cardW = Math.min(505, w * 0.42), cardY = y + 166;
  panelBox(ctx, x, cardY, cardW, 238, 16);
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillStyle = GOLD;
  ctx.fillText('TODAY’S RUN', x + 24, cardY + 36);
  const legs = [
    '1  Take off from Sinar Bay at first light',
    '2  Thread the Dawn Ring, then the Coral Ring',
    '3  Land the mail at Kala Bay — refuel and patch up',
    '4  Thread the Return and Home Rings',
    '5  Land home at Sinar Bay before the tank runs dry',
  ];
  ctx.font = '600 17.5px system-ui, sans-serif';
  ctx.fillStyle = TEXT;
  legs.forEach((leg, i) => ctx.fillText(leg, x + 24, cardY + 68 + i * 29));
  ctx.font = '600 14.5px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('Centre-ring bonuses, greased landings and leftover fuel all pay.', x + 24, cardY + 220);

  const pulse = 0.75 + Math.sin(state.time * 3.4) * 0.25;
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillStyle = GOLD;
  shadowText(ctx, 'PRESS ENTER TO FLY', x, cardY + 282);
  ctx.restore();
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(246,234,210,0.95)';
  shadowText(ctx, 'W/S throttle · ↑↓ climb/dive · A/D bank · F flaps · Space brake', x, cardY + 314);
  shadowText(ctx, 'C cockpit · P pause · M mute · H help · mouse: hold + steer', x, cardY + 338);
}

function centreCard(ctx, cam, title, lines, footer, titleColour = TEXT) {
  const w = cam.width, h = cam.height;
  ctx.fillStyle = 'rgba(12,20,30,0.45)';
  ctx.fillRect(0, 0, w, h);
  const cardW = Math.min(620, w * 0.6);
  const cardH = 150 + lines.length * 32;
  const x = w / 2 - cardW / 2, y = h / 2 - cardH / 2;
  panelBox(ctx, x, y, cardW, cardH, 18);
  ctx.textAlign = 'center';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillStyle = titleColour;
  ctx.fillText(title, w / 2, y + 66);
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillStyle = TEXT;
  lines.forEach((line, i) => ctx.fillText(line, w / 2, y + 112 + i * 32));
  ctx.font = '800 20px system-ui, sans-serif';
  ctx.fillStyle = GOLD;
  ctx.fillText(footer, w / 2, y + cardH - 28);
}

function renderPaused(ctx, cam, state) {
  centreCard(ctx, cam, 'PAUSED', [
    `Score ${state.score.toLocaleString('en-US')} · time ${formatClock(state.runTime)}`,
    'The mail waits. The dawn does not.',
  ], 'P or Enter — back to the sky');
}

function renderCrashed(ctx, cam, state) {
  centreCard(ctx, cam, 'DOWN IN THE BAY', [
    state.crashReason,
    `Score ${state.score.toLocaleString('en-US')} · rings threaded ${state.ringsThreaded}/4 · time ${formatClock(state.runTime)}`,
    'The postmaster sends a boat. And a stern letter.',
  ], 'Enter — fly the run again', RED);
}

function renderComplete(ctx, cam, state) {
  const b = state.finalBonuses || { timeBonus: 0, fuelBonus: 0, hullBonus: 0 };
  const greased = state.landings.filter((l) => l.grade === 'Greased it').length;
  centreCard(ctx, cam, 'MAIL DELIVERED', [
    runGrade(state),
    `Final score ${state.score.toLocaleString('en-US')} · time ${formatClock(state.runTime)} (par ${formatClock(WORLD.parSeconds)})`,
    `Rings ${state.ringsThreaded}/4 · greased landings ${greased} · fuel left ${Math.round(state.plane.fuel)} · hull ${Math.round(state.plane.hull)}%`,
    `Bonuses — time +${b.timeBonus} · fuel +${b.fuelBonus} · hull +${b.hullBonus}`,
  ], 'Enter — fly it again, faster', GREEN);
}

function renderHelp(ctx, cam, state) {
  centreCard(ctx, cam, 'HOW TO FLY', [
    'W / S — throttle up / down        ↑ / ↓ — climb / descend',
    'A / D or ← / → — bank to turn     F — flaps for slow flight',
    'Space — wheel brake / airbrake    C — cockpit / chase view',
    'Mouse — hold and steer            P pause · M mute · R restart',
    'Rotate at 55 kt. Below ~44 kt the wing stalls: nose down, power on.',
    'Land slow, flat and gentle. Stop on a strip to refuel and repair.',
  ], 'H — close');
}
