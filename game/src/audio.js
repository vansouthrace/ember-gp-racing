// Ember GP — sound, synthesized with WebAudio: no audio files, no network.
// Engine hum (pitch follows speed), tyre scrub off-track or drifting, and
// countdown beeps. Everything is guarded: silence is fine, a crash is not.
let ctx = null;
let engineOsc = null;
let engineGain = null;
let noiseSrc = null;
let noiseGain = null;
let started = false;

function ensureContext() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    // Engine: two detuned saws through a low-pass, quiet on purpose.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    const engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'sawtooth';
    engineOsc2.frequency.value = 83;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter);
    engineOsc2.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    engineOsc2.start();
    engineOsc._twin = engineOsc2;
    // Tyre noise: looped white-noise buffer through a band-pass.
    const len = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = buffer;
    noiseSrc.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    band.Q.value = 0.8;
    noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;
    noiseSrc.connect(band);
    band.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noiseSrc.start();
  } catch {
    ctx = null;
  }
  return ctx;
}

// Call on the first user gesture; browsers block audio before one.
export function startAudio() {
  if (started) return;
  started = true;
  const c = ensureContext();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

export function setEngine(speedRatio, boosting, offTrack) {
  if (!ctx || !engineOsc || !engineGain) return;
  const t = ctx.currentTime;
  const freq = 52 + speedRatio * 165 + (boosting ? 28 : 0);
  engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
  engineOsc._twin.frequency.setTargetAtTime(freq * 1.494, t, 0.06);
  engineGain.gain.setTargetAtTime(0.028 + speedRatio * 0.05, t, 0.1);
  const scrub = offTrack ? 0.05 : 0;
  if (noiseGain) noiseGain.gain.setTargetAtTime(scrub, t, 0.12);
}

export function silenceEngine() {
  if (!ctx || !engineGain) return;
  engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
  if (noiseGain) noiseGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
}

export function beep(final = false) {
  const c = ensureContext();
  if (!c) return;
  if (c.state === 'suspended') c.resume().catch(() => {});
  try {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.value = final ? 880 : 440;
    gain.gain.setValueAtTime(0.16, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + (final ? 0.5 : 0.18));
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + (final ? 0.5 : 0.2));
  } catch {
    // Sound is garnish; never let it break the game.
  }
}
