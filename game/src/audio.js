// WebAudio sound effects, all synthesized: whistle, kicks, saves, post pings and
// goal cheers over a low crowd bed. No audio files, nothing fetched.
'use strict';

const Sound = {
  ctx: null,
  muted: false,
  crowdGain: null,

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.startCrowd();
  },

  toggleMute() {
    this.muted = !this.muted;
    if (this.crowdGain) this.crowdGain.gain.value = this.muted ? 0 : 0.035;
    return this.muted;
  },

  noiseBuffer(seconds) {
    const ctx = this.ctx;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  },

  startCrowd() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(3);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = this.muted ? 0 : 0.035;
    src.connect(filter); filter.connect(this.crowdGain); this.crowdGain.connect(ctx.destination);
    src.start();
  },

  tone(freq, dur, type, gain, slideTo) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type || 'sine'; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  },

  burst(dur, freq, gain, type) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(dur + 0.05);
    const filter = ctx.createBiquadFilter();
    filter.type = type || 'bandpass'; filter.frequency.value = freq; filter.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter); filter.connect(g); g.connect(ctx.destination);
    src.start(t); src.stop(t + dur + 0.05);
  },

  kick(power) { this.tone(150, 0.09, 'sine', 0.10 + power * 0.16, 55); this.burst(0.05, 900, 0.05); },
  pass() { this.tone(170, 0.06, 'sine', 0.07, 80); },
  tackle() { this.burst(0.08, 500, 0.12, 'lowpass'); },
  bounce() { this.tone(220, 0.05, 'triangle', 0.05, 140); },
  post() { this.tone(1180, 0.35, 'square', 0.05); this.tone(1760, 0.22, 'sine', 0.04); },
  save() { this.burst(0.12, 700, 0.14); this.tone(300, 0.1, 'triangle', 0.08, 180); },
  click() { this.tone(660, 0.05, 'triangle', 0.06); },
  whistle(times) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    for (let i = 0; i < (times || 1); i++) {
      const t = ctx.currentTime + i * 0.22;
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = 'square'; osc.frequency.value = 2350;
      const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
      lfo.frequency.value = 38; lfoG.gain.value = 260;
      lfo.connect(lfoG); lfoG.connect(osc.frequency);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.055, t + 0.02);
      g.gain.setValueAtTime(0.055, t + 0.13);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(t); lfo.start(t); osc.stop(t + 0.2); lfo.stop(t + 0.2);
    }
  },
  goalCheer() {
    this.burst(1.4, 900, 0.30, 'bandpass');
    this.burst(1.1, 1400, 0.18, 'bandpass');
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.28, 'triangle', 0.09), i * 110);
    });
  },
  groan() { this.burst(0.9, 500, 0.16, 'bandpass'); this.tone(220, 0.5, 'sawtooth', 0.03, 150); },
};
