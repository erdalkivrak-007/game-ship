/**
 * Pure Web Audio API Atari-inspired retro sound synthesizer.
 * Zero external audio files; wakes safely on first pointer/keyboard gesture.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Continuous engine hum nodes
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  private muted = false;
  private disposed = false;
  private engineActive = false;
  private lastAlarmTime = 0;
  private lastRefuelTime = 0;

  public unlock(): void {
    if (this.disposed) return;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.34;
        this.masterGain.connect(this.ctx.destination);

        this.noiseBuffer = this.createWhiteNoiseBuffer(this.ctx);
        this.setupEngineHum();
      } catch {
        this.ctx = null;
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  private createWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 1.2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private setupEngineHum(): void {
    if (!this.ctx || !this.masterGain) return;

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 180;
    this.engineFilter.Q.value = 2.2;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 62;

    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';
    this.engineSubOsc.frequency.value = 31;

    this.engineOsc.connect(this.engineFilter);
    this.engineSubOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.engineOsc.start();
    this.engineSubOsc.start();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : 0.34,
        this.ctx.currentTime,
        0.02
      );
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public updateEngine(active: boolean, speedRatio: number): void {
    this.engineActive = active;
    if (!this.ctx || !this.engineGain || !this.engineOsc || !this.engineSubOsc || !this.engineFilter) {
      return;
    }

    const now = this.ctx.currentTime;
    if (!active || this.muted || this.ctx.state !== 'running') {
      this.engineGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    const clamped = Math.max(0, Math.min(1, speedRatio));
    const baseFreq = 50 + clamped * 44; // 50 Hz (slow) .. 94 Hz (fast)
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(145 + clamped * 190, now, 0.06);
    this.engineGain.gain.setTargetAtTime(0.16 + clamped * 0.08, now, 0.06);
  }

  public playMissileFire(mode: 'A' | 'B'): void {
    if (!this.canPlay()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = mode === 'A' ? 'square' : 'sawtooth';

    const jitter = 0.94 + Math.random() * 0.12;
    const startFreq = (mode === 'A' ? 920 : 1080) * jitter;
    const endFreq = (mode === 'A' ? 210 : 300) * jitter;

    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.11);

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.masterGain!);

    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playExplosion(scale: 'small' | 'medium' | 'bridge' | 'player'): void {
    if (!this.canPlay() || !this.noiseBuffer) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const duration =
      scale === 'bridge'
        ? 0.95
        : scale === 'player'
          ? 0.78
          : scale === 'medium'
            ? 0.38
            : 0.24;

    // Filtered white-noise blast
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const startCutoff =
      scale === 'bridge' ? 520 : scale === 'player' ? 680 : 950;
    filter.frequency.setValueAtTime(startCutoff, now);
    filter.frequency.exponentialRampToValueAtTime(95, now + duration);
    filter.Q.value = scale === 'bridge' ? 0.8 : 1.1;

    const noiseGain = ctx.createGain();
    const peakGain =
      scale === 'bridge' ? 0.65 : scale === 'player' ? 0.58 : 0.42;
    noiseGain.gain.setValueAtTime(peakGain, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.masterGain!);
    src.start(now);
    src.stop(now + duration + 0.02);

    // Sub-bass retro impact thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(scale === 'bridge' ? 120 : 160, now);
    thump.frequency.exponentialRampToValueAtTime(28, now + duration * 0.8);

    thumpGain.gain.setValueAtTime(
      scale === 'bridge' ? 0.55 : 0.35,
      now
    );
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.85);

    thump.connect(thumpGain);
    thumpGain.connect(this.masterGain!);
    thump.start(now);
    thump.stop(now + duration * 0.9);
  }

  public playRefuelTick(fuelPercent: number): void {
    if (!this.canPlay()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    if (now - this.lastRefuelTime < 0.085) return;
    this.lastRefuelTime = now;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';

    // Pitch climbs steadily as the tank fills up from E to F
    const ratio = Math.max(0, Math.min(1, fuelPercent / 100));
    const freq = 340 + ratio * 660;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.setValueAtTime(freq * 1.12, now + 0.03);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playLowFuelAlarm(): void {
    if (!this.canPlay()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    if (now - this.lastAlarmTime < 0.52) return;
    this.lastAlarmTime = now;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.setValueAtTime(540, now + 0.08);

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

    osc.connect(gain);
    gain.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playModeSwitch(mode: 'A' | 'B'): void {
    if (!this.canPlay()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const f1 = mode === 'A' ? 520 : 660;
    const f2 = mode === 'A' ? 420 : 880;
    osc.frequency.setValueAtTime(f1, now);
    osc.frequency.setValueAtTime(f2, now + 0.045);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playJetFlyby(): void {
    if (!this.canPlay()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.28);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.29);

    osc.connect(gain);
    gain.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playPatchFanfare(): void {
    if (!this.canPlay()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    // Celebratory 8-bit Atari ascending victory melody for 15,000 pts Patch
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5];
    const durations = [0.09, 0.09, 0.09, 0.16, 0.09, 0.12, 0.32];

    let offset = 0;
    for (let i = 0; i < notes.length; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(notes[i], now + offset);

      gain.gain.setValueAtTime(0.22, now + offset);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        now + offset + durations[i]
      );

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + offset);
      osc.stop(now + offset + durations[i] + 0.01);
      offset += durations[i] * 0.92;
    }
  }

  public playExtraLife(): void {
    if (!this.canPlay()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      const t = now + i * 0.075;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.09);
    });
  }

  private canPlay(): boolean {
    if (this.disposed || this.muted || !this.ctx || !this.masterGain) {
      return false;
    }
    return this.ctx.state === 'running';
  }

  public isEngineActive(): boolean {
    return this.engineActive;
  }

  public dispose(): void {
    this.disposed = true;
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
    } catch {
      // Ignore if already stopped
    }
    this.engineOsc?.disconnect();
    this.engineSubOsc?.disconnect();
    this.engineFilter?.disconnect();
    this.engineGain?.disconnect();
    this.masterGain?.disconnect();

    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.masterGain = null;
    this.noiseBuffer = null;
  }
}
