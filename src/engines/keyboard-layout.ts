import type { KeyboardLayoutId } from '@/shared/constants';

export interface KeyStroke {
  key: string;
  code: string;
  keyCode: number;
  text?: string;
  shift?: boolean;
  alt?: boolean;
  altGr?: boolean;
  ctrl?: boolean;
  meta?: boolean;
  unicode?: boolean;
}

/** US QWERTY shifted punctuation */
const US_SHIFT: Record<string, string> = {
  '!': '1',
  '@': '2',
  '#': '3',
  $: '4',
  '%': '5',
  '^': '6',
  '&': '7',
  '*': '8',
  '(': '9',
  ')': '0',
  _: '-',
  '+': '=',
  '{': '[',
  '}': ']',
  '|': '\\',
  ':': ';',
  '"': "'",
  '<': ',',
  '>': '.',
  '?': '/',
  '~': '`',
};

const CODE_BY_KEY: Record<string, string> = {
  a: 'KeyA',
  b: 'KeyB',
  c: 'KeyC',
  d: 'KeyD',
  e: 'KeyE',
  f: 'KeyF',
  g: 'KeyG',
  h: 'KeyH',
  i: 'KeyI',
  j: 'KeyJ',
  k: 'KeyK',
  l: 'KeyL',
  m: 'KeyM',
  n: 'KeyN',
  o: 'KeyO',
  p: 'KeyP',
  q: 'KeyQ',
  r: 'KeyR',
  s: 'KeyS',
  t: 'KeyT',
  u: 'KeyU',
  v: 'KeyV',
  w: 'KeyW',
  x: 'KeyX',
  y: 'KeyY',
  z: 'KeyZ',
  '0': 'Digit0',
  '1': 'Digit1',
  '2': 'Digit2',
  '3': 'Digit3',
  '4': 'Digit4',
  '5': 'Digit5',
  '6': 'Digit6',
  '7': 'Digit7',
  '8': 'Digit8',
  '9': 'Digit9',
  ' ': 'Space',
  Enter: 'Enter',
  '\n': 'Enter',
  Tab: 'Tab',
  '\t': 'Tab',
  Backspace: 'Backspace',
  Escape: 'Escape',
  '-': 'Minus',
  '=': 'Equal',
  '[': 'BracketLeft',
  ']': 'BracketRight',
  '\\': 'Backslash',
  ';': 'Semicolon',
  "'": 'Quote',
  ',': 'Comma',
  '.': 'Period',
  '/': 'Slash',
  '`': 'Backquote',
};

/**
 * Windows virtual-key codes for CDP `windowsVirtualKeyCode`.
 * OEM punctuation must NOT use ASCII (e.g. '-' is ASCII 45 but VK_OEM_MINUS is 189).
 * Wrong VKs are dropped by WebMKS — that is why `-y` became `y`.
 */
const KEY_CODES: Record<string, number> = {
  Enter: 13,
  '\n': 13,
  Tab: 9,
  '\t': 9,
  Backspace: 8,
  Escape: 27,
  ' ': 32,
  '-': 189, // VK_OEM_MINUS
  '=': 187, // VK_OEM_PLUS
  '[': 219, // VK_OEM_4
  ']': 221, // VK_OEM_6
  '\\': 220, // VK_OEM_5
  ';': 186, // VK_OEM_1
  "'": 222, // VK_OEM_7
  ',': 188, // VK_OEM_COMMA
  '.': 190, // VK_OEM_PERIOD
  '/': 191, // VK_OEM_2
  '`': 192, // VK_OEM_3
};

function vkForUnshiftedKey(base: string): number {
  if (KEY_CODES[base] !== undefined) return KEY_CODES[base]!;
  if (/^[0-9]$/.test(base)) return base.charCodeAt(0);
  if (/^[a-z]$/.test(base)) return base.toUpperCase().charCodeAt(0);
  return base.charCodeAt(0);
}

function letterStroke(ch: string): KeyStroke {
  const lower = ch.toLowerCase();
  return {
    key: lower,
    code: CODE_BY_KEY[lower] ?? `Key${lower.toUpperCase()}`,
    keyCode: lower.toUpperCase().charCodeAt(0),
    text: ch,
    shift: ch !== lower,
  };
}

function usMap(char: string): KeyStroke | null {
  if (char === '\n' || char === '\r') {
    return { key: 'Enter', code: 'Enter', keyCode: 13, text: '\n' };
  }
  if (char === '\t') {
    return { key: 'Tab', code: 'Tab', keyCode: 9, text: '\t' };
  }
  if (char === ' ') {
    return { key: ' ', code: 'Space', keyCode: 32, text: ' ' };
  }
  if (/^[a-zA-Z]$/.test(char)) return letterStroke(char);
  if (/^[0-9]$/.test(char)) {
    return {
      key: char,
      code: CODE_BY_KEY[char]!,
      keyCode: char.charCodeAt(0),
      text: char,
    };
  }
  if (US_SHIFT[char]) {
    const base = US_SHIFT[char]!;
    return {
      key: base,
      code: CODE_BY_KEY[base] ?? 'Unidentified',
      keyCode: vkForUnshiftedKey(base),
      text: char,
      shift: true,
    };
  }
  if (CODE_BY_KEY[char]) {
    return {
      key: char,
      code: CODE_BY_KEY[char],
      keyCode: vkForUnshiftedKey(char),
      text: char,
    };
  }
  return null;
}

