export const EXTENSION_NAME = '📟 Web Console Paste';
export const EXTENSION_VERSION = '1.0.0';

export const DEFAULT_CHAR_DELAY_MS = 30;
export const DEFAULT_LINE_DELAY_MS = 120;
export const DEFAULT_PUNCTUATION_DELAY_MS = 80;
export const DEFAULT_SPECIAL_DELAY_MS = 50;
export const DEFAULT_RANDOM_VARIATION_MS = 10;
export const DEFAULT_OUTPUT_BUFFER_MAX = 200_000;

export const SPEED_PRESETS = {
  verySlow: { cps: 5, labelKey: 'speed.verySlow' },
  slow: { cps: 15, labelKey: 'speed.slow' },
  normal: { cps: 30, labelKey: 'speed.normal' },
  fast: { cps: 60, labelKey: 'speed.fast' },
  veryFast: { cps: 120, labelKey: 'speed.veryFast' },
  custom: { cps: 30, labelKey: 'speed.custom' },
} as const;

export type SpeedPresetId = keyof typeof SPEED_PRESETS;

export const SNIPPET_CATEGORIES = [
  'Linux',
  'Docker',
  'Kubernetes',
  'Networking',
  'Windows',
  'VMware',
  'SQL',
  'Configuration',
  'Custom',
] as const;

export type SnippetCategory = (typeof SNIPPET_CATEGORIES)[number];

export const KEYBOARD_LAYOUTS = [
  'us',
  'uk',
  'de',
  'fr',
  'es',
  'it',
  'fa',
] as const;

export type KeyboardLayoutId = (typeof KEYBOARD_LAYOUTS)[number];

export const STORAGE_KEYS = {
  settings: 'typebridge.settings',
  snippets: 'typebridge.snippets',
} as const;

export const PUNCTUATION_CHARS = new Set([
  '.',
  ',',
  '!',
  '?',
  ';',
  ':',
  '،',
  '؟',
]);
