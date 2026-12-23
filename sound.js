const sounds = {
  shot: [415, 225],
  pickup: [740, 988],
  sale: [659, 880, 1175, 1568],
  build: [277, 415, 554, 831],
  start: [294, 220, 147],
  dawn: [440, 554, 659, 880],
  hit: [110, 61],
  volley: [523, 784, 1046],
  lost: [392, 330, 247, 147],
};
let context;
export let enabled = true;
export function unlock() {
  if (!enabled || !window.AudioContext) return;
  context ??= new AudioContext();
  if (context.state === 'suspended') context.resume();
}
export function toggle() {
  enabled = !enabled;
  if (enabled) {
    unlock();
    play('pickup');
  }
}
export function play(type) {
  if (!enabled || !context || !sounds[type]) return;
  const percussive = ['hit', 'shot'].includes(type);
  const step = percussive ? 0.032 : 0.088;
  sounds[type].forEach((freq, i) => {
    const start = context.currentTime + i * step;
    const wave = context.createOscillator();
    const env = context.createGain();
    wave.type = percussive ? 'triangle' : 'sine';
    wave.frequency.value = freq;
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(percussive ? 0.037 : 0.063, start + 0.011);
    env.gain.exponentialRampToValueAtTime(0.0001, start + step * 3.3);
    wave.connect(env).connect(context.destination);
    wave.start(start);
    wave.stop(start + step * 3.4);
  });
}
