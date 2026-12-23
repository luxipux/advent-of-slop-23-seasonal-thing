// Every noise in the attic is made on the spot, nothing is loaded. Headphones tell you where it came from.

/** Silent Night (F. X. Gruber, 1818) as semitones above middle C, and beats. */
const CAROL: readonly (readonly [number, number])[] = [
  [7, 1.5], [9, 0.5], [7, 1], [4, 3], [7, 1.5], [9, 0.5], [7, 1], [4, 3], [14, 2], [14, 1], [11, 3], [12, 2], [12, 1], [7, 3],
  [9, 2], [9, 1], [12, 1.5], [11, 0.5], [9, 1], [7, 1.5], [9, 0.5], [7, 1], [4, 3], [9, 2], [9, 1], [12, 1.5], [11, 0.5], [9, 1], [7, 1.5], [9, 0.5], [7, 1], [4, 3],
  [14, 2], [14, 1], [17, 1.5], [14, 0.5], [11, 1], [12, 3], [16, 3], [12, 1.5], [7, 0.5], [4, 1], [7, 1.5], [5, 0.5], [2, 1], [0, 5],
];
const BEAT = 0.62;
const LOUD = 0.6;

export interface Bed {
  /** Eyes closed: the eyes rest, the ears do not. */
  asleep: boolean;
  /** Where IT breathes, when it stands next to you. */
  breath: number | null;
  /** Where the alarm clock and the gramophone are, from the pillow. */
  clock: number;
  gramophone: number;
}

interface Hiss {
  type?: BiquadFilterType;
  attack?: number;
  to?: AudioNode;
  glide?: number;
}

export class Sound {
  on = true;
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private echo!: GainNode;
  private hiss!: AudioBuffer;
  private wind!: GainNode;
  private clockIn = 0.4;
  private breathIn = 0;
  private tock = false;
  private carol = false;
  private tuned = false;
  private note = 0;
  private noteAt = 0;

  /** Browsers only allow this after a click. */
  wake(): void {
    if (typeof AudioContext === 'undefined') return;
    if (this.ctx === null) {
      const ctx = new AudioContext();
      this.ctx = ctx;
      this.out = ctx.createGain();
      this.out.gain.value = this.on ? LOUD : 0;
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -10;
      limit.ratio.value = 8;
      this.out.connect(limit).connect(ctx.destination);
      this.hiss = this.noiseOf(ctx, 2, () => 1);
      // A small wooden room.
      const room = ctx.createConvolver();
      room.buffer = this.noiseOf(ctx, 0.9, (t) => Math.exp(-t * 7) * 0.5);
      this.echo = ctx.createGain();
      this.echo.gain.value = 0.35;
      this.echo.connect(room).connect(this.out);
      this.blow(ctx);
    }
    if (!document.hidden) void this.ctx.resume().catch(() => undefined);
  }

  private noiseOf(ctx: AudioContext, seconds: number, shape: (t: number) => number): AudioBuffer {
    const b = ctx.createBuffer(2, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * shape(i / ctx.sampleRate);
    }
    return b;
  }

  /** The wind under the roof tiles. */
  private blow(ctx: AudioContext): void {
    const s = ctx.createBufferSource();
    s.buffer = this.hiss;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 260;
    f.Q.value = 1.6;
    const gust = ctx.createOscillator();
    gust.frequency.value = 0.07;
    const much = ctx.createGain();
    much.gain.value = 110;
    gust.connect(much).connect(f.frequency);
    this.wind = ctx.createGain();
    this.wind.gain.value = 0;
    s.connect(f).connect(this.wind).connect(this.out);
    s.start();
    gust.start();
  }

  set(on: boolean): void {
    this.on = on;
    this.wake();
    if (this.ctx) this.out.gain.setTargetAtTime(on ? LOUD : 0, this.ctx.currentTime, 0.02);
  }

  pause(hidden: boolean): void {
    if (this.ctx) void (hidden ? this.ctx.suspend() : this.ctx.resume()).catch(() => undefined);
  }

  private get now(): number {
    return this.ctx?.currentTime ?? 0;
  }

