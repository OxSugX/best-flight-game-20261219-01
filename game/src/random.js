// random.js — deterministic seeded randomness: a small PRNG, integer hashing
// for scatter placement, and smooth value noise for terrain detail.

export function makeRng(seed) {
  let a = seed >>> 0 || 1;
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Stable hash of integer grid coordinates -> [0,1). Used so trees, houses and
// sparkle stay put between frames without storing them.
export function hash2(ix, iy, salt = 0) {
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(salt | 0, 974634211);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smooth(t) { return t * t * (3 - 2 * t); }

// Bilinear value noise, one octave, cell size in metres.
export function valueNoise(x, y, cell, salt = 0) {
  const gx = x / cell, gy = y / cell;
  const ix = Math.floor(gx), iy = Math.floor(gy);
  const fx = smooth(gx - ix), fy = smooth(gy - iy);
  const a = hash2(ix, iy, salt), b = hash2(ix + 1, iy, salt);
  const c = hash2(ix, iy + 1, salt), d = hash2(ix + 1, iy + 1, salt);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; // 0..1
}

// Two-octave ridge noise centred on 0, roughly -1..1.
export function ridgeNoise(x, y) {
  const n = valueNoise(x, y, 620, 7) * 0.65 + valueNoise(x, y, 210, 13) * 0.35;
  return n * 2 - 1;
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const DEG = Math.PI / 180;

// Shortest signed difference between two headings, in radians.
export function angleDelta(a, b) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
