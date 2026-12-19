// render-terrain.js — the projected archipelago: a sun-shaded terrain mesh
// (sea, reef, sand, jungle, volcano), runways with markings and lights,
// glowing route rings, and scattered life — trees, town houses, boats, a
// lighthouse, buoys — all placed by deterministic hash so the world is stable.

import { AIRFIELDS, RINGS, TOWNS, LIGHTHOUSE, BOATS } from './config.js';
import { heightAt, surfaceColour, shadeAndFog, skyPalette, runwayAt } from './terrain.js';
import { project, sunDirection } from './camera.js';
import { hash2, valueNoise, clamp, lerp, DEG } from './random.js';
import { currentMission } from './missions.js';

const ROWS = 56;    // depth rings of the mesh, near -> far
const COLS = 73;    // lateral columns

export function renderTerrain(ctx, cam, state) {
  const pal = skyPalette(state.dayT);
  const sun = sunDirection(state.dayT);
  drawMesh(ctx, cam, state, pal, sun);
  drawRunways(ctx, cam, state, pal);
  drawObjects(ctx, cam, state, pal);
  drawRings(ctx, cam, state);
  drawPlaneShadow(ctx, cam, state);
}

// --- terrain mesh -----------------------------------------------------------
function drawMesh(ctx, cam, state, pal, sun) {
  const h = cam.heading;
  const fwdX = Math.sin(h), fwdY = Math.cos(h);
  const rightX = Math.cos(h), rightY = -Math.sin(h);
  // Anchor the grid on the aircraft so detail follows the pilot.
  const baseX = state.plane.x, baseY = state.plane.y;

  const distances = [];
  for (let i = 0; i < ROWS; i++) distances.push(26 * Math.pow(1.135, i)); // to ~8.6 km
  const grid = [];
  for (let r = 0; r < ROWS; r++) {
    const d = distances[r];
    const halfWidth = d * 1.02 + 46;
    const row = [];
    for (let c = 0; c < COLS; c++) {
      const t = c / (COLS - 1) * 2 - 1;
      const lat = Math.sign(t) * Math.pow(Math.abs(t), 1.32) * halfWidth;
      const x = baseX + fwdX * d + rightX * lat;
      const y = baseY + fwdY * d + rightY * lat;
      const height = heightAt(x, y);
      const z = Math.max(height, 0);
      row.push({ x, y, height, z, p: project(cam, x, y, z), d });
    }
    grid.push(row);
  }

  // Painter: far rows first.
  for (let r = ROWS - 2; r >= 0; r--) {
    for (let c = 0; c < COLS - 1; c++) {
      const a = grid[r][c], b = grid[r][c + 1], cc = grid[r + 1][c + 1], dd = grid[r + 1][c];
      if (!a.p || !b.p || !cc.p || !dd.p) continue;
      if (Math.max(a.p.y, b.p.y, cc.p.y, dd.p.y) < -30) continue;
      const midH = (a.height + b.height + cc.height + dd.height) / 4;
      const midX = (a.x + cc.x) / 2, midY = (a.y + cc.y) / 2;
      const tint = valueNoise(midX, midY, 520, 23) * 0.55 + valueNoise(midX, midY, 130, 29) * 0.45;
      let rgb = surfaceColour(midH, midX, midY, tint);

      // Field patchwork near the coast: alternating crop tones on low land.
      if (midH > 3 && midH < 30) {
        const patch = hash2(Math.floor(midX / 190), Math.floor(midY / 190), 41);
        if (patch > 0.58) rgb = [lerp(rgb[0], 196, 0.26), lerp(rgb[1], 178, 0.26), lerp(rgb[2], 92, 0.26)];
        else if (patch < 0.2) rgb = [lerp(rgb[0], 70, 0.24), lerp(rgb[1], 140, 0.24), lerp(rgb[2], 120, 0.24)];
      }

      // Sun shading from the quad's own slope.
      const dzdx = ((b.height - a.height) + (cc.height - dd.height)) / 2;
      const dzdy = ((dd.height - a.height) + (cc.height - b.height)) / 2;
      const cellW = Math.max(20, (a.d) * 0.036);
      const nx = -dzdx / cellW, ny = -dzdy / Math.max(20, distances[r + 1] - distances[r]);
      let sunAmount;
      if (midH < 1.2) {
        // Water: dawn glints sparkle in hashed cells, brighter toward the sun.
        const sparkle = hash2(Math.floor(midX / 46), Math.floor(midY / 46), 57 + Math.floor(state.time * 1.6));
        sunAmount = 0.58 + (sparkle > 0.9 ? 0.62 : sparkle * 0.14);
        const sunSide = clamp((midX - cam.x) * sun.x + (midY - cam.y) * sun.y, -1, 1);
        if (sunSide > 0.4 && sparkle > 0.82) rgb = [lerp(rgb[0], 255, 0.42), lerp(rgb[1], 190, 0.42), lerp(rgb[2], 120, 0.42)];
      } else {
        const inv = 1 / Math.hypot(nx, ny, 1);
        sunAmount = clamp((nx * sun.x + ny * sun.y + sun.z) * inv * 1.9 + clamp(midH / 320, 0, 0.22), 0, 1);
      }
      const fog = clamp(Math.pow(a.d / 8200, 1.35), 0, 0.92);
      ctx.fillStyle = shadeAndFog(rgb, sunAmount, fog, pal.fog);
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y);
      ctx.lineTo(b.p.x, b.p.y);
      ctx.lineTo(cc.p.x, cc.p.y);
      ctx.lineTo(dd.p.x, dd.p.y);
      ctx.closePath();
      ctx.fill();
      // Hairline overdraw kills mesh seams.
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
}

// --- runways ------------------------------------------------------------------
function fieldPoint(field, along, across, lift = 0.4) {
  const h = field.headingDeg * DEG;
  return {
    x: field.x + Math.sin(h) * along + Math.cos(h) * across,
    y: field.y + Math.cos(h) * along - Math.sin(h) * across,
    z: field.elevation + lift,
  };
}

function quad(ctx, cam, pts, fill) {
  const ps = pts.map((pt) => project(cam, pt.x, pt.y, pt.z));
  if (ps.some((p) => !p)) return null;
  ctx.beginPath();
  ctx.moveTo(ps[0].x, ps[0].y);
  for (let i = 1; i < ps.length; i++) ctx.lineTo(ps[i].x, ps[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  return ps;
}

function drawRunways(ctx, cam, state, pal) {
  for (const field of AIRFIELDS) {
    const dist = Math.hypot(field.x - cam.x, field.y - cam.y);
    if (dist > 9500) continue;
    const L = field.length / 2, W = field.width / 2;
    const fog = clamp(dist / 8200, 0, 0.85);
    const asphalt = shadeAndFog([42, 46, 54], 0.75, fog, pal.fog);
    // Apron + strip.
    quad(ctx, cam, [fieldPoint(field, -L - 70, -W - 55), fieldPoint(field, L + 70, -W - 55),
      fieldPoint(field, L + 70, W + 55), fieldPoint(field, -L - 70, W + 55)], shadeAndFog([154, 144, 118], 0.85, fog, pal.fog));
    quad(ctx, cam, [fieldPoint(field, -L, -W), fieldPoint(field, L, -W),
      fieldPoint(field, L, W), fieldPoint(field, -L, W)], asphalt);
    // Edge lines.
    for (const side of [-1, 1]) {
      quad(ctx, cam, [fieldPoint(field, -L, side * (W - 1.6)), fieldPoint(field, L, side * (W - 1.6)),
        fieldPoint(field, L, side * (W - 0.4)), fieldPoint(field, -L, side * (W - 0.4))], 'rgba(246,240,220,0.9)');
    }
    // Centreline dashes.
    for (let a = -L + 30; a < L - 30; a += 62) {
      quad(ctx, cam, [fieldPoint(field, a, -0.9), fieldPoint(field, a + 34, -0.9),
        fieldPoint(field, a + 34, 0.9), fieldPoint(field, a, 0.9)], 'rgba(250,246,230,0.95)');
    }
    // Threshold piano keys both ends.
    for (const end of [-1, 1]) {
      for (let k = -3; k <= 3; k++) {
        if (k === 0) continue;
        const a0 = end * (L - 46), a1 = end * (L - 8);
        quad(ctx, cam, [fieldPoint(field, a0, k * 5.4 - 1.7), fieldPoint(field, a1, k * 5.4 - 1.7),
          fieldPoint(field, a1, k * 5.4 + 1.7), fieldPoint(field, a0, k * 5.4 + 1.7)], 'rgba(250,246,230,0.95)');
      }
    }
    // Touchdown zone marks.
    for (const end of [-1, 1]) {
      for (const off of [95, 165]) {
        for (const side of [-1, 1]) {
          const a = end * (L - off);
          quad(ctx, cam, [fieldPoint(field, a - 14, side * 8 - 1.6), fieldPoint(field, a + 14, side * 8 - 1.6),
            fieldPoint(field, a + 14, side * 8 + 1.6), fieldPoint(field, a - 14, side * 8 + 1.6)], 'rgba(250,246,230,0.85)');
        }
      }
    }
    // Runway numbers, laid flat-ish toward approaching pilots.
    for (const end of [-1, 1]) {
      const num = String(Math.round(((field.headingDeg + (end < 0 ? 0 : 180)) % 360) / 10)).padStart(2, '0');
      const pt = fieldPoint(field, end * (L - 88), 0, 0.6);
      const p = project(cam, pt.x, pt.y, pt.z);
      if (p && p.depth < 2600) {
        ctx.save();
        ctx.translate(p.x, p.y);
        const ahead = fieldPoint(field, end * (L - 140), 0, 0.6);
        const pa = project(cam, ahead.x, ahead.y, ahead.z);
        if (pa) ctx.rotate(Math.atan2(pa.y - p.y, pa.x - p.x) + Math.PI / 2);
        ctx.scale(1, 0.42);
        ctx.font = `700 ${clamp(30 * p.scale, 6, 64)}px system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(250,246,230,0.92)';
        ctx.fillText(num, 0, 0);
        ctx.restore();
      }
    }
    // Edge lights + PAPI: warm dots that glow in the dawn.
    for (let a = -L; a <= L; a += 86) {
      for (const side of [-1, 1]) {
        const pt = fieldPoint(field, a, side * (W + 3), 1.1);
        const p = project(cam, pt.x, pt.y, pt.z);
        if (!p || p.depth > 4200) continue;
        const r = clamp(1.5 * p.scale, 1, 4.5);
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,196,110,0.30)'; ctx.fill();
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle = '#ffd9a0'; ctx.fill();
      }
    }
    // Approach light rows leading into each threshold.
    for (const end of [-1, 1]) {
      for (let i = 1; i <= 7; i++) {
        const pt = fieldPoint(field, end * (L + i * 52), 0, 1.4);
        const p = project(cam, pt.x, pt.y, pt.z);
        if (!p || p.depth > 5200) continue;
        const r = clamp(1.9 * p.scale, 1.2, 5.5);
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,240,200,0.32)'; ctx.fill();
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle = '#fff3cf'; ctx.fill();
      }
    }
    // Windsock by the apron, streaming with the dawn breeze.
    const sockBase = fieldPoint(field, -L + 120, W + 42, 0);
    const sockP = project(cam, sockBase.x, sockBase.y, sockBase.z);
    if (sockP && sockP.depth < 2400) {
      const top = project(cam, sockBase.x, sockBase.y, sockBase.z + 9);
      if (top) {
        ctx.strokeStyle = 'rgba(230,230,225,0.9)';
        ctx.lineWidth = clamp(0.35 * sockP.scale, 1, 3);
        ctx.beginPath(); ctx.moveTo(sockP.x, sockP.y); ctx.lineTo(top.x, top.y); ctx.stroke();
        const flutter = Math.sin(state.time * 3.1) * 0.12;
        const tip = project(cam, sockBase.x - 7.5, sockBase.y + 1.5, sockBase.z + 8.2 + flutter * 4);
        if (tip) {
          ctx.beginPath();
          ctx.moveTo(top.x, top.y - 3); ctx.lineTo(tip.x, tip.y); ctx.lineTo(top.x, top.y + 3);
          ctx.closePath();
          ctx.fillStyle = '#e86a2c'; ctx.fill();
        }
      }
    }
  }
}

// --- route rings ---------------------------------------------------------------
function drawRings(ctx, cam, state) {
  const mission = currentMission(state);
  const activeId = mission && mission.kind === 'ring' ? mission.ring : null;
  for (const ring of RINGS) {
    const centre = project(cam, ring.x, ring.y, ring.z);
    if (!centre || centre.depth > 9000) continue;
    const isActive = ring.id === activeId;
    const done = state.ringsThreaded > RINGS.indexOf(ring) && !isActive;
    const facing = ring.facingDeg * DEG;
    // Ring plane is perpendicular to the direction of travel.
    const rightX = Math.cos(facing), rightY = -Math.sin(facing);
    const pulse = isActive ? 1 + Math.sin(state.time * 3.2) * 0.035 : 1;
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const x = ring.x + rightX * Math.cos(a) * ring.radius * pulse;
      const y = ring.y + rightY * Math.cos(a) * ring.radius * pulse;
      const z = ring.z + Math.sin(a) * ring.radius * pulse;
      pts.push(project(cam, x, y, z));
    }
    if (pts.some((p) => !p)) continue;
    const colour = isActive ? '#ffb84d' : done ? 'rgba(110,220,160,0.55)' : 'rgba(94,209,201,0.75)';
    // Soft inner wash on the active ring so it reads from far away.
    if (isActive) {
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,184,77,0.10)';
      ctx.fill();
    }
    for (const [widthM, alpha] of [[9.5, 0.30], [4.8, 0.98]]) {
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.strokeStyle = colour;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = clamp(widthM * centre.scale, 1.4, 26);
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // Chevron ticks pointing through the ring + a name tag when close.
    if (isActive && centre.depth < 3600) {
      ctx.font = `700 ${clamp(15 * centre.scale, 11, 30)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(23,34,46,0.55)';
      const label = ring.name.toUpperCase();
      const wText = ctx.measureText(label).width + 18;
      roundRect(ctx, centre.x - wText / 2, centre.y - ring.radius * centre.scale - 34, wText, 24, 7);
      ctx.fill();
      ctx.fillStyle = '#ffd9a0';
      ctx.fillText(label, centre.x, centre.y - ring.radius * centre.scale - 17);
    }
    // Beacon pylon of light under the active ring, visible across the bay.
    if (isActive) {
      const groundZ = Math.max(heightAt(ring.x, ring.y), 0);
      const foot = project(cam, ring.x, ring.y, groundZ);
      if (foot) {
        const grad = ctx.createLinearGradient(centre.x, centre.y, foot.x, foot.y);
        grad.addColorStop(0, 'rgba(255,184,77,0.35)');
        grad.addColorStop(1, 'rgba(255,184,77,0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = clamp(3.2 * centre.scale, 1.5, 12);
        ctx.setLineDash([10, 14]);
        ctx.lineDashOffset = -state.time * 60;
        ctx.beginPath(); ctx.moveTo(centre.x, centre.y); ctx.lineTo(foot.x, foot.y); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }
}

// --- scattered life --------------------------------------------------------------
function drawObjects(ctx, cam, state, pal) {
  const items = [];
  const cell = 95;
  const range = 2900;
  const gx0 = Math.floor((cam.x - range) / cell), gx1 = Math.floor((cam.x + range) / cell);
  const gy0 = Math.floor((cam.y - range) / cell), gy1 = Math.floor((cam.y + range) / cell);
  for (let gx = gx0; gx <= gx1; gx++) {
    for (let gy = gy0; gy <= gy1; gy++) {
      const r = hash2(gx, gy, 71);
      if (r < 0.30) continue;
      const x = (gx + hash2(gx, gy, 72)) * cell;
      const y = (gy + hash2(gx, gy, 73)) * cell;
      const hgt = heightAt(x, y);
      if (hgt < 3 || hgt > 210) continue;
      if (runwayAt(x, y, 60)) continue;
      const nearTown = TOWNS.some((t) => Math.hypot(x - t.x, y - t.y) < t.radius);
      const p = project(cam, x, y, hgt);
      if (!p || p.depth > 3400 || p.x < -80 || p.x > cam.width + 80) continue;
      if (nearTown && r > 0.62) items.push({ kind: 'house', x, y, z: hgt, p, seed: gx * 131 + gy });
      else if (r > 0.42) items.push({ kind: hgt < 14 && r > 0.8 ? 'palm' : 'tree', x, y, z: hgt, p, seed: gx * 131 + gy });
    }
  }
  // Boats and the lighthouse join the same depth-sorted pass.
  for (const boat of BOATS) {
    const p = project(cam, boat.x, boat.y, 0);
    if (p && p.depth < 5200) items.push({ kind: 'boat', x: boat.x, y: boat.y, z: 0, p, boat });
  }
  const lhH = Math.max(heightAt(LIGHTHOUSE.x, LIGHTHOUSE.y), 2);
  const lhP = project(cam, LIGHTHOUSE.x, LIGHTHOUSE.y, lhH);
  if (lhP && lhP.depth < 7000) items.push({ kind: 'lighthouse', x: LIGHTHOUSE.x, y: LIGHTHOUSE.y, z: lhH, p: lhP });

  items.sort((a, b) => b.p.depth - a.p.depth);
  for (const item of items) {
    if (item.kind === 'tree') drawTree(ctx, item, state);
    else if (item.kind === 'palm') drawPalm(ctx, item);
    else if (item.kind === 'house') drawHouse(ctx, item, state);
    else if (item.kind === 'boat') drawBoat(ctx, cam, item, state);
    else if (item.kind === 'lighthouse') drawLighthouse(ctx, cam, item, state);
  }
}

function drawTree(ctx, item, state) {
  const s = item.p.scale;
  const trunkH = 5.5 * s, canopyR = (4.6 + hash2(item.seed, 3, 74) * 3) * s;
  if (canopyR < 1.2) return;
  ctx.strokeStyle = 'rgba(74,54,38,0.9)';
  ctx.lineWidth = clamp(0.7 * s, 1, 4);
  ctx.beginPath(); ctx.moveTo(item.p.x, item.p.y); ctx.lineTo(item.p.x, item.p.y - trunkH); ctx.stroke();
  const greens = ['#2e6e42', '#35794a', '#2a633c', '#3f8552'];
  const base = greens[Math.floor(hash2(item.seed, 5, 75) * greens.length)];
  for (const [ox, oy, rr] of [[0, -1, 1], [-0.55, -0.62, 0.68], [0.55, -0.66, 0.72]]) {
    ctx.beginPath();
    ctx.arc(item.p.x + ox * canopyR, item.p.y - trunkH + oy * canopyR * 0.8, canopyR * rr, 0, Math.PI * 2);
    ctx.fillStyle = base;
    ctx.fill();
  }
  // Dawn rim light on the sun side.
  ctx.beginPath();
  ctx.arc(item.p.x + canopyR * 0.38, item.p.y - trunkH - canopyR * 0.95, canopyR * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,196,120,0.35)';
  ctx.fill();
}

function drawPalm(ctx, item) {
  const s = item.p.scale;
  const hgt = 11 * s;
  if (hgt < 3) return;
  const lean = (hash2(item.seed, 8, 76) - 0.5) * 6 * s;
  ctx.strokeStyle = 'rgba(96,72,48,0.95)';
  ctx.lineWidth = clamp(0.55 * s, 1, 3.5);
  ctx.beginPath();
  ctx.moveTo(item.p.x, item.p.y);
  ctx.quadraticCurveTo(item.p.x + lean * 0.4, item.p.y - hgt * 0.6, item.p.x + lean, item.p.y - hgt);
  ctx.stroke();
  ctx.strokeStyle = '#3d8a52';
  ctx.lineWidth = clamp(0.5 * s, 1, 3);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + hash2(item.seed, i, 77);
    const ex = item.p.x + lean + Math.cos(a) * 5.2 * s;
    const ey = item.p.y - hgt + Math.abs(Math.sin(a)) * 2.4 * s - 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(item.p.x + lean, item.p.y - hgt);
    ctx.quadraticCurveTo(item.p.x + lean + Math.cos(a) * 3 * s, item.p.y - hgt - 2 * s, ex, ey);
    ctx.stroke();
  }
}

function drawHouse(ctx, item, state) {
  const s = item.p.scale;
  const w = (11 + hash2(item.seed, 11, 78) * 7) * s;
  const wallH = 6.5 * s, roofH = 4.2 * s;
  if (w < 2.5) return;
  const walls = ['#f2e3c8', '#e8d9bc', '#dfe6da', '#f0d8c0'];
  const roofs = ['#b5502f', '#96502f', '#7a4a3a', '#a85f36'];
  ctx.fillStyle = walls[Math.floor(hash2(item.seed, 12, 79) * walls.length)];
  ctx.fillRect(item.p.x - w / 2, item.p.y - wallH, w, wallH);
  ctx.beginPath();
  ctx.moveTo(item.p.x - w * 0.62, item.p.y - wallH);
  ctx.lineTo(item.p.x, item.p.y - wallH - roofH);
  ctx.lineTo(item.p.x + w * 0.62, item.p.y - wallH);
  ctx.closePath();
  ctx.fillStyle = roofs[Math.floor(hash2(item.seed, 13, 80) * roofs.length)];
  ctx.fill();
  // Lit windows: the town is waking up.
  if (w > 9) {
    ctx.fillStyle = 'rgba(255,205,120,0.95)';
    const cols = Math.max(1, Math.floor(w / 14));
    for (let i = 0; i < cols; i++) {
      if (hash2(item.seed, i, 81) < 0.35) continue;
      ctx.fillRect(item.p.x - w / 2 + 4 + i * 13, item.p.y - wallH + wallH * 0.35, Math.max(2, w * 0.09), wallH * 0.34);
    }
  }
}

function drawBoat(ctx, cam, item, state) {
  const s = item.p.scale;
  const bob = Math.sin(state.time * 1.3 + item.x * 0.01) * 0.35;
  const base = project(cam, item.x, item.y, bob);
  if (!base) return;
  const hullW = 16 * s, hullH = 3.4 * s;
  if (hullW < 3) return;
  ctx.beginPath();
  ctx.moveTo(base.x - hullW / 2, base.y - hullH);
  ctx.lineTo(base.x + hullW / 2, base.y - hullH);
  ctx.lineTo(base.x + hullW * 0.34, base.y);
  ctx.lineTo(base.x - hullW * 0.34, base.y);
  ctx.closePath();
  ctx.fillStyle = '#7a4a30';
  ctx.fill();
  // Mast and dawn-lit sail.
  const mastTop = base.y - 17 * s;
  ctx.strokeStyle = 'rgba(80,60,40,0.9)';
  ctx.lineWidth = clamp(0.4 * s, 1, 2.5);
  ctx.beginPath(); ctx.moveTo(base.x, base.y - hullH); ctx.lineTo(base.x, mastTop); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(base.x, mastTop);
  ctx.lineTo(base.x, base.y - hullH - 1);
  ctx.lineTo(base.x + hullW * 0.42, base.y - hullH - 1);
  ctx.closePath();
  ctx.fillStyle = 'rgba(250,240,220,0.96)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(base.x, mastTop + 2 * s);
  ctx.lineTo(base.x, base.y - hullH - 1);
  ctx.lineTo(base.x - hullW * 0.34, base.y - hullH - 1);
  ctx.closePath();
  ctx.fillStyle = 'rgba(238,214,178,0.92)';
  ctx.fill();
}

function drawLighthouse(ctx, cam, item, state) {
  const s = item.p.scale;
  const towerH = 34 * s, towerW = 7.5 * s;
  if (towerH < 4) return;
  const x = item.p.x, y = item.p.y;
  for (let band = 0; band < 4; band++) {
    const y0 = y - (band / 4) * towerH, y1 = y - ((band + 1) / 4) * towerH;
    const w0 = towerW * (1 - band * 0.09), w1 = towerW * (1 - (band + 1) * 0.09);
    ctx.beginPath();
    ctx.moveTo(x - w0 / 2, y0); ctx.lineTo(x + w0 / 2, y0);
    ctx.lineTo(x + w1 / 2, y1); ctx.lineTo(x - w1 / 2, y1);
    ctx.closePath();
    ctx.fillStyle = band % 2 === 0 ? '#f4ead6' : '#c8452c';
    ctx.fill();
  }
  // Lamp room + rotating beam.
  const lampY = y - towerH - 2.6 * s;
  ctx.fillStyle = '#2c3542';
  ctx.fillRect(x - towerW * 0.34, lampY - 2.4 * s, towerW * 0.68, 3.4 * s);
  ctx.beginPath();
  ctx.moveTo(x - towerW * 0.44, lampY - 2.4 * s);
  ctx.lineTo(x, lampY - 6.4 * s);
  ctx.lineTo(x + towerW * 0.44, lampY - 2.4 * s);
  ctx.closePath();
  ctx.fillStyle = '#8c3423';
  ctx.fill();
  const sweep = Math.sin(state.time * 0.55);
  const beamLen = 190 * s;
  const grad = ctx.createLinearGradient(x, lampY, x + sweep * beamLen, lampY + beamLen * 0.16);
  grad.addColorStop(0, 'rgba(255,226,160,0.55)');
  grad.addColorStop(1, 'rgba(255,226,160,0)');
  ctx.beginPath();
  ctx.moveTo(x, lampY);
  ctx.lineTo(x + sweep * beamLen, lampY + beamLen * 0.10);
  ctx.lineTo(x + sweep * beamLen, lampY + beamLen * 0.24);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.beginPath(); ctx.arc(x, lampY, clamp(1.8 * s, 1.5, 6), 0, Math.PI * 2);
  ctx.fillStyle = '#ffe9b0'; ctx.fill();
}

// Soft shadow blob on the surface below the aircraft: the landing cue.
function drawPlaneShadow(ctx, cam, state) {
  const p = state.plane;
  const groundZ = Math.max(heightAt(p.x, p.y), 0);
  const heightAbove = p.z - groundZ;
  if (heightAbove > 420) return;
  const pt = project(cam, p.x + heightAbove * 0.35, p.y - heightAbove * 0.12, groundZ + 0.5);
  if (!pt) return;
  const r = clamp(11 * pt.scale, 3, 90) * (1 + heightAbove / 260);
  ctx.beginPath();
  ctx.ellipse(pt.x, pt.y, r, r * 0.34, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(18,30,40,${clamp(0.34 - heightAbove / 1400, 0.05, 0.34)})`;
  ctx.fill();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
