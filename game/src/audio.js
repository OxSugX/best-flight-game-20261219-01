// audio.js — synthesized sound only, no assets: a puttering radial engine
// that follows throttle and rpm, slipstream wind that follows airspeed, and
// small chimes/thuds for rings, touchdowns and warnings. Starts on the first
// user gesture, as browsers require.

export function makeAudio() {
  let ctx = null, engineOsc = null, engineGain = null, engineFilter = null;
  let windSource = null, windGain = null, windFilter = null, master = null;
  let muted = false, stallBeepAt = 0;

  function ensureStarted() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);

    // Engine: two detuned saws through a low-pass, pitch from throttle.
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420; engineFilter.Q.value = 2;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 55;
    const sub = ctx.createOscillator(); sub.type = 'square'; sub.frequency.value = 28;
    const subGain = ctx.createGain(); subGain.gain.value = 0.5;
    engineOsc.connect(engineFilter); sub.connect(subGain); subGain.connect(engineFilter);
    engineFilter.connect(engineGain); engineGain.connect(master);
    engineOsc.start(); sub.start();
    engineOsc._sub = sub;

    // Wind: looping filtered noise.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; data[i] = last * 3.2; }
    windSource = ctx.createBufferSource(); windSource.buffer = buffer; windSource.loop = true;
    windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 600; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    windSource.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
    windSource.start();
  }

  function tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator(); const g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  return {
    ensureStarted,
    setMuted(value) { muted = value; if (master) master.gain.value = muted ? 0 : 0.9; },
    // Per-frame: engine note from throttle/speed, wind from airspeed.
    update(plane, flying) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const rpm = flying ? 0.25 + plane.throttle * 0.75 : 0;
      const freq = 48 + rpm * 92 + plane.speed * 0.22;
      engineOsc.frequency.setTargetAtTime(freq, t, 0.08);
      engineOsc._sub.frequency.setTargetAtTime(freq / 2, t, 0.08);
      engineFilter.frequency.setTargetAtTime(300 + rpm * 900, t, 0.1);
      engineGain.gain.setTargetAtTime(flying ? 0.028 + plane.throttle * 0.05 : 0, t, 0.12);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.11, plane.speed * 0.0016) : 0, t, 0.15);
      windFilter.frequency.setTargetAtTime(380 + plane.speed * 16, t, 0.15);
      if (flying && plane.stalled && t > stallBeepAt) {
        stallBeepAt = t + 0.55;
        tone(1180, 0.14, 'square', 0.045);
      }
    },
    ringChime(centre) {
      tone(880, 0.35, 'sine', 0.16);
      tone(1318, 0.45, 'sine', 0.14, null, 0.09);
      if (centre) tone(1760, 0.6, 'sine', 0.12, null, 0.18);
    },
    touchdownThud(hard) { tone(hard ? 70 : 95, 0.28, 'sine', hard ? 0.3 : 0.16, 42); },
    legComplete() { tone(659, 0.22, 'triangle', 0.14); tone(988, 0.34, 'triangle', 0.14, null, 0.12); },
    crashNoise() { tone(160, 0.7, 'sawtooth', 0.2, 38); tone(64, 0.9, 'sine', 0.3, 30); },
    click() { tone(740, 0.07, 'triangle', 0.08); },
  };
}
