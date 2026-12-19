// terrain.js — the archipelago itself: height at any point (seeded island
// humps flattened at the airfields), surface classification for colour, and
// runway geometry helpers shared by physics and rendering.

import { ISLANDS, AIRFIELDS } from './config.js';
import { ridgeNoise, clamp, lerp, DEG } from './random.js';

// Local coordinates of a point in an airfield's frame: along the runway
// (positive past the far threshold) and across it.
export function fieldLocal(field, x, y) {
  const h = field.headingDeg * DEG;
  const dx = x - field.x, dy = y - field.y;
  return {
    along: dx * Math.sin(h) + dy * Math.cos(h),
    across: dx * Math.cos(h) - dy * Math.sin(h),
  };
}

// Which airfield's paved surface (if any) is under this point, with margin.
export function runwayAt(x, y, margin = 0) {
  for (const field of AIRFIELDS) {
    const { along, across } = fieldLocal(field, x, y);
    if (Math.abs(along) <= field.length / 2 + margin && Math.abs(across) <= field.width / 2 + margin) {
      return { field, along, across };
    }
  }
  return null;
}

// Raw island height before airfield flattening. Negative means sea floor.
function islandHeight(x, y) {
  let h = -26;
  for (const isle of ISLANDS) {
    const dx = x - isle.x, dy = y - isle.y;
    const d2 = dx * dx + dy * dy;
    const reach = isle.r * 2.1;
    if (d2 > reach * reach) continue;
    const t = Math.sqrt(d2) / isle.r;
    // Smooth dome with a reef shelf: steep near shore, gentle inland.
    let dome = Math.exp(-t * t * 1.55);
    dome = Math.pow(dome, 1.25);
    let v = isle.peak * dome - 14 * Math.exp(-t * t * 0.32);
    if (v > 2) v += ridgeNoise(x + isle.x * 0.01, y) * isle.peak * 0.16 * isle.rough * Math.min(1, v / 60);
    if (v > h) h = v;
  }
  return h;
}

// Terrain height in metres above sea level. Airfield pads are blended flat
// so strips sit in a cleared bowl on their island.
export function heightAt(x, y) {
  let h = islandHeight(x, y);
  for (const field of AIRFIELDS) {
    const { along, across } = fieldLocal(field, x, y);
    const ex = Math.abs(along) / (field.length * 0.78);
    const ey = Math.abs(across) / 255;
    const e = Math.sqrt(ex * ex + ey * ey);
    if (e < 1.6) {
      const blend = clamp((1.6 - e) / 0.9, 0, 1);
      const smoothBlend = blend * blend * (3 - 2 * blend);
      h = lerp(h, field.elevation, smoothBlend);
    }
    // Cleared approach corridor along the runway axis: terrain is graded to
    // a gentle ramp so finals are not blocked by the island's shoulder.
    const absAlong = Math.abs(along), absAcross = Math.abs(across);
    if (absAlong < 2200 && absAcross < 360) {
      const ramp = field.elevation + Math.max(0, absAlong - field.length / 2) * 0.035;
      const acrossBlend = clamp((360 - absAcross) / 190, 0, 1);
      const alongBlend = clamp((2200 - absAlong) / 700, 0, 1);
      const blend = Math.min(acrossBlend, alongBlend);
      const smoothBlend = blend * blend * (3 - 2 * blend);
      if (h > ramp) h = lerp(h, ramp, smoothBlend);
    }
  }
  return h;
}

// Surface kind + base colour for a terrain quad, by height and a noise tint
// so fields, jungle and reef shallows read as different places.
export function surfaceColour(height, x, y, tint) {
  if (height < 4.5) {
    // Water and shore as one continuous ramp: deep sea -> reef -> lagoon -> sand.
    const stops = [
      [-26, [14, 76, 100]], [-9, [18, 94, 114]], [-3.5, [30, 128, 136]],
      [-0.8, [58, 162, 156]], [1.4, [98, 188, 172]], [3.2, [198, 184, 142]], [4.5, [230, 206, 158]],
    ];
    for (let i = 1; i < stops.length; i++) {
      if (height <= stops[i][0]) {
        const [h0, c0] = stops[i - 1];
        const [h1, c1] = stops[i];
        const base = mix(c0, c1, clamp((height - h0) / (h1 - h0), 0, 1));
        const vary = 0.94 + tint * 0.12;
        return [base[0] * vary, base[1] * vary, base[2] * vary];
      }
    }
  }
  if (height < 26) return mix([112, 172, 88], [140, 186, 92], tint);   // coastal fields
  if (height < 85) return mix([52, 128, 72], [84, 152, 76], tint);     // jungle
  if (height < 170) return mix([66, 118, 70], [104, 132, 82], tint);   // high jungle
  if (height < 260) return mix([116, 108, 88], [140, 126, 100], tint); // volcanic rock
  return mix([168, 152, 128], [196, 178, 150], tint);                  // bare summit
}

function mix(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

// Apply dawn sun shading + distance fog to an [r,g,b] triple.
export function shadeAndFog(rgb, sunAmount, fogAmount, fogRgb) {
  const s = 0.62 + 0.55 * clamp(sunAmount, 0, 1);
  const warm = 1 + 0.10 * clamp(sunAmount, 0, 1);
  let r = rgb[0] * s * warm, g = rgb[1] * s, b = rgb[2] * s * 0.96;
  const f = clamp(fogAmount, 0, 1);
  r = lerp(r, fogRgb[0], f); g = lerp(g, fogRgb[1], f); b = lerp(b, fogRgb[2], f);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// Dawn palette that warms/cools as the morning progresses (t: 0 dawn, 1 mid-morning).
export function skyPalette(t) {
  const m = (a, b) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  return {
    zenith: m([38, 64, 112], [52, 104, 168]),
    mid: m([112, 128, 178], [110, 164, 214]),
    horizon: m([252, 178, 116], [214, 226, 238]),
    fog: m([238, 186, 140], [196, 218, 234]),
    sun: m([255, 196, 120], [255, 236, 196]),
  };
}
