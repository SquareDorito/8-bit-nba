import type { SoundCue } from '../engine/choreographer';

/**
 * Zero-dependency 8-bit chiptune & arena sound synthesizer using Web Audio API.
 * Muted until explicitly enabled by a user click (respecting browser autoplay policy).
 */
export class ChiptuneSynth {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = true;
  private organEnabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) {
      this.ensureContext();
    } else if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend();
    }
  }

  public unlock(): boolean {
    if (!this.enabled) return false;
    const ctx = this.ensureContext();
    return Boolean(ctx && ctx.state === 'running');
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setOrganEnabled(organEnabled: boolean): void {
    this.organEnabled = organEnabled;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public play(cue: SoundCue): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    switch (cue) {
      case 'dribble':
        this.tone(ctx, 'triangle', 140, 70, 0.06, 0.08, now);
        break;
      case 'pass':
        this.tone(ctx, 'square', 280, 420, 0.05, 0.05, now);
        break;
      case 'shoot':
        this.tone(ctx, 'triangle', 320, 620, 0.11, 0.07, now);
        break;
      case 'swish':
        // Crisp filtered noise swish + celebratory arcade chime
        this.noiseBurst(ctx, 0.14, 2400, 0.12, now);
        this.tone(ctx, 'square', 523.25, 523.25, 0.06, 0.06, now + 0.04);
        this.tone(ctx, 'square', 783.99, 783.99, 0.09, 0.07, now + 0.1);
        break;
      case 'clank':
        this.tone(ctx, 'sawtooth', 195, 115, 0.12, 0.09, now);
        this.tone(ctx, 'square', 310, 240, 0.06, 0.05, now + 0.02);
        break;
      case 'dunk':
        // Heavy 8-bit slam + power chord!
        this.tone(ctx, 'sawtooth', 150, 42, 0.24, 0.18, now);
        this.noiseBurst(ctx, 0.18, 800, 0.14, now);
        this.tone(ctx, 'square', 392, 523.25, 0.12, 0.08, now + 0.09);
        this.tone(ctx, 'square', 523.25, 783.99, 0.18, 0.08, now + 0.18);
        break;
      case 'block':
        this.noiseBurst(ctx, 0.1, 1200, 0.16, now);
        this.tone(ctx, 'square', 420, 120, 0.16, 0.12, now);
        break;
      case 'steal':
        this.tone(ctx, 'square', 660, 880, 0.07, 0.08, now);
        this.tone(ctx, 'square', 880, 1175, 0.09, 0.08, now + 0.07);
        break;
      case 'whistle':
        this.tone(ctx, 'sine', 2650, 2720, 0.14, 0.07, now);
        this.tone(ctx, 'sine', 2700, 2580, 0.16, 0.07, now + 0.14);
        break;
      case 'buzzer':
        this.tone(ctx, 'sawtooth', 98, 94, 0.7, 0.15, now);
        this.tone(ctx, 'square', 147, 142, 0.7, 0.09, now);
        break;
      case 'crowd':
        this.noiseBurst(ctx, 0.55, 950, 0.09, now);
        break;
      case 'organ':
        if (this.organEnabled) this.playChargeOrgan(ctx, now);
        break;
      case 'star_alert':
        // Bright 8-bit coin/favorite-player power-up chime!
        this.tone(ctx, 'square', 987.77, 987.77, 0.07, 0.08, now);       // B5
        this.tone(ctx, 'square', 1318.51, 1318.51, 0.09, 0.09, now + 0.07); // E6
        this.tone(ctx, 'square', 1567.98, 1567.98, 0.14, 0.09, now + 0.15); // G6
        break;
    }
  }

  private playChargeOrgan(ctx: AudioContext, start: number): void {
    // Classic arena "Charge!" 8-bit organ fanfare
    const notes = [
      { f: 392.0, t: 0.0, d: 0.1 },   // G4
      { f: 523.25, t: 0.11, d: 0.1 }, // C5
      { f: 659.25, t: 0.22, d: 0.1 }, // E5
      { f: 783.99, t: 0.33, d: 0.16 },// G5
      { f: 659.25, t: 0.52, d: 0.1 }, // E5
      { f: 783.99, t: 0.64, d: 0.28 },// G5!
    ];
    for (const n of notes) {
      this.tone(ctx, 'square', n.f, n.f, n.d, 0.06, start + n.t);
      this.tone(ctx, 'triangle', n.f * 0.5, n.f * 0.5, n.d, 0.05, start + n.t);
    }
  }

  private tone(
    ctx: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
    startTime: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    if (startFreq !== endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    }
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  private noiseBurst(
    ctx: AudioContext,
    duration: number,
    centerFreq: number,
    volume: number,
    startTime: number
  ): void {
    if (!this.noiseBuffer) {
      const sampleRate = ctx.sampleRate;
      const frameCount = Math.floor(sampleRate * 0.6);
      const buffer = ctx.createBuffer(1, frameCount, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < frameCount; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centerFreq, startTime);
    filter.Q.setValueAtTime(1.2, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }
}
