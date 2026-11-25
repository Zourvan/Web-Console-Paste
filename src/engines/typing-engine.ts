import { PUNCTUATION_CHARS } from '@/shared/constants';
import type { SpeedSettings, TypingProgress } from '@/shared/types';

export type TypingEngineEvent =
  | 'onStart'
  | 'onProgress'
  | 'onPause'
  | 'onResume'
  | 'onComplete'
  | 'onError'
  | 'onStop';

export type CharSender = (char: string, index: number) => Promise<void>;

export interface TypingEngineOptions {
  text: string;
  speed: SpeedSettings;
  sendChar: CharSender;
}

type Listener = (payload?: TypingProgress | Error | string) => void;

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function cpsFromSettings(speed: SpeedSettings): number {
  if (speed.mode === 'wpm') {
    // Average English word ≈ 5 chars including space
    return Math.max(1, (speed.wpm * 5) / 60);
  }
  if (speed.preset !== 'custom' && speed.cps > 0) return speed.cps;
  if (speed.charDelayMs > 0) return 1000 / speed.charDelayMs;
  return Math.max(1, speed.cps || 30);
}

export function baseDelayMs(speed: SpeedSettings): number {
  if (speed.preset === 'custom' || speed.charDelayMs > 0) {
    return Math.max(0, speed.charDelayMs);
  }
  return Math.max(0, Math.round(1000 / cpsFromSettings(speed)));
}

export function delayForChar(char: string, speed: SpeedSettings): number {
  let delay = baseDelayMs(speed);

  if (char === '\n' || char === '\r') {
    if (speed.pauseBetweenLines) delay += speed.lineDelayMs;
  } else if (PUNCTUATION_CHARS.has(char) && speed.pauseAfterPunctuation) {
    delay += speed.punctuationDelayMs;
  } else if (/[^a-zA-Z0-9\s\u0600-\u06FF]/.test(char)) {
    delay += speed.specialDelayMs;
  }

  if (speed.randomVariationMs > 0) {
    const delta = (Math.random() * 2 - 1) * speed.randomVariationMs;
    delay = Math.max(0, delay + delta);
  }

  return delay;
}

export function estimateDurationMs(text: string, speed: SpeedSettings): number {
  if (!text) return 0;
  // Deterministic estimate without random variation
  const deterministic: SpeedSettings = { ...speed, randomVariationMs: 0 };
  let total = 0;
  for (const ch of text) {
    total += delayForChar(ch, deterministic);
  }
  return total;
}

export class TypingEngine {
  private text = '';
  private speed!: SpeedSettings;
  private sendChar!: CharSender;
  private index = 0;
  private running = false;
  private paused = false;
  private stopped = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Map<TypingEngineEvent, Set<Listener>>();
  private linesSent = 0;

  configure(options: TypingEngineOptions): void {
    this.text = options.text;
    this.speed = options.speed;
    this.sendChar = options.sendChar;
    this.index = 0;
    this.running = false;
    this.paused = false;
    this.stopped = false;
    this.linesSent = 0;
    this.clearTimer();
  }

  on(event: TypingEngineEvent, listener: Listener): () => void {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(listener);
    return () => this.listeners.get(event)?.delete(listener);
  }

  private emit(event: TypingEngineEvent, payload?: TypingProgress | Error | string): void {
    this.listeners.get(event)?.forEach((l) => l(payload));
  }

  getIndex(): number {
    return this.index;
  }

  getTotal(): number {
    return this.text.length;
  }

  isRunning(): boolean {
    return this.running && !this.paused && !this.stopped;
  }

  isPaused(): boolean {
    return this.paused;
  }

  getProgress(): TypingProgress {
    const total = this.text.length;
    const remaining = this.text.slice(this.index);
    return {
      index: this.index,
      total,
      charsSent: this.index,
      linesSent: this.linesSent,
      totalLines: total === 0 ? 0 : this.text.split(/\r\n|\r|\n/).length,
      estimatedRemainingMs: estimateDurationMs(remaining, this.speed),
      currentChar: this.text[this.index],
    };
  }

  async start(): Promise<void> {
    if (this.running && !this.paused) {
      throw new Error('Typing session already running');
    }
    this.stopped = false;
    this.paused = false;
    this.running = true;
    if (this.index === 0) this.emit('onStart', this.getProgress());
    await this.loop();
  }

  pause(): void {
    if (!this.running || this.paused) return;
    this.paused = true;
    this.clearTimer();
    this.emit('onPause', this.getProgress());
  }

  async resume(): Promise<void> {
    if (!this.running || !this.paused) return;
    this.paused = false;
    this.emit('onResume', this.getProgress());
    await this.loop();
  }

  stop(): void {
    this.stopped = true;
    this.running = false;
    this.paused = false;
    this.clearTimer();
    this.emit('onStop', this.getProgress());
  }

  async restart(): Promise<void> {
    this.stop();
    this.index = 0;
    this.linesSent = 0;
    this.stopped = false;
    this.paused = false;
    this.running = true;
    this.emit('onStart', this.getProgress());
    await this.loop();
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      this.timer = setTimeout(() => {
        this.timer = null;
        resolve();
      }, ms);
    });
  }

  private async loop(): Promise<void> {
    while (this.running && !this.paused && !this.stopped && this.index < this.text.length) {
      const char = this.text[this.index]!;
      try {
        await this.sendChar(char, this.index);
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        this.running = false;
        this.emit('onError', error);
        return;
      }

      if (char === '\n') this.linesSent += 1;
      this.index += 1;
      const progress = this.getProgress();
      this.emit('onProgress', progress);

      if (this.stopped || this.paused) break;
      if (this.index >= this.text.length) break;

      const delay = clamp(delayForChar(char, this.speed), 0, 60_000);
      if (delay > 0) await this.wait(delay);
      if (this.stopped || this.paused) break;
    }

    if (!this.stopped && !this.paused && this.index >= this.text.length) {
      this.running = false;
      this.emit('onComplete', this.getProgress());
    }
  }
}
