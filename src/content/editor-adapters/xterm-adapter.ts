import type { InputAdapter, OutputAdapter } from './types';

interface XTermBufferLine {
  translateToString: (trimRight?: boolean, startCol?: number, endCol?: number) => string;
}

interface XTermBuffer {
  length: number;
  getLine: (y: number) => XTermBufferLine | undefined;
}

interface XTermBufferNamespace {
  active: XTermBuffer;
  normal?: XTermBuffer;
}

interface XTermLike {
  write?: (data: string) => void;
  paste?: (data: string) => void;
  focus?: () => void;
  input?: (data: string) => void;
  textarea?: HTMLTextAreaElement;
  buffer?: XTermBufferNamespace;
  element?: HTMLElement;
}

function findXterm(win: Window): XTermLike | null {
  const w = win as unknown as Record<string, unknown>;
  const direct = w.term ?? w.terminal ?? w._terminal;
  if (direct && typeof direct === 'object') return direct as XTermLike;

  const el = win.document.querySelector('.xterm');
  if (!el) return null;

  // Walk possible attached instances
  const anyEl = el as HTMLElement & { _xterm?: XTermLike; terminal?: XTermLike };
  if (anyEl._xterm) return anyEl._xterm;
  if (anyEl.terminal) return anyEl.terminal;

  // Parent component refs
  let node: HTMLElement | null = el as HTMLElement;
  while (node) {
    const n = node as HTMLElement & { _xterm?: XTermLike; term?: XTermLike };
    if (n._xterm) return n._xterm;
    if (n.term) return n.term;
    node = node.parentElement;
  }
  return null;
}

export class XtermAdapter implements InputAdapter, OutputAdapter {
  id = 'xterm';
  private term: XTermLike;
  private host: Element;

  constructor(term: XTermLike, host: Element) {
    this.term = term;
    this.host = host;
  }

  canHandle(): boolean {
    return true;
  }

  verified(): boolean {
    return !!(this.term.input || this.term.paste || this.term.textarea || this.term.write);
  }

  focus(): void {
    this.term.focus?.();
    this.term.textarea?.focus();
    (this.host as HTMLElement).focus?.();
  }

  async typeChar(char: string): Promise<void> {
    const data = char === '\r' ? '\n' : char;
    if (typeof this.term.input === 'function') {
      this.term.input(data === '\n' ? '\r' : data);
      return;
    }
    if (typeof this.term.paste === 'function') {
      this.term.paste(data === '\n' ? '\r' : data);
      return;
    }
    if (this.term.textarea) {
      const ta = this.term.textarea;
      ta.focus();
      ta.value = data === '\n' ? '\r' : data;
      ta.dispatchEvent(new InputEvent('input', { bubbles: true, data: ta.value }));
      return;
    }
    throw new Error('xterm input API unavailable');
  }

  readAll(): string {
    const buf = this.term.buffer?.active;
    if (!buf) return '';
    const lines: string[] = [];
    for (let i = 0; i < buf.length; i += 1) {
      const line = buf.getLine(i);
      if (line) lines.push(line.translateToString(true));
    }
    return lines.join('\n');
  }

  readSelection(): string {
    return window.getSelection()?.toString() ?? '';
  }

  supportsLiveCapture(): boolean {
    return !!this.term.buffer?.active;
  }
}

export function tryCreateXtermAdapter(win: Window = window): XtermAdapter | null {
  const term = findXterm(win);
  if (!term) return null;
  const host = term.element ?? win.document.querySelector('.xterm') ?? win.document.body;
  const adapter = new XtermAdapter(term, host);
  if (!adapter.verified()) return null;
  return adapter;
}
