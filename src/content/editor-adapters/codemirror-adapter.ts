import type { InputAdapter, OutputAdapter } from './types';

interface CodeMirror5 {
  focus: () => void;
  getValue: () => string;
  getSelection: () => string;
  replaceSelection: (text: string, collapse?: string) => void;
  getCursor: () => unknown;
}

interface CodeMirror6View {
  focus: () => void;
  state: { doc: { toString: () => string }; selection: { main: { from: number; to: number } } };
  dispatch: (tr: unknown) => void;
}

function findCM5(win: Window): CodeMirror5 | null {
  const el = win.document.querySelector('.CodeMirror') as (HTMLElement & { CodeMirror?: CodeMirror5 }) | null;
  if (el?.CodeMirror) return el.CodeMirror;
  const w = win as unknown as Record<string, unknown>;
  if (w.CodeMirror && typeof w.CodeMirror === 'object') return null;
  return null;
}

function findCM6(win: Window): CodeMirror6View | null {
  const el = win.document.querySelector('.cm-editor') as HTMLElement & { cmView?: CodeMirror6View } | null;
  if (el?.cmView) return el.cmView;
  return null;
}

export class CodeMirrorAdapter implements InputAdapter, OutputAdapter {
  id = 'codemirror';
  private cm5: CodeMirror5 | null;
  private cm6: CodeMirror6View | null;

  constructor(cm5: CodeMirror5 | null, cm6: CodeMirror6View | null) {
    this.cm5 = cm5;
    this.cm6 = cm6;
  }

  canHandle(): boolean {
    return !!(this.cm5 || this.cm6);
  }

  verified(): boolean {
    return this.canHandle();
  }

  focus(): void {
    this.cm5?.focus();
    this.cm6?.focus();
  }

  typeChar(char: string): void {
    if (this.cm5) {
      this.cm5.focus();
      this.cm5.replaceSelection(char === '\r' ? '\n' : char, 'end');
      return;
    }
    if (this.cm6) {
      const { from, to } = this.cm6.state.selection.main;
      const insert = char === '\r' ? '\n' : char;
      this.cm6.dispatch({
        changes: { from, to, insert },
        selection: { anchor: from + insert.length },
      });
    }
  }

  readAll(): string {
    if (this.cm5) return this.cm5.getValue();
    if (this.cm6) return this.cm6.state.doc.toString();
    return '';
  }

  readSelection(): string {
    if (this.cm5) return this.cm5.getSelection();
    if (this.cm6) {
      const { from, to } = this.cm6.state.selection.main;
      return this.cm6.state.doc.toString().slice(from, to);
    }
    return '';
  }

  supportsLiveCapture(): boolean {
    return true;
  }
}

export function tryCreateCodeMirrorAdapter(win: Window = window): CodeMirrorAdapter | null {
  const cm5 = findCM5(win);
  const cm6 = findCM6(win);
  if (!cm5 && !cm6) return null;
  return new CodeMirrorAdapter(cm5, cm6);
}
