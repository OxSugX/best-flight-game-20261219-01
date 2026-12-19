// render-sky.js — dawn sky gradient, sun with glow, layered cloud banks,
// drifting cumulus puffs and distant birds. Palette warms as morning comes.

import { project, sunDirection } from './camera.js';
import { skyPalette } from './terrain.js';
import { hash2, clamp, lerp } from './random.js';

function rgba(rgb, a) { return `rgba(${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0},${a})`; }

export function renderSky(ctx, cam, state) {
  const { width: w, height: h } = cam;
  const pal = skyPalette(state.dayT);
  const horizonY = cam.cy + Math.tan(cam.pitch) * cam.focal;

  const grad = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, h * 0.4));
  grad.addColorStop(0, rgba(pal.zenith, 1));
  grad.addColorStop(0.45, rgba(pal.mid, 1));
  grad.addColorStop(0.82, rgba(pal.horizon, 1));
  grad.addColorStop(1, rgba(pal.fog, 1));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Sun: projected far point, big soft glow + bright disc + horizontal flare.
  const sun = sunDirection(state.dayT);
  const sunPoint = project(cam, cam.x + sun.x * 9000, cam.y + sun.y * 9000, cam.z + sun.z * 9000);
  if (sunPoint && sunPoint.y < h + 200) {
    const glow = ctx.createRadialGradient(sunPoint.x, sunPoint.y, 0, sunPoint.x, sunPoint.y, h * 0.85);
    glow.addColorStop(0, rgba(pal.sun, 0.85));
    glow.addColorStop(0.12, rgba(pal.sun, 0.42));
    glow.addColorStop(0.45, rgba(pal.horizon, 0.16));
    glow.addColorStop(1, rgba(pal.horizon, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(sunPoint.x, sunPoint.y, h * 0.045, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,244,214,0.98)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sunPoint.x, sunPoint.y, h * 0.075, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(pal.sun, 0.5);
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  renderCloudBanks(ctx, cam, state, pal, horizonY);
  renderCumulus(ctx, cam, state, pal);
  renderBirds(ctx, cam, state);
}

// Long dawn stratus bands near the horizon, warm underneath, cool on top.
function renderCloudBanks(ctx, cam, state, pal, horizonY) {
  const { width: w, height: h } = cam;
  for (let band = 0; band < 5; band++) {
    const baseY = horizonY - h * (0.035 + band * 0.055) - Math.sin(state.time * 0.01 + band) * 3;
    if (baseY < -40) continue;
    const warm = 1 - band / 5;
    ctx.beginPath();
    const segments = 26;
    for (let i = 0; i <= segments; i++) {
      const x = (i / segments) * w;
      const n = hash2(i + band * 40, band * 7, 31) * 0.6 + hash2(i * 2, band, 47) * 0.4;
      const y = baseY - n * h * 0.028 - Math.sin(i * 0.7 + band * 2.1) * 4;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let i = segments; i >= 0; i--) {
      const x = (i / segments) * w;
      const n = hash2(i + band * 40, band * 7, 31);
      ctx.lineTo(x, baseY + h * 0.016 + n * h * 0.01);
    }
    ctx.closePath();
    const top = [lerp(150, 235, warm), lerp(150, 190, warm), lerp(190, 175, warm)];
    ctx.fillStyle = rgba(top, 0.16 + warm * 0.20);
    ctx.fill();
  }
}

// Puffy cumulus scattered in a deterministic world grid at altitude.
function renderCumulus(ctx, cam, state, pal) {
  const cell = 1500;
  const cx = Math.floor(cam.x / cell), cy = Math.floor(cam.y / cell);
  const clouds = [];
  for (let gx = cx - 4; gx <= cx + 4; gx++) {
    for (let gy = cy - 4; gy <= cy + 4; gy++) {
      const r = hash2(gx, gy, 91);
      if (r < 0.62) continue;
      const x = (gx + hash2(gx, gy, 92)) * cell + state.time * 3.2; // slow drift
      const y = (gy + hash2(gx, gy, 93)) * cell;
      const z = 620 + hash2(gx, gy, 94) * 420;
      const p = project(cam, x, y, z);
      if (!p || p.depth > 9500 || p.x < -500 || p.x > cam.width + 500 || p.y < -300 || p.y > cam.height) continue;
      clouds.push({ p, size: (190 + r * 240) * p.scale, seed: gx * 31 + gy });
    }
  }
  clouds.sort((a, b) => b.p.depth - a.p.depth);
  for (const cloud of clouds) {
    const { p, size } = cloud;
    const fog = clamp(p.depth / 9500, 0, 0.75);
    for (let puff = 0; puff < 7; puff++) {
      const px = p.x + (hash2(cloud.seed, puff, 95) - 0.5) * size * 1.7;
      const py = p.y + (hash2(cloud.seed, puff, 96) - 0.5) * size * 0.42 - size * 0.08;
      const pr = size * (0.30 + hash2(cloud.seed, puff, 97) * 0.34);
      const g = ctx.createRadialGradient(px, py - pr * 0.35, pr * 0.1, px, py, pr);
      const lit = [lerp(255, pal.fog[0], fog), lerp(238, pal.fog[1], fog), lerp(226, pal.fog[2], fog)];
      const shade = [lerp(196, pal.fog[0], fog), lerp(178, pal.fog[1], fog), lerp(198, pal.fog[2], fog)];
      g.addColorStop(0, rgba(lit, 0.72));
      g.addColorStop(0.65, rgba(shade, 0.42));
      g.addColorStop(1, rgba(shade, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px, py, pr * 1.25, pr * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// A few dawn birds, tiny flapping chevrons on slow circles.
function renderBirds(ctx, cam, state) {
  ctx.strokeStyle = 'rgba(40,48,66,0.75)';
  ctx.lineWidth = 2;
  for (let flock = 0; flock < 3; flock++) {
    const cx = [700, -1500, 3200][flock], cy = [-900, 1600, 2400][flock];
    for (let i = 0; i < 5; i++) {
      const a = state.time * 0.05 + i * 0.55 + flock * 2;
      const x = cx + Math.cos(a) * (180 + i * 46);
      const y = cy + Math.sin(a) * (180 + i * 46);
      const p = project(cam, x, y, 190 + i * 14 + Math.sin(state.time + i) * 6);
      if (!p || p.depth > 2600) continue;
      const s = clamp(9 * p.scale, 2, 13);
      const flap = Math.sin(state.time * 7 + i * 1.7) * s * 0.45;
      ctx.beginPath();
      ctx.moveTo(p.x - s, p.y + flap);
      ctx.quadraticCurveTo(p.x - s * 0.3, p.y - s * 0.25, p.x, p.y);
      ctx.quadraticCurveTo(p.x + s * 0.3, p.y - s * 0.25, p.x + s, p.y + flap);
      ctx.stroke();
    }
  }
}
