// Rift Outpost — tiny synthesised sound effects (no audio files).
export class Sound {
  constructor() { this.ctx = null; this.volume = 0.5; }

  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = this.volume;
    this.master.connect(this.ctx.destination);
    // low drone for atmosphere
    const o1 = this.ctx.createOscillator(), o2 = this.ctx.createOscillator(), g = this.ctx.createGain();
    o1.frequency.value = 43; o2.frequency.value = 43.7; o1.type = o2.type = 'sawtooth';
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160;
    g.gain.value = 0.05;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.master);
    o1.start(); o2.start();
  }

  noise(dur, freq, gain, type = 'bandpass') {
    if (!this.ctx) return;
    const c = this.ctx, n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = c.createGain(); g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(this.master); src.start();
  }

  tone(f0, f1, dur, gain, type = 'square') {
    if (!this.ctx) return;
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur);
  }

  shot() { this.noise(0.18, 1800, 0.9); this.tone(900, 120, 0.15, 0.25, 'sawtooth'); }
  hit() { this.tone(300, 80, 0.12, 0.3); }
  huskAlert() { this.tone(180, 60, 0.5, 0.25, 'sawtooth'); this.noise(0.4, 400, 0.3); }
  huskDie() { this.tone(220, 40, 0.8, 0.3, 'sawtooth'); }
  hurt() { this.noise(0.25, 300, 0.7, 'lowpass'); this.tone(140, 70, 0.2, 0.3); }
  step(crouch) { this.noise(0.06, crouch ? 500 : 900, crouch ? 0.08 : 0.18); }
  land() { this.noise(0.12, 250, 0.5, 'lowpass'); }
  jump() { this.noise(0.08, 700, 0.15); }
  rift() { this.tone(120, 900, 1.6, 0.25, 'triangle'); this.tone(80, 600, 1.8, 0.2, 'sawtooth'); }
}
