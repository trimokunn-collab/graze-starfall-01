// audio.js — every sound is synthesized with WebAudio; the game ships no audio files.
// The context starts on the first user gesture (browser autoplay rules); M toggles mute.

let ctx = null;
let master = null;
let noiseBuffer = null;
let muted = false;
let lastShootAt = 0;
let lastGrazeAt = 0;

/** Create the AudioContext on first use; safe to call from any gesture handler. */
export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  const len = ctx.sampleRate * 0.5;
  noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

function tone(freqFrom, freqTo, seconds, type, volume, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqFrom, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), t + seconds);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + seconds + 0.02);
}

function noiseBurst(seconds, volume, cutoffFrom, cutoffTo) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoffFrom, t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, cutoffTo), t + seconds);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  src.connect(filter).connect(gain).connect(master);
  src.start(t);
  src.stop(t + seconds + 0.02);
}

/** Twin-cannon blip, throttled so autofire does not turn into a buzzsaw. */
export function sfxShoot(nowMs) {
  if (nowMs - lastShootAt < 90) return;
  lastShootAt = nowMs;
  tone(920, 380, 0.07, 'square', 0.05);
}

/** Enemy death: short filtered noise pop, bigger for bigger ships. */
export function sfxExplosion(size = 1) {
  noiseBurst(0.16 + size * 0.08, 0.16 + size * 0.06, 2600, 220);
  tone(220, 40, 0.18 + size * 0.05, 'triangle', 0.12);
}

/** The graze tick: a bright ping that climbs as the multiplier grows. */
export function sfxGraze(multiplier, nowMs) {
  if (nowMs - lastGrazeAt < 40) return;
  lastGrazeAt = nowMs;
  tone(1500 + multiplier * 160, 2100 + multiplier * 160, 0.05, 'sine', 0.09);
}

/** Player ship lost: heavy boom and a falling alarm tone. */
export function sfxPlayerDown() {
  noiseBurst(0.55, 0.4, 3200, 90);
  tone(520, 55, 0.5, 'sawtooth', 0.16);
}

/** Three rising notes when a new wave rolls in. */
export function sfxWaveStart() {
  tone(440, 440, 0.09, 'square', 0.08);
  tone(660, 660, 0.09, 'square', 0.08, 0.1);
  tone(880, 880, 0.14, 'square', 0.09, 0.2);
}

/** Extra ship earned: quick major arpeggio. */
export function sfxExtraLife() {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.1, 'square', 0.08, i * 0.07));
}

/** Game over: slow descending line. */
export function sfxGameOver() {
  [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.97, 0.22, 'triangle', 0.14, i * 0.2));
}
