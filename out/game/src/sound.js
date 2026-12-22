// Synthesized sound: engine hum pitched by speed, a little aurora arpeggio
// loop, and one-shot effects for pickups, boosts, shells and spins.
// Everything is WebAudio oscillators and noise — no audio files.

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicTimer = 0;
    this.noteIndex = 0;
  }

  /** Browsers need a gesture first; call from the first click/keypress. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows speed.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  engine(speedFraction, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 62 + speedFraction * 210;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(rpm * 1.5 + 3, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(360 + speedFraction * 1500, t, 0.08);
    this.engineGain.gain.setTargetAtTime(racing ? 0.045 + speedFraction * 0.05 : 0, t, 0.1);
  }

  tone(freq, seconds, { type = 'sine', gain = 0.16, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    env.gain.setValueAtTime(gain, start);
    env.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(env);
    env.connect(this.master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  noise(seconds, { gain = 0.12, freq = 900, delay = 0 } = {}) {
    if (!this.ctx) return;
    const start = this.ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gain, start);
    env.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    source.connect(filter);
    filter.connect(env);
    env.connect(this.master);
    source.start(start);
  }

  /** A gentle pentatonic loop; call every frame, it schedules sparsely. */
  music(dt, racing) {
    if (!this.ctx || this.muted) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = racing ? 0.24 : 0.42;
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 880, 783.99];
    const note = scale[this.noteIndex % scale.length];
    this.noteIndex += 1;
    this.tone(note, 0.34, { type: 'triangle', gain: 0.045 });
    if (this.noteIndex % 4 === 0) {
      this.tone(note / 2, 0.7, { type: 'sine', gain: 0.06 });
    }
  }

  play(event) {
    if (!this.ctx || this.muted) return;
    switch (event.type) {
      case 'countBeep':
        this.tone(event.n === 0 ? 880 : 440, event.n === 0 ? 0.5 : 0.22,
          { type: 'square', gain: 0.12 });
        break;
      case 'go': this.tone(880, 0.5, { type: 'square', gain: 0.12 }); break;
      case 'pickup': this.tone(740, 0.12, { type: 'triangle', gain: 0.14, slideTo: 1180 }); break;
      case 'itemReady': this.tone(1180, 0.16, { type: 'triangle', gain: 0.16 }); break;
      case 'boost': case 'padBoost': case 'miniTurbo':
        this.noise(0.5, { gain: 0.16, freq: 1400 });
        this.tone(320, 0.45, { type: 'sawtooth', gain: 0.05, slideTo: 880 });
        break;
      case 'driftTier': this.tone(event.tier === 2 ? 990 : 760, 0.14, { type: 'triangle', gain: 0.12 }); break;
      case 'shellFired': this.tone(980, 0.3, { type: 'sawtooth', gain: 0.07, slideTo: 420 }); break;
      case 'shellHit': this.noise(0.3, { gain: 0.14, freq: 500 }); break;
      case 'spun':
        this.tone(660, 0.7, { type: 'square', gain: 0.1, slideTo: 140 });
        this.noise(0.5, { gain: 0.12, freq: 700 });
        break;
      case 'shieldBlock': this.tone(520, 0.25, { type: 'sine', gain: 0.18, slideTo: 780 }); break;
      case 'shield': this.tone(620, 0.3, { type: 'sine', gain: 0.12, slideTo: 930 }); break;
      case 'star':
        [784, 988, 1175, 1568].forEach((f, i) =>
          this.tone(f, 0.22, { type: 'triangle', gain: 0.13, delay: i * 0.09 }));
        break;
      case 'peelDrop': this.tone(300, 0.18, { type: 'sine', gain: 0.12, slideTo: 180 }); break;
      case 'bump': this.noise(0.16, { gain: 0.16, freq: 260 }); break;
      case 'rumble': this.noise(0.07, { gain: 0.035, freq: 180 }); break;
      case 'lap': this.tone(784, 0.2, { type: 'triangle', gain: 0.14 }); break;
      case 'finalLap':
        [659, 784, 1047].forEach((f, i) =>
          this.tone(f, 0.24, { type: 'triangle', gain: 0.15, delay: i * 0.11 }));
        break;
      case 'finish':
        [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
          this.tone(f, 0.34, { type: 'triangle', gain: 0.16, delay: i * 0.14 }));
        break;
      default: break;
    }
  }
}