/** German: some common symbols differ; fall back to unicode insert when unknown */
const DE_EXTRA: Record<string, KeyStroke> = {
  ö: { key: 'ö', code: 'Semicolon', keyCode: 186, text: 'ö' },
  Ö: { key: 'ö', code: 'Semicolon', keyCode: 186, text: 'Ö', shift: true },
  ä: { key: 'ä', code: 'Quote', keyCode: 222, text: 'ä' },
  Ä: { key: 'ä', code: 'Quote', keyCode: 222, text: 'Ä', shift: true },
  ü: { key: 'ü', code: 'BracketLeft', keyCode: 219, text: 'ü' },
  Ü: { key: 'ü', code: 'BracketLeft', keyCode: 219, text: 'Ü', shift: true },
  ß: { key: 'ß', code: 'Minus', keyCode: 189, text: 'ß' },
};

const FR_EXTRA: Record<string, KeyStroke> = {
  é: { key: 'é', code: 'Digit2', keyCode: 50, text: 'é' },
  è: { key: 'è', code: 'Digit7', keyCode: 55, text: 'è' },
  à: { key: 'à', code: 'Digit0', keyCode: 48, text: 'à' },
  ç: { key: 'ç', code: 'Digit9', keyCode: 57, text: 'ç' },
 ù: { key: 'ù', code: 'Quote', keyCode: 222, text: 'ù' },
};

const FA_COMMON =
  'ابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی۱۲۳۴۵۶۷۸۹۰،؟‌';

function persianStroke(char: string): KeyStroke {
  return {
    key: char,
    code: 'Unidentified',
    keyCode: char.charCodeAt(0),
    text: char,
    unicode: true,
  };
}

export function mapCharToStroke(
  char: string,
  layout: KeyboardLayoutId,
): KeyStroke | null {
  if (layout === 'fa') {
    if (char === '\n' || char === '\r' || char === '\t' || char === ' ') {
      return usMap(char);
    }
    // Persian letters / digits → unicode insertion path
    if (FA_COMMON.includes(char) || /[\u0600-\u06FF]/.test(char)) {
      return persianStroke(char);
    }
    // Allow ASCII via US physical mapping when typing Latin on FA layout session
    return usMap(char) ?? persianStroke(char);
  }

  if (layout === 'de' && DE_EXTRA[char]) return DE_EXTRA[char]!;
  if (layout === 'fr' && FR_EXTRA[char]) return FR_EXTRA[char]!;

  // UK: #/~ swap approximations — use US map + unicode for unmatched
  const mapped = usMap(char);
  if (mapped) return mapped;

  // Non-ASCII letters (accents etc.) → unicode path when layout cannot represent
  if (/[^\x00-\x7F]/.test(char)) {
    return {
      key: char,
      code: 'Unidentified',
      keyCode: char.charCodeAt(0),
      text: char,
      unicode: true,
    };
  }

  return null;
}

export function findUnsupportedChars(
  text: string,
  layout: KeyboardLayoutId,
): string[] {
  const bad: string[] = [];
  const seen = new Set<string>();
  for (const ch of text) {
    if (seen.has(ch)) continue;
    const stroke = mapCharToStroke(ch, layout);
    if (!stroke) {
      seen.add(ch);
      bad.push(ch);
    }
  }
  return bad;
}

export function strokeToCdpKeyEvents(stroke: KeyStroke): Array<Record<string, unknown>> {
  if (stroke.unicode && stroke.text) {
    return [
      {
        type: 'char',
        text: stroke.text,
        unmodifiedText: stroke.text,
        key: stroke.text,
      },
    ];
  }

  // Mirror DebuggerEngine: explicit modifier keys, no text on keyDown, no char event
  // (text-on-keyDown + char double-inserts; WebMKS ignores modifier bitflags alone).
  const events: Array<Record<string, unknown>> = [];
  let modifiers = 0;

  const pushMod = (key: string, code: string, keyCode: number, bit: number, down: boolean) => {
    if (down) modifiers |= bit;
    else modifiers &= ~bit;
    events.push({
      type: down ? 'rawKeyDown' : 'keyUp',
      windowsVirtualKeyCode: keyCode,
      nativeVirtualKeyCode: keyCode,
      code,
      key,
      modifiers,
    });
  };

  if (stroke.alt || stroke.altGr) pushMod('Alt', 'AltLeft', 18, 1, true);
  if (stroke.ctrl) pushMod('Control', 'ControlLeft', 17, 2, true);
  if (stroke.meta) pushMod('Meta', 'MetaLeft', 91, 4, true);
  if (stroke.shift) pushMod('Shift', 'ShiftLeft', 16, 8, true);

  const base = {
    windowsVirtualKeyCode: stroke.keyCode,
    nativeVirtualKeyCode: stroke.keyCode,
    code: stroke.code,
    key: stroke.key,
    modifiers,
  };
  events.push({ type: 'rawKeyDown', ...base });
  events.push({ type: 'keyUp', ...base });

  if (stroke.shift) pushMod('Shift', 'ShiftLeft', 16, 8, false);
  if (stroke.meta) pushMod('Meta', 'MetaLeft', 91, 4, false);
  if (stroke.ctrl) pushMod('Control', 'ControlLeft', 17, 2, false);
  if (stroke.alt || stroke.altGr) pushMod('Alt', 'AltLeft', 18, 1, false);

  return events;
}
