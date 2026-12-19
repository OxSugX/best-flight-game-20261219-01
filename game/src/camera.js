// camera.js — chase/cockpit camera and the perspective projection every
// renderer shares. World: x east, y north, z up, metres. Heading 0 = north,
// clockwise. The camera trails the aircraft and never fights the pilot: it
// follows heading fully but only part of pitch and roll.

import { clamp, lerp, DEG } from './random.js';

export function makeCamera() {
  return {
    x: 0, y: -40, z: 30, heading: 0, pitch: 0, roll: 0,
    focal: 800, cx: 640, cy: 360, width: 1280, height: 720,
    right: [1, 0, 0], up: [0, 0, 1], forward: [0, 1, 0],
  };
}

// Position the camera for this frame from the aircraft state.
export function updateCamera(cam, plane, view, width, height, shake = 0) {
  cam.width = width; cam.height = height;
  cam.cx = width / 2; cam.cy = height * 0.47;
  cam.focal = height * 1.08;

  const h = plane.heading;
  const fwdX = Math.sin(h), fwdY = Math.cos(h);
  if (view === 'cockpit') {
    cam.x = plane.x + fwdX * 2.2;
    cam.y = plane.y + fwdY * 2.2;
    cam.z = plane.z + 1.7;
    cam.heading = h;
    cam.pitch = plane.pitch * 0.92;
    cam.roll = plane.roll * 0.9;
  } else {
    // Chase: 30 m behind, 8 m above, looking slightly down the flight path.
    const back = 31, up = 8.5;
    cam.x = plane.x - fwdX * back * Math.cos(plane.pitch);
    cam.y = plane.y - fwdY * back * Math.cos(plane.pitch);
    cam.z = plane.z - Math.sin(plane.pitch) * back + up;
    cam.heading = h;
    cam.pitch = plane.pitch * 0.55 - 0.055;
    cam.roll = plane.roll * 0.42;
  }
  if (shake > 0) {
    cam.z += Math.sin(performance.now() * 0.09) * shake;
    cam.x += Math.cos(performance.now() * 0.11) * shake * 0.6;
  }

  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const right = [Math.cos(h), -Math.sin(h), 0];
  const forward = [Math.sin(h) * cp, Math.cos(h) * cp, sp];
  let up = [
    right[1] * forward[2] - right[2] * forward[1],
    right[2] * forward[0] - right[0] * forward[2],
    right[0] * forward[1] - right[1] * forward[0],
  ];
  // Roll the view around the forward axis (partial, so the horizon stays kind).
  const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
  const rolledRight = [
    right[0] * cr + up[0] * sr,
    right[1] * cr + up[1] * sr,
    right[2] * cr + up[2] * sr,
  ];
  up = [
    up[0] * cr - right[0] * sr,
    up[1] * cr - right[1] * sr,
    up[2] * cr - right[2] * sr,
  ];
  cam.right = rolledRight; cam.up = up; cam.forward = forward;
  return cam;
}

// Project a world point. Returns {x, y, depth, scale} or null behind camera.
// scale converts metres at that depth to pixels.
export function project(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const depth = dx * cam.forward[0] + dy * cam.forward[1] + dz * cam.forward[2];
  if (depth < 2) return null;
  const rx = dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2];
  const uy = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
  return {
    x: cam.cx + (rx / depth) * cam.focal,
    y: cam.cy - (uy / depth) * cam.focal,
    depth,
    scale: cam.focal / depth,
  };
}

// Screen direction (radians) a world heading points, for arrows and labels.
export function headingOnScreen(cam, headingRad) {
  const px = cam.x + Math.sin(headingRad) * 500;
  const py = cam.y + Math.cos(headingRad) * 500;
  const p = project(cam, px, py, cam.z);
  if (!p) return null;
  return Math.atan2(p.y - cam.cy, p.x - cam.cx);
}

// Sun direction for shading: low in the east at dawn, climbing with t.
export function sunDirection(t) {
  const az = (78 - t * 26) * DEG;      // east, swinging south-east
  const el = (7 + t * 26) * DEG;
  return {
    x: Math.sin(az) * Math.cos(el),
    y: Math.cos(az) * Math.cos(el),
    z: Math.sin(el),
    azimuth: az, elevation: el,
  };
}

export { clamp, lerp };
