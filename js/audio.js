// Rift Outpost — tiny synthesised sound effects (no audio files).
export class Sound {
  constructor() { this.ctx = null; this.volume = 0.5; }

  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.out = c.createGain(); this.out.gain.value = this.volume;
    // everything passes through this filter: wide open in air, closed right down under water
    this.muffle = c.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 20000;
    this.out.connect(this.muffle); this.muffle.connect(c.destination);
    // every effect plays into `master`; three feedback delays behind it give the echo of a
    // stone vault, each bounce a little duller than the last
    this.master = c.createGain(); this.master.connect(this.out);
    for (const [time, feedback] of [[0.097, 0.42], [0.153, 0.36], [0.241, 0.3]]) {
      const delay = c.createDelay(0.5), damp = c.createBiquadFilter(), fb = c.createGain(), wet = c.createGain();
      delay.delayTime.value = time; damp.type = 'lowpass'; damp.frequency.value = 1500;
      fb.gain.value = feedback; wet.gain.value = 0.2;
      this.master.connect(delay); delay.connect(damp); damp.connect(fb); fb.connect(delay);
      damp.connect(wet); wet.connect(this.out);
    }

    // deep drone
    const o1 = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain();
    o1.frequency.value = 36; o2.frequency.value = 36.6; o1.type = o2.type = 'sawtooth';
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 130;
    g.gain.value = 0.05;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.out);
    o1.start(); o2.start();

    // wind moaning through the tunnels: looped noise through a slowly sweeping band-pass
    const n = c.sampleRate * 3, buf = c.createBuffer(1, n, c.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    const wind = c.createBufferSource(); wind.buffer = buf; wind.loop = true;
    const band = c.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 260; band.Q.value = 2.5;
    const windGain = c.createGain(); windGain.gain.value = 0.09;
    const lfo = c.createOscillator(), sweep = c.createGain(), swell = c.createGain();
    lfo.frequency.value = 0.07; sweep.gain.value = 110; swell.gain.value = 0.05;
    lfo.connect(sweep); sweep.connect(band.frequency); lfo.connect(swell); swell.connect(windGain.gain);
    wind.connect(band); band.connect(windGain); windGain.connect(this.out);
    wind.start(); lfo.start();

    this.ambience();
  }

  /** Water dripping somewhere in the dark and, now and then, a far-off rumble. */
  ambience() {
    setTimeout(() => {
      if (this.ctx.state === 'running' && !document.hidden) {
        if (Math.random() < 0.15) this.noise(1.6, 70, 0.5, 'lowpass');
        else this.tone(1500 + Math.random() * 900, 520, 0.07, 0.1, 'sine');
      }
      this.ambience();
    }, 1800 + Math.random() * 5000);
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
  step(crouch) { this.noise(0.07, crouch ? 380 : 620, crouch ? 0.1 : 0.22); }   // boots on stone
  land() { this.noise(0.14, 220, 0.55, 'lowpass'); }
  jump() { this.noise(0.08, 600, 0.15); }
  rift() { this.tone(120, 900, 1.6, 0.25, 'triangle'); this.tone(80, 600, 1.8, 0.2, 'sawtooth'); }

  // water
  underwater(on) {
    if (!this.ctx) return;
    this.muffle.frequency.setTargetAtTime(on ? 420 : 20000, this.ctx.currentTime, 0.06);
  }
  splash() { this.noise(0.5, 900, 0.8); this.noise(0.35, 260, 0.6, 'lowpass'); }
  wade(depth) { this.noise(0.22, 700 - Math.min(1, depth) * 300, 0.3); this.noise(0.12, 1800, 0.12); }
  stroke(under) { this.noise(0.4, under ? 220 : 600, under ? 0.5 : 0.28, under ? 'lowpass' : 'bandpass'); }
  gasp() { this.noise(0.45, 1400, 0.35); }

  // finds
  relic() { this.tone(660, 990, 0.5, 0.18, 'sine'); setTimeout(() => this.tone(990, 1320, 0.7, 0.16, 'sine'), 140); }
  chime() { this.tone(520, 520, 0.6, 0.16, 'triangle'); setTimeout(() => this.tone(780, 780, 0.8, 0.14, 'triangle'), 160); }
}
