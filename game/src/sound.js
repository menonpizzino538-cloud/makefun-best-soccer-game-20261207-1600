// Striker Showdown — tiny synthesised sounds with the Web Audio API.
// No audio files, no network: every sound is an oscillator shaped in code.
// Audio only starts after a user gesture, so headless renders stay silent.

export function createSound() {
  return { ctx: null, enabled: true };
}

function ensure(sound) {
  if (sound.ctx) return sound.ctx;
  try {
    const Ctor = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctor) return null;
    sound.ctx = new Ctor();
    return sound.ctx;
  } catch {
    return null;
  }
}

function tone(sound, frequency, duration, type, volume, when = 0) {
  const ctx = ensure(sound);
  if (!ctx || !sound.enabled) return;
  try {
    if (ctx.state === 'suspended') void ctx.resume();
    const start = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  } catch {
    // Sound is garnish: a failure here must never break the match.
  }
}

export function playKick(sound) {
  tone(sound, 180, 0.09, 'square', 0.12);
  tone(sound, 90, 0.12, 'sine', 0.18);
}

export function playWhistle(sound, long = false) {
  // A referee's whistle: two sharp blasts, or one long blast for full time.
  tone(sound, 2350, long ? 0.9 : 0.22, 'square', 0.07);
  if (!long) tone(sound, 2350, 0.22, 'square', 0.07, 0.3);
}

export function playGoal(sound) {
  // A little rising cheer: C, E, G, then a high C.
  const notes = [523, 659, 784, 1047];
  notes.forEach((freq, i) => tone(sound, freq, 0.16, 'triangle', 0.14, i * 0.11));
}

export function playClick(sound) {
  tone(sound, 660, 0.05, 'sine', 0.08);
}
