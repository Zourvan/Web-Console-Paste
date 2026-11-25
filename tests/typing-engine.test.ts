import { describe, expect, it, vi } from 'vitest';
import {
  TypingEngine,
  baseDelayMs,
  cpsFromSettings,
  delayForChar,
  estimateDurationMs,
} from '@/engines/typing-engine';
import { createDefaultSettings } from '@/shared/validators';

function speed(overrides: Partial<ReturnType<typeof createDefaultSettings>['speed']> = {}) {
  return { ...createDefaultSettings().speed, randomVariationMs: 0, ...overrides };
}

describe('typing speed calculation', () => {
  it('computes cps from settings', () => {
    expect(cpsFromSettings(speed({ mode: 'cps', cps: 50 }))).toBe(50);
    expect(cpsFromSettings(speed({ mode: 'wpm', wpm: 60 }))).toBe(5);
  });

  it('uses char delay for custom preset', () => {
    expect(baseDelayMs(speed({ preset: 'custom', charDelayMs: 40 }))).toBe(40);
  });

  it('adds punctuation and line delays', () => {
    const s = speed({
      charDelayMs: 10,
      preset: 'custom',
      punctuationDelayMs: 20,
      lineDelayMs: 50,
      pauseAfterPunctuation: true,
      pauseBetweenLines: true,
      specialDelayMs: 0,
    });
    expect(delayForChar('.', s)).toBe(30);
    expect(delayForChar('\n', s)).toBe(60);
  });

  it('estimates duration', () => {
    const s = speed({ charDelayMs: 10, preset: 'custom', specialDelayMs: 0, punctuationDelayMs: 0 });
    expect(estimateDurationMs('abcd', s)).toBe(40);
  });
});

describe('TypingEngine pause/resume/stop/progress', () => {
  it('types all characters without skip or duplicate', async () => {
    const sent: string[] = [];
    const engine = new TypingEngine();
    engine.configure({
      text: 'ab\nc',
      speed: speed({ charDelayMs: 1, preset: 'custom', lineDelayMs: 0, specialDelayMs: 0 }),
      sendChar: async (ch) => {
        sent.push(ch);
      },
    });
    await engine.start();
    expect(sent.join('')).toBe('ab\nc');
    expect(engine.getIndex()).toBe(4);
  });

  it('pauses and resumes at exact index', async () => {
    const sent: string[] = [];
    const engine = new TypingEngine();
    engine.configure({
      text: 'abcdef',
      speed: speed({ charDelayMs: 0, preset: 'custom', specialDelayMs: 0, lineDelayMs: 0 }),
      sendChar: async (ch) => {
        sent.push(ch);
        if (sent.length === 3) engine.pause();
      },
    });
    await engine.start();
    expect(engine.isPaused()).toBe(true);
    expect(engine.getIndex()).toBe(3);
    expect(sent.join('')).toBe('abc');
    await engine.resume();
    expect(sent.join('')).toBe('abcdef');
    expect(engine.getIndex()).toBe(6);
  });

  it('stops immediately and emits onStop', async () => {
    const engine = new TypingEngine();
    const stop = vi.fn();
    engine.on('onStop', stop);
    engine.configure({
      text: 'xxxxxxxxxx',
      speed: speed({ charDelayMs: 0, preset: 'custom' }),
      sendChar: async () => {
        engine.stop();
      },
    });
    await engine.start();
    expect(stop).toHaveBeenCalled();
    expect(engine.getIndex()).toBe(1);
  });

  it('rejects overlapping start while running', async () => {
    const engine = new TypingEngine();
    let release!: () => void;
    const blocker = new Promise<void>((r) => {
      release = r;
    });
    engine.configure({
      text: 'ab',
      speed: speed({ charDelayMs: 0, preset: 'custom' }),
      sendChar: async () => blocker,
    });
    const p = engine.start();
    await expect(engine.start()).rejects.toThrow(/already running/);
    release();
    engine.stop();
    await p;
  });
});
