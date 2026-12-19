// render-aircraft.js — the mail plane herself: a cream-and-red high-wing
// bush plane drawn from behind in chase view (banking, pitching, prop blur,
// nav lights, pilot under glass), and the nose, cowl and glareshield you see
// from the cockpit. All shapes, no images.

import { clamp } from './random.js';

const CREAM = '#f6ead2';
const CREAM_SHADE = '#e2d0ac';
const RED = '#c8452c';
const RED_DARK = '#9c3420';
const TEAL = '#177e7a';
const INK = '#22303e';

// Chase view: aircraft centred low in frame, rolled with the bank.
export function renderAircraftChase(ctx, cam, state) {
  const p = state.plane;
  const w = cam.width, h = cam.height;
  const u = Math.min(w / 1280, h / 720);       // unit scale
  const cx = w / 2;
  const cy = h * 0.635 - p.pitch * h * 0.10 + (p.onGround ? h * 0.015 : 0);
  const buffetX = p.buffet > 0 ? Math.sin(state.time * 47) * p.buffet * 3.2 : 0;
  const buffetY = p.buffet > 0 ? Math.cos(state.time * 53) * p.buffet * 2.4 : 0;

  ctx.save();
  ctx.translate(cx + buffetX, cy + buffetY);
  ctx.rotate(p.roll * 0.88);
  ctx.scale(u, u);

  const propSpeed = 6 + p.throttle * 46 + p.speed * 0.25;
  drawPropBlur(ctx, state, propSpeed, p.throttle);
  drawWing(ctx, p, state);
  drawFuselage(ctx, p, state);
  drawTail(ctx, p);
  drawGear(ctx, p);
  ctx.restore();
}

