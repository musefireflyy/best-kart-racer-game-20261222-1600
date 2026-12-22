// audio.js — synthesised engine hum, countdown beeps, pickups and hits.
// No audio files: every sound is an oscillator, started on first input.
let ctx = null, engineOsc = null, engineGain = null, muted = false;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 620;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
  } catch { ctx = null; }
}
export function setEngine(speedRatio, boosting) {
  if (!ctx || !engineOsc) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(62 + speedRatio * 165 + (boosting ? 38 : 0), t, 0.06);
  engineGain.gain.setTargetAtTime(muted ? 0 : 0.028 + speedRatio * 0.03, t, 0.09);
}
export function toggleMute() { muted = !muted; if (muted) setEngine(0, false); return muted; }
export function isMuted() { return muted; }

function tone(freq, dur, type = 'sine', gain = 0.14, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}
export const sfx = {
  countBeep: () => tone(440, 0.16, 'square', 0.09),
  goBeep: () => tone(880, 0.42, 'square', 0.12),
  pickup: () => { tone(660, 0.1, 'triangle', 0.16); tone(990, 0.16, 'triangle', 0.16, null, 0.08); },
  boost: () => tone(240, 0.5, 'sawtooth', 0.10, 920),
  shield: () => tone(520, 0.3, 'sine', 0.14, 780),
  pop: () => tone(300, 0.18, 'square', 0.13, 90),
  spin: () => tone(700, 0.55, 'triangle', 0.15, 160),
  bump: () => tone(140, 0.14, 'square', 0.12, 80),
  lap: () => { tone(587, 0.14, 'triangle', 0.16); tone(880, 0.24, 'triangle', 0.16, null, 0.13); },
  finish: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, 'triangle', 0.16, null, i * 0.16)),
  drift: () => tone(180, 0.2, 'sawtooth', 0.035, 260),
};
