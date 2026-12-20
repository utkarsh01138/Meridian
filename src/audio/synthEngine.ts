import type { TransportMode } from '../engine/types';

/**
 * Procedural Web Audio API soundscape & chime synthesizer.
 * Zero external audio assets — works 100% offline.
 */
class SynthEngine {
  private ctx: AudioContext | null = null;
  private masterAmbientGain: GainNode | null = null;
  private masterChimeGain: GainNode | null = null;
  private activeStopFn: (() => void) | null = null;
  private activeMode: TransportMode | null = null;

  private muted = false;
  private ambientVolume = 0.45;
  private chimeVolume = 0.6;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.masterAmbientGain = this.ctx.createGain();
      this.masterAmbientGain.gain.value = 0;
      this.masterAmbientGain.connect(this.ctx.destination);

      this.masterChimeGain = this.ctx.createGain();
      this.masterChimeGain.gain.value = this.muted ? 0 : this.chimeVolume;
      this.masterChimeGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  isSuspended(): boolean {
    return this.ctx !== null && this.ctx.state === 'suspended';
  }

  async resume(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    return ctx.state === 'running';
  }

  private createNoiseBuffer(
    ctx: AudioContext,
    kind: 'pink' | 'brown',
    seconds = 4,
  ): AudioBuffer {
    const length = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (kind === 'brown') {
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 3.2;
      }
    } else {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
        b6 = white * 0.115926;
      }
    }
    return buffer;
  }

  async startAmbient(mode: TransportMode): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterAmbientGain) return false;

    if (this.activeMode === mode && this.activeStopFn) {
      this.fadeAmbientTo(this.muted ? 0 : this.ambientVolume, 0.8);
      return ctx.state === 'running';
    }

    this.stopAmbientImmediate();
    this.activeMode = mode;

    const nodesToClean: AudioNode[] = [];
    const sourcesToStop: AudioScheduledSourceNode[] = [];
    let intervalId: ReturnType<typeof setInterval> | null = null;

    if (mode === 'space') {
      // Sub-bass spacecraft drone (58 Hz + 116 Hz harmonic) + faint telemetry static
      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.value = 58;
      const g1 = ctx.createGain();
      g1.gain.value = 0.22;
      osc1.connect(g1).connect(this.masterAmbientGain);
      osc1.start();

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 116;
      const g2 = ctx.createGain();
      g2.gain.value = 0.05;
      osc2.connect(g2).connect(this.masterAmbientGain);
      osc2.start();

      // Subtle high-pass static bed
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 'pink', 3);
      noise.loop = true;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 2400;
      hp.Q.value = 1.5;
      const ng = ctx.createGain();
      ng.gain.value = 0.03;
      noise.connect(hp).connect(ng).connect(this.masterAmbientGain);
      noise.start();

      sourcesToStop.push(osc1, osc2, noise);
      nodesToClean.push(g1, g2, hp, ng);
    } else if (mode === 'ship') {
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 'pink', 4);
      noise.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.12;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 240;
      lfo.connect(lfoGain).connect(lp.frequency);
      lfo.start();

      const g = ctx.createGain();
      g.gain.value = 0.55;
      noise.connect(lp).connect(g).connect(this.masterAmbientGain);
      noise.start();
      sourcesToStop.push(noise, lfo);
      nodesToClean.push(lp, lfoGain, g);
    } else {
      // Flight (default), Train, Car: warm filtered cabin hum
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, mode === 'car' ? 'pink' : 'brown', 4);
      noise.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = mode === 'car' ? 360 : 250;

      const humOsc = ctx.createOscillator();
      humOsc.type = 'sine';
      humOsc.frequency.value = 96;
      const humGain = ctx.createGain();
      humGain.gain.value = 0.06;

      const bedGain = ctx.createGain();
      bedGain.gain.value = 0.55;

      noise.connect(lp).connect(bedGain).connect(this.masterAmbientGain);
      humOsc.connect(humGain).connect(this.masterAmbientGain);
      noise.start();
      humOsc.start();

      sourcesToStop.push(noise, humOsc);
      nodesToClean.push(lp, bedGain, humGain);

      // Rhythmic double-pulse track clack (da-dum... da-dum...) for Train mode
      if (mode === 'train') {
        const triggerClack = () => {
          if (!this.ctx || !this.masterAmbientGain || this.muted) return;
          const now = this.ctx.currentTime;
          for (const offset of [0, 0.16]) {
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(115, now + offset);
            osc.frequency.exponentialRampToValueAtTime(52, now + offset + 0.06);
            g.gain.setValueAtTime(0.0001, now + offset);
            g.gain.linearRampToValueAtTime(0.08, now + offset + 0.008);
            g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.08);
            osc.connect(g).connect(this.masterAmbientGain);
            osc.start(now + offset);
            osc.stop(now + offset + 0.09);
          }
        };
        intervalId = setInterval(triggerClack, 1450);
      }
    }

    this.activeStopFn = () => {
      if (intervalId !== null) clearInterval(intervalId);
      for (const s of sourcesToStop) {
        try {
          s.stop();
        } catch {
          // ignore
        }
      }
      for (const n of nodesToClean) {
        n.disconnect();
      }
    };

    const resumed = await this.resume();
    this.fadeAmbientTo(this.muted ? 0 : this.ambientVolume, 1.2);
    return resumed;
  }

  private fadeAmbientTo(target: number, durationSec = 0.5): void {
    if (!this.ctx || !this.masterAmbientGain) return;
    const now = this.ctx.currentTime;
    this.masterAmbientGain.gain.cancelScheduledValues(now);
    this.masterAmbientGain.gain.setValueAtTime(
      this.masterAmbientGain.gain.value,
      now,
    );
    this.masterAmbientGain.gain.linearRampToValueAtTime(
      target,
      now + durationSec,
    );
  }

  duckAmbient(): void {
    this.fadeAmbientTo(this.muted ? 0 : this.ambientVolume * 0.25, 0.4);
  }

  stopAmbient(): void {
    this.fadeAmbientTo(0, 0.45);
    setTimeout(() => {
      if (this.masterAmbientGain && this.masterAmbientGain.gain.value < 0.01) {
        this.stopAmbientImmediate();
      }
    }, 500);
  }

  private stopAmbientImmediate(): void {
    this.activeStopFn?.();
    this.activeStopFn = null;
    this.activeMode = null;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterChimeGain && this.ctx) {
      this.masterChimeGain.gain.setValueAtTime(
        muted ? 0 : this.chimeVolume,
        this.ctx.currentTime,
      );
    }
    if (this.activeStopFn) {
      this.fadeAmbientTo(muted ? 0 : this.ambientVolume, 0.2);
    }
  }

  setAmbientVolume(vol: number): void {
    this.ambientVolume = Math.max(0, Math.min(1, vol));
    if (this.activeStopFn && !this.muted) {
      this.fadeAmbientTo(this.ambientVolume, 0.15);
    }
  }

  setChimeVolume(vol: number): void {
    this.chimeVolume = Math.max(0, Math.min(1, vol));
    if (this.masterChimeGain && this.ctx && !this.muted) {
      this.masterChimeGain.gain.setValueAtTime(
        this.chimeVolume,
        this.ctx.currentTime,
      );
    }
  }

  async playChime(kind: 'boarding' | 'arrival' | 'layover'): Promise<void> {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterChimeGain) return;
    await this.resume();

    const notes =
      kind === 'arrival'
        ? [523.25, 659.25, 783.99] // C5 - E5 - G5
        : kind === 'layover'
          ? [659.25, 523.25] // E5 - C5
          : [440, 554.37]; // A4 - C#5

    const now = ctx.currentTime;
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;

      const start = now + idx * 0.16;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.75);

      osc.connect(gain).connect(this.masterChimeGain!);
      osc.start(start);
      osc.stop(start + 0.8);
    });
  }
}

export const synthEngine = new SynthEngine();