function drawPropBlur(ctx, state, propSpeed, throttle) {
  // The disc is ahead of the nose; from behind its rim shows around the cowl.
  const spin = state.time * propSpeed;
  ctx.save();
  ctx.translate(0, -34);
  ctx.beginPath();
  ctx.ellipse(0, 0, 118, 104, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(40,44,52,${0.03 + throttle * 0.03})`;
  ctx.fill();
  ctx.strokeStyle = `rgba(52,56,64,${0.10 + throttle * 0.09})`;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(0, 0, 118, 104, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Two blade ghosts sweeping the disc.
  for (const off of [0, Math.PI]) {
    const a = spin + off;
    ctx.strokeStyle = 'rgba(36,38,44,0.34)';
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 16, Math.sin(a) * 14);
    ctx.lineTo(Math.cos(a) * 112, Math.sin(a) * 99);
    ctx.stroke();
    // Painted blade tips.
    ctx.strokeStyle = 'rgba(246,234,210,0.65)';
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 94, Math.sin(a) * 83);
    ctx.lineTo(Math.cos(a) * 112, Math.sin(a) * 99);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWing(ctx, p, state) {
  const span = 238;                 // half-span in plane units
  const dihedral = 17;
  const aileron = clamp(p.roll * 26, -15, 15);
  for (const side of [-1, 1]) {
    const tipX = side * span, tipY = -dihedral - 26;
    const rootX = side * 34, rootY = -34;
    // Main wing panel, cream top with red tip and teal cheatline.
    ctx.beginPath();
    ctx.moveTo(rootX, rootY + 15);
    ctx.lineTo(tipX, tipY + 13);
    ctx.quadraticCurveTo(tipX + side * 9, tipY + 4, tipX, tipY - 7);
    ctx.lineTo(rootX, rootY - 13);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, rootY - 14, 0, rootY + 16);
    grad.addColorStop(0, '#fdf4de');
    grad.addColorStop(0.55, CREAM);
    grad.addColorStop(1, CREAM_SHADE);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,96,64,0.55)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Red tip cap.
    ctx.beginPath();
    ctx.moveTo(side * (span - 46), tipY + 15.5);
    ctx.lineTo(tipX, tipY + 13);
    ctx.quadraticCurveTo(tipX + side * 9, tipY + 4, tipX, tipY - 7);
    ctx.lineTo(side * (span - 46), tipY - 4.5);
    ctx.closePath();
    ctx.fillStyle = RED;
    ctx.fill();
    // Cheatline + rib lines.
    ctx.beginPath();
    ctx.moveTo(rootX, rootY + 5);
    ctx.lineTo(tipX - side * 4, tipY + 6);
    ctx.strokeStyle = TEAL;
    ctx.lineWidth = 4.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(150,124,84,0.4)';
    ctx.lineWidth = 1.2;
    for (let rib = 1; rib <= 6; rib++) {
      const t = rib / 7;
      const x = rootX + (tipX - rootX) * t;
      const yTop = (rootY - 13) + (tipY - 7 - (rootY - 13)) * t;
      const yBot = (rootY + 15) + (tipY + 13 - (rootY + 15)) * t;
      ctx.beginPath(); ctx.moveTo(x, yTop + 2); ctx.lineTo(x, yBot - 2); ctx.stroke();
    }
    // Aileron, deflected with the bank.
    const ax0 = side * 148, ax1 = side * 228;
    const ay = -40 + (side > 0 ? aileron : -aileron) * 0.55;
    ctx.beginPath();
    ctx.moveTo(ax0, -31);
    ctx.lineTo(ax1, ay + 8);
    ctx.lineTo(ax1, ay + 16);
    ctx.lineTo(ax0, -22);
    ctx.closePath();
    ctx.fillStyle = CREAM_SHADE;
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,96,64,0.6)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    // Flap near the root, drooped when selected.
    const flapDrop = p.flaps ? 13 : 2;
    ctx.beginPath();
    ctx.moveTo(side * 40, -20);
    ctx.lineTo(side * 142, -30);
    ctx.lineTo(side * 142, -30 + flapDrop);
    ctx.lineTo(side * 40, -20 + flapDrop);
    ctx.closePath();
    ctx.fillStyle = p.flaps ? '#d8c294' : CREAM_SHADE;
    ctx.fill();
    ctx.stroke();
    // Wing strut down to the fuselage.
    ctx.strokeStyle = RED_DARK;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(side * 118, -34);
    ctx.lineTo(side * 26, 34);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(side * 118, -36);
    ctx.lineTo(side * 26, 32);
    ctx.stroke();
    // Nav light: red port, green starboard, strobe flash.
    const strobe = (state.time % 1.1) < 0.07;
    ctx.beginPath();
    ctx.arc(tipX + side * 3, tipY + 3, strobe ? 7 : 4.4, 0, Math.PI * 2);
    ctx.fillStyle = side < 0 ? 'rgba(255,70,60,0.95)' : 'rgba(70,255,150,0.95)';
    ctx.fill();
    if (strobe) {
      ctx.beginPath();
      ctx.arc(tipX + side * 3, tipY + 3, 15, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fill();
    }
  }
}

function drawTail(ctx, p) {
  // Tailplane.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 14, 66);
    ctx.lineTo(side * 96, 52);
    ctx.quadraticCurveTo(side * 104, 58, side * 96, 68);
    ctx.lineTo(side * 14, 82);
    ctx.closePath();
    ctx.fillStyle = CREAM;
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,96,64,0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * 62, 59);
    ctx.lineTo(side * 96, 52);
    ctx.quadraticCurveTo(side * 104, 58, side * 96, 68);
    ctx.lineTo(side * 62, 73);
    ctx.closePath();
    ctx.fillStyle = RED;
    ctx.fill();
  }
  // Fin with the Sinar Post sun roundel, nearest the viewer so it overlays
  // the rear fuselage.
  ctx.beginPath();
  ctx.moveTo(-13, 92);
  ctx.quadraticCurveTo(-16, 22, -2, -4);
  ctx.quadraticCurveTo(16, 12, 17, 92);
  ctx.closePath();
  const grad = ctx.createLinearGradient(-14, 0, 18, 0);
  grad.addColorStop(0, RED_DARK);
  grad.addColorStop(0.5, RED);
  grad.addColorStop(1, '#d8553a');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(110,40,24,0.7)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Sun roundel: gold disc, cream rays.
  ctx.save();
  ctx.translate(1, 38);
  ctx.strokeStyle = 'rgba(246,234,210,0.9)';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
    ctx.lineTo(Math.cos(a) * 15, Math.sin(a) * 15);
    ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#ffb84d'; ctx.fill();
  ctx.restore();
  ctx.font = '700 9.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(246,234,210,0.92)';
  ctx.fillText('PK-SNR', 1, 74);
  // Rudder hinge line, deflected a touch in turns.
  ctx.beginPath();
  ctx.moveTo(12, 20);
  ctx.lineTo(14 + clamp(p.roll * 9, -6, 6), 88);
  ctx.strokeStyle = 'rgba(110,40,24,0.65)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function drawFuselage(ctx, p, state) {
  // Body: tapered teardrop from cowl (top) to tail (bottom of frame).
  ctx.beginPath();
  ctx.moveTo(0, -72);
  ctx.bezierCurveTo(38, -70, 46, -38, 44, 2);
  ctx.bezierCurveTo(42, 44, 30, 78, 12, 96);
  ctx.lineTo(-12, 96);
  ctx.bezierCurveTo(-30, 78, -42, 44, -44, 2);
  ctx.bezierCurveTo(-46, -38, -38, -70, 0, -72);
  ctx.closePath();
  const grad = ctx.createLinearGradient(-46, 0, 46, 0);
  grad.addColorStop(0, CREAM_SHADE);
  grad.addColorStop(0.32, CREAM);
  grad.addColorStop(0.55, '#fdf6e2');
  grad.addColorStop(0.8, CREAM);
  grad.addColorStop(1, '#d9c69c');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,96,64,0.6)';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Cheatlines sweeping back.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 40, -30);
    ctx.bezierCurveTo(side * 43, 10, side * 34, 52, side * 15, 88);
    ctx.strokeStyle = TEAL;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * 36, -28);
    ctx.bezierCurveTo(side * 39, 10, side * 30, 50, side * 13, 84);
    ctx.strokeStyle = RED;
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }

  // Cowl front + spinner hint above the cabin line.
  ctx.beginPath();
  ctx.ellipse(0, -64, 27, 15, 0, 0, Math.PI * 2);
  ctx.fillStyle = RED;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -67, 18, 9, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#d8553a';
  ctx.fill();

  // Cabin glass with the pilot inside, lit warm by the panel.
  ctx.beginPath();
  ctx.moveTo(-31, -46);
  ctx.quadraticCurveTo(0, -60, 31, -46);
  ctx.quadraticCurveTo(36, -14, 28, 8);
  ctx.quadraticCurveTo(0, 17, -28, 8);
  ctx.quadraticCurveTo(-36, -14, -31, -46);
  ctx.closePath();
  const glass = ctx.createLinearGradient(0, -58, 0, 14);
  glass.addColorStop(0, 'rgba(150,205,225,0.92)');
  glass.addColorStop(0.45, 'rgba(74,116,140,0.94)');
  glass.addColorStop(1, 'rgba(46,72,92,0.96)');
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,70,48,0.85)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // Pilot: head, headset, shoulders — head turns a little into the bank.
  const headX = clamp(p.roll * 9, -7, 7);
  ctx.beginPath();
  ctx.ellipse(headX, 4, 17, 13, 0, Math.PI, Math.PI * 2);
  ctx.fillStyle = '#37505e';
  ctx.fill();
  ctx.beginPath(); ctx.arc(headX, -13, 11.5, 0, Math.PI * 2);
  ctx.fillStyle = '#c98d64'; ctx.fill();
  ctx.beginPath(); ctx.arc(headX, -17, 11.5, Math.PI * 1.02, Math.PI * 1.98);
  ctx.lineTo(headX + 11, -13); ctx.lineTo(headX - 11, -13); ctx.closePath();
  ctx.fillStyle = '#5a4030'; ctx.fill();   // hair / cap
  ctx.strokeStyle = '#22303e';
  ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.arc(headX, -13, 12.6, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
  ctx.fillStyle = '#22303e';
  ctx.beginPath(); ctx.ellipse(headX - 12.4, -11, 3.4, 5.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(headX + 12.4, -11, 3.4, 5.4, 0, 0, Math.PI * 2); ctx.fill();
  // Instrument glow spilling up from the panel.
  const glow = ctx.createRadialGradient(0, 14, 2, 0, 14, 34);
  glow.addColorStop(0, 'rgba(255,196,110,0.5)');
  glow.addColorStop(1, 'rgba(255,196,110,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-34, -20, 68, 38);
  // Glass highlight streak.
  ctx.beginPath();
  ctx.moveTo(-24, -44);
  ctx.quadraticCurveTo(-8, -52, 6, -50);
  ctx.lineTo(-12, -8);
  ctx.quadraticCurveTo(-22, -24, -24, -44);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fill();
  // Window frames.
  ctx.strokeStyle = 'rgba(90,70,48,0.8)';
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(0, -55); ctx.lineTo(0, 13); ctx.stroke();

  // Mail door outlines either side of the fin, lettered for the post run.
  ctx.strokeStyle = 'rgba(120,96,64,0.55)';
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, -40, 34, 24, 36, 6);
  ctx.stroke();
  roundRectPath(ctx, 16, 34, 24, 36, 6);
  ctx.stroke();
  ctx.font = '800 10.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(34,48,62,0.8)';
  ctx.save();
  ctx.translate(-28, 52); ctx.rotate(-Math.PI / 2);
  ctx.fillText('SINAR', 0, 3.5);
  ctx.restore();
  ctx.save();
  ctx.translate(28, 52); ctx.rotate(Math.PI / 2);
  ctx.fillText('POST', 0, 3.5);
  ctx.restore();
  // Red anti-collision beacon on the spine, pulsing.
  const beacon = 0.45 + 0.55 * Math.max(0, Math.sin(state.time * 4.4));
  ctx.beginPath(); ctx.arc(0, -6, 4.6, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(255,64,48,${beacon})`;
  ctx.fill();
  ctx.beginPath(); ctx.arc(0, -6, 11, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(255,64,48,${beacon * 0.22})`;
  ctx.fill();
  // Exhaust stub with a faint heat shimmer trail at high throttle.
  if (p.throttle > 0.55 && !p.onGround) {
    ctx.strokeStyle = 'rgba(120,120,128,0.20)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(30, 6);
    ctx.quadraticCurveTo(38, 34, 34 + Math.sin(state.time * 9) * 3, 66);
    ctx.stroke();
  }
}

function drawGear(ctx, p) {
  for (const side of [-1, 1]) {
    // Spring legs.
    ctx.strokeStyle = '#4a4238';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(side * 24, 42);
    ctx.lineTo(side * 52, 92);
    ctx.stroke();
    ctx.strokeStyle = RED_DARK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(side * 16, 66);
    ctx.lineTo(side * 52, 92);
    ctx.stroke();
    // Wheel with cream hub and tread.
    ctx.save();
    ctx.translate(side * 54, 102);
    ctx.beginPath(); ctx.ellipse(0, 0, 13, 17, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#26282c'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, 0, 6.4, 8.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = CREAM; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
    ctx.fillStyle = RED; ctx.fill();
    ctx.restore();
    // Wheel spat fairing top.
    ctx.beginPath();
    ctx.ellipse(side * 54, 90, 14, 8, 0, Math.PI, Math.PI * 2);
    ctx.fillStyle = RED;
    ctx.fill();
  }
  // Tailwheel.
  ctx.strokeStyle = '#4a4238';
  ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(0, 92); ctx.lineTo(0, 106); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, 110, 5, 7, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#26282c'; ctx.fill();
}

// Cockpit view furniture: cowl, prop disc, windshield pillars, glareshield.
// The lit instrument panel itself is drawn by hud.js.
export function renderCockpitFrame(ctx, cam, state) {
  const p = state.plane;
  const w = cam.width, h = cam.height;
  const u = Math.min(w / 1280, h / 720);
  const buffetY = p.buffet > 0 ? Math.cos(state.time * 53) * p.buffet * 3 : 0;

  ctx.save();
  ctx.translate(w / 2, h + buffetY);
  ctx.rotate(p.roll * 0.06);
  ctx.scale(u, u);

  // Prop disc ahead of the cowl.
  const spin = state.time * (8 + p.throttle * 52);
  ctx.save();
  ctx.translate(0, -318);
  ctx.beginPath(); ctx.ellipse(0, 0, 252, 208, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(40,44,52,${0.025 + p.throttle * 0.025})`;
  ctx.fill();
  ctx.strokeStyle = `rgba(52,56,64,${0.08 + p.throttle * 0.07})`;
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.ellipse(0, 0, 252, 208, 0, 0, Math.PI * 2); ctx.stroke();
  for (const off of [0, Math.PI]) {
    const a = spin + off;
    ctx.strokeStyle = 'rgba(36,38,44,0.20)';
    ctx.lineWidth = 22; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 30, Math.sin(a) * 25);
    ctx.lineTo(Math.cos(a) * 242, Math.sin(a) * 200);
    ctx.stroke();
  }
  ctx.restore();

  // Engine cowl sweeping down to the panel.
  ctx.beginPath();
  ctx.moveTo(-330, 0);
  ctx.bezierCurveTo(-300, -170, -190, -288, -84, -314);
  ctx.quadraticCurveTo(0, -330, 84, -314);
  ctx.bezierCurveTo(190, -288, 300, -170, 330, 0);
  ctx.closePath();
  const cowl = ctx.createLinearGradient(-330, 0, 330, 0);
  cowl.addColorStop(0, RED_DARK);
  cowl.addColorStop(0.5, '#d8553a');
  cowl.addColorStop(1, RED_DARK);
  ctx.fillStyle = cowl;
  ctx.fill();
  // Cowl top highlight + fastener line.
  ctx.beginPath();
  ctx.moveTo(-210, -248);
  ctx.quadraticCurveTo(0, -316, 210, -248);
  ctx.strokeStyle = 'rgba(255,220,190,0.5)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = 'rgba(90,30,18,0.75)';
  for (let i = -6; i <= 6; i++) {
    ctx.beginPath();
    ctx.arc(i * 34, -272 + Math.abs(i) * 4.6, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Spinner.
  ctx.beginPath(); ctx.ellipse(0, -318, 21, 17, 0, 0, Math.PI * 2);
  ctx.fillStyle = CREAM; ctx.fill();
  ctx.beginPath(); ctx.ellipse(-6, -324, 8, 5, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();

  // Windshield pillars.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 640, 0);
    ctx.lineTo(side * 508, -560);
    ctx.lineTo(side * 478, -560);
    ctx.lineTo(side * 592, 0);
    ctx.closePath();
    ctx.fillStyle = '#33404e';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(side * 592, 0);
    ctx.lineTo(side * 478, -560);
    ctx.strokeStyle = 'rgba(246,234,210,0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  // Centre post.
  ctx.fillStyle = 'rgba(51,64,78,0.92)';
  ctx.fillRect(-5, -560, 10, 320);
  ctx.restore();
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