  /** A place in the room, relative to where you face. */
  private from(yaw: number, wet = 1): AudioNode {
    const ctx = this.ctx!;
    const p = ctx.createPanner();
    p.panningModel = 'HRTF';
    p.rolloffFactor = 0;
    p.positionX.value = Math.sin(yaw) * 2;
    p.positionZ.value = -Math.cos(yaw) * 2;
    p.connect(this.out);
    if (wet > 0) {
      const g = ctx.createGain();
      g.gain.value = wet;
      p.connect(g).connect(this.echo);
    }
    return p;
  }

  private noise(at: number, freq: number, q: number, length: number, gain: number, o: Hiss = {}): void {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.hiss;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = o.type ?? 'bandpass';
    f.frequency.setValueAtTime(freq, at);
    if (o.glide) f.frequency.exponentialRampToValueAtTime(o.glide, at + length);
    f.Q.value = q;
    const g = ctx.createGain();
    const attack = o.attack ?? 0.002;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    s.connect(f).connect(g).connect(o.to ?? this.out);
    s.start(at, Math.random() * 1.8);
    s.stop(at + length + 0.02);
  }

  private tone(at: number, freq: number, length: number, gain: number, o: Hiss & { wave?: OscillatorType } = {}): void {
    const ctx = this.ctx!;
    const s = ctx.createOscillator();
    s.type = o.wave ?? 'sine';
    s.frequency.setValueAtTime(freq, at);
    if (o.glide) s.frequency.exponentialRampToValueAtTime(o.glide, at + length);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + (o.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    s.connect(g).connect(o.to ?? this.out);
    s.start(at);
    s.stop(at + length + 0.02);
  }

  /** IT: one heavy foot, and the rest pulled along. */
  step(yaw: number, dist: number): void {
    if (!this.ctx) return;
    const to = this.from(yaw);
    const loud = 1.15 / (0.55 + 0.45 * Math.max(1, dist));
    const t = this.now + 0.02;
    this.tone(t, 98, 0.28, 0.85 * loud, { glide: 36, to });
    this.noise(t, 260, 0.7, 0.14, 0.7 * loud, { type: 'lowpass', to });
    this.noise(t + 0.3, 520, 1.1, 0.8, 0.3 * loud, { glide: 260, attack: 0.18, to });
    for (let i = 0; i < 9; i++) this.noise(t + 0.34 + i * 0.075 + Math.random() * 0.03, 900 + Math.random() * 900, 7, 0.05, 0.16 * loud, { to });
  }

  /** The house: old wood that has nothing to do with it. */
  creak(yaw: number, wait = 0): void {
    if (!this.ctx) return;
    const t = this.now + wait;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 760 + Math.random() * 380;
    f.Q.value = 6;
    f.connect(this.from(yaw));
    const base = 24 + Math.random() * 14;
    this.tone(t, base, 0.55, 0.5, { wave: 'sawtooth', glide: base * 2.6, attack: 0.08, to: f });
  }

  /** The switch of the flashlight, right under your thumb. */
  click(on: boolean): void {
    if (!this.ctx) return;
    this.noise(this.now, on ? 3200 : 2200, 4, 0.03, 0.32);
    this.noise(this.now + 0.035, on ? 4600 : 1500, 5, 0.02, 0.18);
  }

  wrong(yaw: number): void {
    if (!this.ctx) return;
    const to = this.from(yaw);
    this.tone(this.now, 220, 0.16, 0.3, { glide: 160, to });
    this.tone(this.now + 0.17, 165, 0.3, 0.3, { glide: 110, to });
  }

  /** Many small feet, all the way to the window. */
  scuttle(yaw: number, calm: boolean): void {
    if (!this.ctx) return;
    const t = this.now;
    if (!calm) this.tone(t, 760, 0.42, 0.16, { glide: 1500, wave: 'triangle', attack: 0.03, to: this.from(yaw) });
    const n = calm ? 5 : 22;
    for (let i = 0; i < n; i++) {
      const k = i / n;
      const to = this.from(yaw * (1 - k), 0.5);
      const at = t + (calm ? 0.2 + k * 0.8 : 0.5 + 1.5 * k ** 0.8);
      this.noise(at, 700 + Math.random() * 500, 3, 0.045, 0.5 * (1 - k * 0.6), { to });
      this.tone(at, 150 + Math.random() * 60, 0.05, 0.25 * (1 - k * 0.6), { to });
    }
  }

  /** The pillow. */
  caught(calm: boolean): void {
    if (!this.ctx) return;
    this.carol = false;
    const t = this.now;
    if (calm) {
      this.tone(t, 110, 2.4, 0.3, { glide: 82, attack: 0.8 });
      this.noise(t + 1.2, 500, 1, 1.4, 0.12, { attack: 0.5 });
      return;
    }
    this.tone(t, 46, 2.5, 0.5, { glide: 92, attack: 2, wave: 'triangle' });
    this.noise(t, 300, 1, 2.45, 0.3, { glide: 1800, attack: 2.1 });
    const hit = t + 2.36;
    for (const f of [233, 247, 349, 370, 523, 554, 988]) this.tone(hit, f * 1.06, 1.5, 0.17, { wave: 'sawtooth', glide: f * 0.82, attack: 0.01 });
    this.noise(hit, 1400, 0.5, 0.9, 0.9);
    this.tone(hit, 70, 0.9, 0.9, { glide: 30 });
  }

  /** The battery. */
  dying(): void {
    if (!this.ctx) return;
    this.carol = false;
    this.tone(this.now, 420, 1.7, 0.09, { glide: 60, attack: 0.05, wave: 'triangle' });
    this.click(false);
  }

  morning(): void {
    if (!this.ctx) return;
    const t = this.now + 0.3;
    [130.8, 196, 261.6, 329.6, 392].forEach((f, i) => this.tone(t + i * 0.22, f, 5.5, 0.09, { attack: 1.2 }));
    // Sparrows.
    for (let i = 0; i < 9; i++) {
      const to = this.from(Math.PI - 0.5 + Math.random(), 0.3);
      const at = t + 1.4 + i * 0.5 + Math.random() * 0.4;
      for (let k = 0; k < 3; k++) this.tone(at + k * 0.09, 3300 + Math.random() * 900, 0.07, 0.035, { glide: 4600, to });
    }
    this.play(true, 3);
  }

  /** The gramophone plays by itself, until something else in the room makes a noise. */
  play(tuned: boolean, wait = 1): void {
    if (!this.ctx) return;
    this.carol = true;
    this.tuned = tuned;
    this.note = 0;
    this.noteAt = this.now + wait;
  }

  hush(): void {
    this.carol = false;
  }

  /** Call it on every picture. It keeps the quiet noises going. */
  bed(dt: number, b: Bed): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    this.wind.gain.setTargetAtTime(b.asleep ? 0.2 : 0.1, ctx.currentTime, 0.6);
    this.clockIn -= dt;
    if (this.clockIn <= 0) {
      this.clockIn += 1;
      if (this.clockIn < 0) this.clockIn = 0.5;
      this.tock = !this.tock;
      this.noise(ctx.currentTime, this.tock ? 3700 : 2600, 9, 0.035, b.asleep ? 0.2 : 0.11, { to: this.from(b.clock, 0.4) });
    }
    this.breathIn -= dt;
    if (b.breath !== null && this.breathIn <= 0) {
      this.breathIn = 3.1;
      const to = this.from(b.breath, 0.2);
      this.noise(ctx.currentTime, 620, 1.3, 1.1, 0.17, { glide: 900, attack: 0.7, to });
      this.noise(ctx.currentTime + 1.25, 520, 1.1, 1.5, 0.24, { glide: 240, attack: 0.3, to });
    }
    if (this.carol && ctx.currentTime > this.noteAt - 0.25) {
      const [n, beats] = CAROL[this.note]!;
      const wow = this.tuned ? 0 : Math.sin(this.note * 1.7) * 0.22 - 0.35;
      const f = 523.25 * 2 ** ((n + wow) / 12);
      const at = Math.max(ctx.currentTime, this.noteAt);
      const to = this.from(b.gramophone, 1.6);
      const loud = this.tuned ? 0.075 : 0.06;
      this.tone(at, f, 1.9, loud, { to });
      this.tone(at, f * 2.01, 1.1, loud * 0.35, { to });
      this.tone(at, f * 5.4, 0.12, loud * 0.4, { to });
      this.noteAt += beats * BEAT * (this.tuned ? 1 : 1.12);
      this.note = (this.note + 1) % CAROL.length;
      if (this.note === 0 && this.tuned) this.carol = false;
    }
  }
}
