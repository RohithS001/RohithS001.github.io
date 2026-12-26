// Small synthesised sounds. Browsers only allow audio after a tap, so unlock() runs from a button.
let ctx, out, muted = false;

export function unlock() {
  try {
    ctx ??= new AudioContext();
    if (!out) { out = ctx.createGain(); out.connect(ctx.destination); }
    ctx.resume();
  } catch { /* the game works without sound */ }
}
export function setMuted(m) { muted = m; if (out) out.gain.value = m ? 0 : 1; }

function tone(type, from, to, at, length, volume) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + length);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(volume, t + Math.min(0.08, length / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  o.connect(g).connect(out); o.start(t); o.stop(t + length + 0.05);
}
function noise(type, from, to, at, length, volume, q = 1) {
  const n = Math.ceil(ctx.sampleRate * length), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + at;
  s.buffer = b; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + length);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(volume, t + length * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  s.connect(f).connect(g).connect(out); s.start(t);
}

const SOUNDS = {
  dice: () => { for (let i = 0; i < 6; i++) noise('bandpass', 1900, 900, i * 0.09, 0.06, 0.5, 3); },
  step: () => noise('lowpass', 500, 120, 0, 0.12, 0.5),
  snake: () => { noise('highpass', 3500, 6500, 0, 1.6, 0.35); noise('highpass', 5000, 4000, 1.5, 1, 0.2); },
  dino: () => { tone('sawtooth', 130, 42, 0, 1.7, 0.3); tone('square', 87, 31, 0.05, 1.8, 0.2); noise('lowpass', 1100, 180, 0, 1.8, 0.9, 4); },
  ladder: () => [392, 494, 587, 784, 988].forEach((f, i) => tone('triangle', f, f * 1.01, i * 0.11, 0.35, 0.28)),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone('triangle', f, f, i * 0.16, 0.5, 0.3)),
};
export function play(name) {
  if (ctx && !muted) try { SOUNDS[name](); } catch { /* ignore */ }
}
