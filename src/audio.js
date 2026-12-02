// RESONANCE X audio engine. All sounds are synthesized in-browser using Web Audio API.
// Output is intentionally conservative: master gain is capped at 0.20 and a compressor is used.
export class AudioLab {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.compressor = null;
    this.nodes = [];
    this.currentKind = null;
    this.volume = 0.08;
  }

  async ensureContext() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) throw new Error('Web Audio API is not supported by this browser. Try a recent version of Chrome, Edge, or Firefox.');
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -24;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 8;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.2;
      this.master.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume();
  }

  setVolume(value) {
    this.volume = Math.max(0, Math.min(0.20, Number(value)));
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
  }

  track(node) { this.nodes.push(node); return node; }

  stop() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    try { this.master.gain.cancelScheduledValues(now); this.master.gain.setTargetAtTime(0, now, 0.025); } catch {}
    const old = [...this.nodes];
    this.nodes = [];
    window.setTimeout(() => {
      old.forEach((node) => {
        try { if (node.stop) node.stop(); } catch {}
        try { node.disconnect(); } catch {}
      });
      if (this.master) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
    }, 100);
    this.currentKind = null;
  }

  connect(source, destination = this.master) { source.connect(destination); this.track(source); }

  async play(config) {
    await this.ensureContext();
    this.stop();
    this.currentKind = config.kind;
    const ctx = this.ctx;
    const now = ctx.currentTime + 0.04;
    const output = this.master;
    output.gain.cancelScheduledValues(ctx.currentTime);
    output.gain.setValueAtTime(0, ctx.currentTime);
    output.gain.linearRampToValueAtTime(this.volume, now + 0.25);

    const makeOsc = (type, frequency, destination = output) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = frequency;
      osc.connect(destination);
      osc.start(now);
      this.track(osc);
      return osc;
    };
    const makeNoise = (color = 'white') => {
      const length = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        if (color === 'pink') {
          // Paul Kellet's economy filter: approximates a -3 dB/octave (1/f) spectrum.
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
          b6 = white * 0.115926;
        }
        else if (color === 'brown') { last = (last + 0.02 * white) / 1.02; data[i] = last * 3.5; }
        else data[i] = white;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(output);
      src.start(now);
      this.track(src);
      return src;
    };

    switch (config.kind) {
      case 'tone':
        makeOsc(config.waveform || 'sine', config.frequency || 440);
        break;
      case 'binaural': {
        const base = config.frequency || 220;
        const beat = config.beat || 8;
        const merger = ctx.createChannelMerger(2);
        const leftGain = ctx.createGain();
        const rightGain = ctx.createGain();
        leftGain.gain.value = 0.5;
        rightGain.gain.value = 0.5;
        const left = ctx.createOscillator();
        const right = ctx.createOscillator();
        left.type = 'sine'; right.type = 'sine';
        left.frequency.value = base;
        right.frequency.value = base + beat;
        left.connect(leftGain); right.connect(rightGain);
        leftGain.connect(merger, 0, 0); rightGain.connect(merger, 0, 1);
        merger.connect(output);
        left.start(now); right.start(now);
        [left, right, leftGain, rightGain, merger].forEach(this.track.bind(this));
        break;
      }
      case 'white': case 'pink': case 'brown':
        makeNoise(config.kind);
        break;
      case 'nature': {
        // Synthetic nature-inspired ambience, not a field recording.
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass'; filter.frequency.value = 850; filter.Q.value = 0.6;
        const noise = makeNoise('pink');
        // Route the noise through a gentle filter instead of directly to the master.
        try { noise.disconnect(); noise.connect(filter); filter.connect(output); } catch {}
        this.track(filter);
        const breeze = makeOsc('sine', 110);
        const breezeGain = ctx.createGain(); breezeGain.gain.value = 0.06;
        breeze.disconnect(); breeze.connect(breezeGain); breezeGain.connect(output);
        this.track(breezeGain);
        break;
      }
      case 'modulated': {
        const carrier = ctx.createOscillator();
        const mod = ctx.createOscillator();
        const depth = ctx.createGain();
        const carrierGain = ctx.createGain();
        carrier.type = 'sine'; carrier.frequency.value = config.frequency || 220;
        mod.type = 'sine'; mod.frequency.value = config.modulation || 4;
        depth.gain.value = 0.18;
        carrierGain.gain.value = 0.5;
        mod.connect(depth); depth.connect(carrierGain.gain);
        carrier.connect(carrierGain); carrierGain.connect(output);
        carrier.start(now); mod.start(now);
        [carrier, mod, depth, carrierGain].forEach(this.track.bind(this));
        break;
      }
      default:
        throw new Error('Unknown audio condition.');
    }
  }

  async close() {
    this.stop();
    if (this.ctx && this.ctx.state !== 'closed') await this.ctx.close();
    this.ctx = null; this.master = null; this.compressor = null;
  }
}
