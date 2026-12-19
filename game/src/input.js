// input.js — keyboard and mouse flight controls. Held keys are read every
// physics step; one-shot keys (pause, camera, flaps...) fire callbacks.
//   W/S or Shift/Ctrl  throttle        ↑/↓  climb / descend
//   A/D or ←/→         bank            F    flaps      C  cockpit/chase
//   Space              brake           P    pause      M  mute    H help
// Mouse: hold and move from centre to bank and pitch.

export function makeInput(canvas, handlers) {
  const held = new Set();
  const input = {
    pitch: 0, roll: 0, throttleDelta: 0, brake: false,
    mouseActive: false, mouseX: 0, mouseY: 0,
  };

  const GAME_KEYS = new Set([
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
  ]);

  window.addEventListener('keydown', (e) => {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    handlers.onAnyKey?.(e.code);
    if (e.code === 'Enter') handlers.onEnter?.();
    if (e.code === 'KeyP' || e.code === 'Escape') handlers.onPause?.();
    if (e.code === 'KeyC') handlers.onCamera?.();
    if (e.code === 'KeyF') handlers.onFlaps?.();
    if (e.code === 'KeyM') handlers.onMute?.();
    if (e.code === 'KeyH') handlers.onHelp?.();
    if (e.code === 'KeyR') handlers.onRestart?.();
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (e) => {
    input.mouseActive = true;
    input.mouseX = e.clientX; input.mouseY = e.clientY;
    handlers.onAnyKey?.('Pointer');
  });
  window.addEventListener('pointermove', (e) => {
    if (!input.mouseActive) return;
    input.mouseX = e.clientX; input.mouseY = e.clientY;
  });
  window.addEventListener('pointerup', () => { input.mouseActive = false; });
  canvas.addEventListener('dblclick', () => handlers.onEnter?.());

  // Fold held keys + mouse into -1..1 control axes for this step.
  input.poll = (width, height) => {
    let pitch = 0, roll = 0, throttle = 0;
    if (held.has('ArrowUp')) pitch += 1;
    if (held.has('ArrowDown')) pitch -= 1;
    if (held.has('ArrowLeft') || held.has('KeyA')) roll -= 1;
    if (held.has('ArrowRight') || held.has('KeyD')) roll += 1;
    if (held.has('KeyW') || held.has('ShiftLeft') || held.has('ShiftRight')) throttle += 1;
    if (held.has('KeyS') || held.has('ControlLeft') || held.has('ControlRight')) throttle -= 1;
    if (input.mouseActive) {
      const mx = (input.mouseX / width - 0.5) * 2.4;
      const my = (0.5 - input.mouseY / height) * 2.4;
      roll += Math.max(-1, Math.min(1, mx));
      pitch += Math.max(-1, Math.min(1, my));
    }
    input.pitch = Math.max(-1, Math.min(1, pitch));
    input.roll = Math.max(-1, Math.min(1, roll));
    input.throttleDelta = throttle;
    input.brake = held.has('Space');
    return input;
  };
  return input;
}
