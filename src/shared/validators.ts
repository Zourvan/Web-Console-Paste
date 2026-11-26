import {
  DEFAULT_CHAR_DELAY_MS,
  DEFAULT_LINE_DELAY_MS,
  DEFAULT_OUTPUT_BUFFER_MAX,
  DEFAULT_PUNCTUATION_DELAY_MS,
  DEFAULT_RANDOM_VARIATION_MS,
  DEFAULT_SPECIAL_DELAY_MS,
  KEYBOARD_LAYOUTS,
} from './constants';
import type { AppSettings, Snippet } from './types';

export function createDefaultSettings(): AppSettings {
  return {
    speed: {
      mode: 'cps',
      preset: 'normal',
      cps: 30,
      wpm: 60,
      charDelayMs: DEFAULT_CHAR_DELAY_MS,
      lineDelayMs: DEFAULT_LINE_DELAY_MS,
      punctuationDelayMs: DEFAULT_PUNCTUATION_DELAY_MS,
      specialDelayMs: DEFAULT_SPECIAL_DELAY_MS,
      randomVariationMs: DEFAULT_RANDOM_VARIATION_MS,
      pauseAfterPunctuation: true,
      pauseBetweenLines: true,
    },
    script: {
      enabled: false,
      delayBetweenLinesMs: 200,
      // Wait after a finished command (Enter on a non-`\` line) before typing more.
      // apt update often needs several seconds.
      delayBetweenCommandsMs: 5000,
      sendEnterAfterEachLine: true,
      sendEnterAfterFinalLine: true,
      sendLineBreakWithoutEnter: false,
    },
    keyboardLayout: 'us',
    sendOnEnter: true,
    pauseOnTabSwitch: true,
    pauseOnFocusLoss: true,
    theme: 'dark',
    editorFontSize: 13,
    editorFontFamily: '"JetBrains Mono", "Fira Code", Consolas, monospace',
    language: 'en',
    allowedWebsites: [],
    syncSnippets: false,
    outputBufferMax: DEFAULT_OUTPUT_BUFFER_MAX,
    autoScrollOutput: true,
    wordWrapOutput: false,
  };
}

export function isKeyboardLayout(value: unknown): boolean {
  return typeof value === 'string' && (KEYBOARD_LAYOUTS as readonly string[]).includes(value);
}

export function sanitizeSettings(input: Partial<AppSettings> | null | undefined): AppSettings {
  const defaults = createDefaultSettings();
  if (!input) return defaults;

  return {
    ...defaults,
    ...input,
    speed: { ...defaults.speed, ...(input.speed ?? {}) },
    script: (() => {
      const script = { ...defaults.script, ...(input.script ?? {}) };
      // Migrate legacy 400ms default that raced ahead of apt/long commands
      if (script.delayBetweenCommandsMs === 400) {
        script.delayBetweenCommandsMs = defaults.script.delayBetweenCommandsMs;
      }
      return script;
    })(),
    keyboardLayout: isKeyboardLayout(input.keyboardLayout)
      ? (input.keyboardLayout as AppSettings['keyboardLayout'])
      : defaults.keyboardLayout,
    sendOnEnter:
      typeof input.sendOnEnter === 'boolean' ? input.sendOnEnter : defaults.sendOnEnter,
    allowedWebsites: Array.isArray(input.allowedWebsites)
      ? input.allowedWebsites.filter((s) => typeof s === 'string')
      : defaults.allowedWebsites,
  };
}

export function validateSnippet(raw: Partial<Snippet>): Snippet | null {
  if (!raw.id || !raw.title || typeof raw.content !== 'string') return null;
  return {
    id: String(raw.id),
    title: String(raw.title).slice(0, 200),
    content: String(raw.content),
    category: (raw.category as Snippet['category']) || 'Custom',
    favorite: Boolean(raw.favorite),
    order: Number.isFinite(raw.order) ? Number(raw.order) : 0,
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

export function countStats(text: string): {
  characters: number;
  words: number;
  lines: number;
} {
  const characters = text.length;
  const lines = text.length === 0 ? 0 : text.split(/\r\n|\r|\n/).length;
  const words = text.trim() === '' ? 0 : text.trim().split(/\s+/).length;
  return { characters, words, lines };
}
