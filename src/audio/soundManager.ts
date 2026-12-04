/**
 * Procedural Web Audio: a slow cozy loop, short voice blips, and quiet effects.
 * The context stays suspended until the first click or key, which browsers require.
 */

type Voice = { type: OscillatorType; freq: number };

const VOICES: Record<string, Voice> = {
  'lola-remedios': { type: 'triangle', freq: 320 },
  'mang-berto': { type: 'triangle', freq: 250 },
  'ate-luz': { type: 'sine', freq: 540 },
  'kuya-danilo': { type: 'triangle', freq: 290 },
  dog: { type: 'sine', freq: 860 },
  'nene-maya': { type: 'sine', freq: 660 },
};

const MELODY = [349.23, 392, 440, 523.25, 440, 392, 349.23, 293.66];
const PLAY_MELODY = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 783.99, 880];

class SoundManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private sfx: GainNode | null = null;
  private muted = false;
  private unlocked = false;
  private wanted: 'calm' | 'ending' | 'play' = 'calm';
  private note = 0;
  private timer = 0;
  private noise: AudioBuffer | null = null;
  private chewTimers: number[] = [];

  mount(): void {
    const unlock = () => this.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    document.addEventListener(
      'pointerdown',
      (event) => {
        const target = event.target;
        if (target instanceof Element && target.closest('button')) this.tap();
      },
      true,
    );

    const button = document.getElementById('mute-toggle');
    button?.addEventListener('click', () => {
      this.muted = !this.muted;
      this.master?.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx?.currentTime ?? 0, 0.05);
      if (button) button.textContent = this.muted ? 'Muted' : 'Sound';
      button.setAttribute('aria-pressed', this.muted ? 'true' : 'false');
    });
  }

  /** Soft bed for the title and the village. */
  playCalm(): void {
    this.wanted = 'calm';
    this.applyBed();
  }

  /** Same melody, a little closer and warmer, for the ending. */
  swell(): void {
    this.wanted = 'ending';
    this.applyBed();
  }

  /** Upbeat loop for a gathering game. The village bed returns with playCalm. */
  playMinigame(): void {
    this.wanted = 'play';
    this.applyBed();
  }

  blip(speakerId: string): void {
    const voice = VOICES[speakerId] ?? { type: 'triangle' as const, freq: 400 };
    this.tone(voice.freq, voice.type, 0.045, 0.04, voice.freq * 0.86);
  }

  /** A short puppy chirp when a memory surfaces. */
  yip(): void {
    this.tone(720, 'sine', 0.06, 0.035, 640);
    window.setTimeout(() => this.tone(980, 'sine', 0.07, 0.03, 760), 70);
  }

  step(): void {
    this.rustle(700 + Math.random() * 400, 0.07, 0.03);
  }

  gather(): void {
    this.tone(520, 'sine', 0.09, 0.05, 340);
    this.rustle(900, 0.06, 0.02);
  }

  craft(): void {
    this.tone(392, 'triangle', 0.18, 0.05, 330);
    window.setTimeout(() => this.tone(523, 'triangle', 0.22, 0.045, 440), 90);
  }

  chime(): void {
    this.tone(523, 'sine', 0.28, 0.04, 480);
    window.setTimeout(() => this.tone(659, 'sine', 0.32, 0.035, 600), 80);
    window.setTimeout(() => this.tone(784, 'sine', 0.4, 0.03, 700), 160);
  }

  collar(): void {
    this.chime();
    window.setTimeout(() => this.tone(1046, 'sine', 0.45, 0.025, 880), 220);
  }

  tap(): void {
    this.tone(740, 'sine', 0.03, 0.025, 620);
  }

  /** A short hit. A close hit and a longer combo sit a little higher. */
  hitChime(perfect: boolean, combo: number): void {
    const base = perfect ? 880 : 640;
    const freq = base + Math.min(12, Math.max(0, combo)) * 28;
    this.tone(freq, perfect ? 'square' : 'triangle', 0.07, 0.045, freq * 0.92);
  }

  /**
   * Three short crunches, each a little different, then a small gulp.
   * A new bite replaces one that is still playing.
   */
  crunch(): void {
    for (const id of this.chewTimers) window.clearTimeout(id);
    this.chewTimers = [];
    const bites = [0, 95, 185];
    bites.forEach((delay, index) => {
      const id = window.setTimeout(() => {
        const pitch = [210, 250, 180][index] ?? 200;
        const wobble = 0.9 + Math.random() * 0.22;
        this.crunchBurst(Math.round(pitch * wobble));
      }, delay);
      this.chewTimers.push(id);
    });
    this.chewTimers.push(window.setTimeout(() => this.tone(392, 'sine', 0.11, 0.028, 260), 290));
  }

  /** A quiet pulse when life is slipping. */
  strain(): void {
    this.tone(148, 'sine', 0.12, 0.04, 110);
  }

  /** A soft tick when a beat is missed. */
  missTick(): void {
    this.tone(196, 'square', 0.07, 0.03, 140);
  }

  /** A light fall and a small whine when the tries run out. */
  tryAgain(): void {
    this.tone(440, 'triangle', 0.12, 0.04, 330);
    window.setTimeout(() => this.tone(330, 'triangle', 0.14, 0.035, 220), 90);
    window.setTimeout(() => this.tone(520, 'sine', 0.16, 0.03, 280), 180);
  }

  /** Joyful climb plus a bark when a gathering game is won. */
  winFanfare(): void {
    this.tone(523, 'triangle', 0.12, 0.05, 523);
    window.setTimeout(() => this.tone(659, 'triangle', 0.12, 0.045, 659), 90);
    window.setTimeout(() => this.tone(784, 'triangle', 0.14, 0.04, 784), 180);
    window.setTimeout(() => this.tone(1046, 'sine', 0.28, 0.04, 880), 270);
    window.setTimeout(() => this.yip(), 120);
  }

  private unlock(): void {
    const AudioCtx = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!this.ctx) this.build(new AudioCtx());
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
    this.unlocked = true;
    this.applyBed();
  }

  private build(ctx: AudioContext): void {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 1;
    this.master.connect(ctx.destination);

    this.musicFilter = ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 1100;
    this.musicFilter.Q.value = 0.4;

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0;
    this.musicGain.connect(this.musicFilter);
    this.musicFilter.connect(this.master);

    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    const reverb = ctx.createConvolver();
    reverb.buffer = impulse(ctx, 1.1);
    this.musicFilter.connect(reverb);
    reverb.connect(wet);
    wet.connect(this.master);

    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.8;
    this.sfx.connect(this.master);

    const length = Math.floor(ctx.sampleRate * 0.2);
    this.noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  }

  private applyBed(): void {
    if (!this.unlocked || !this.ctx || !this.musicGain || !this.musicFilter) return;
    const now = this.ctx.currentTime;
    const ending = this.wanted === 'ending';
    const play = this.wanted === 'play';
    this.musicGain.gain.setTargetAtTime(ending ? 0.11 : play ? 0.09 : 0.055, now, 0.35);
    this.musicFilter.frequency.setTargetAtTime(play ? 2200 : ending ? 1800 : 1000, now, 0.4);
    this.schedule();
  }

  private schedule(): void {
    window.clearTimeout(this.timer);
    if (!this.unlocked || this.muted) {
      this.timer = window.setTimeout(() => this.schedule(), 400);
      return;
    }
    const play = this.wanted === 'play';
    const ending = this.wanted === 'ending';
    const melody = play ? PLAY_MELODY : MELODY;
    const freq = melody[this.note % melody.length] ?? 440;
    this.note += 1;
    this.musicNote(freq, play ? 0.42 : ending ? 2.2 : 1.8);
    this.timer = window.setTimeout(() => this.schedule(), play ? 380 : ending ? 2000 : 1700);
  }

  private musicNote(freq: number, duration: number): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.22, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    gain.connect(this.musicGain);

    for (const [type, mul, amp] of [
      ['triangle', 1, 0.7],
      ['sine', 0.5, 0.45],
    ] as const) {
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq * mul;
      const part = this.ctx.createGain();
      part.gain.value = amp;
      osc.connect(part);
      part.connect(gain);
      osc.start(now);
      osc.stop(now + duration + 0.05);
    }
  }

  private tone(freq: number, type: OscillatorType, duration: number, amount: number, endFreq: number): void {
    if (!this.ctx || !this.sfx || this.muted || !this.unlocked) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(amount, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.sfx);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private crunchBurst(freq: number): void {
    this.rustle(freq * 7, 0.045, 0.05);
    this.tone(freq, 'square', 0.035, 0.018, Math.max(40, freq * 0.55));
  }

  private rustle(freq: number, duration: number, amount: number): void {
    if (!this.ctx || !this.sfx || !this.noise || this.muted || !this.unlocked) return;
    const now = this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.7;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(amount, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfx);
    source.start(now);
    source.stop(now + duration);
  }
}

function impulse(ctx: AudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2.8;
    }
  }
  return buffer;
}

export const sound = new SoundManager();

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}
