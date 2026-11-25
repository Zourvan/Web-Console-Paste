import type { InputAdapter, OutputAdapter } from './types';

interface AceEditor {
  focus: () => void;
  insert: (text: string) => void;
  getValue: () => string;
  getSelectedText: () => string;
}

function findAce(win: Window): AceEditor | null {
  const w = win as unknown as Record<string, unknown>;
  const ace = w.ace as { edit?: (el: Element) => AceEditor } | undefined;
  const el = win.document.querySelector('.ace_editor');
  if (el && ace?.edit) {
    try {
      return ace.edit(el);
    } catch {
      return null;
    }
  }
  return null;
}

export class AceAdapter implements InputAdapter, OutputAdapter {
  id = 'ace';
  private editor: AceEditor;

  constructor(editor: AceEditor) {
    this.editor = editor;
  }

  canHandle(): boolean {
    return true;
  }

  verified(): boolean {
    return typeof this.editor.insert === 'function';
  }

  focus(): void {
    this.editor.focus();
  }

  typeChar(char: string): void {
    this.editor.focus();
    this.editor.insert(char === '\r' ? '\n' : char);
  }

  readAll(): string {
    return this.editor.getValue();
  }

  readSelection(): string {
    return this.editor.getSelectedText?.() ?? '';
  }

  supportsLiveCapture(): boolean {
    return true;
  }
}

export function tryCreateAceAdapter(win: Window = window): AceAdapter | null {
  const editor = findAce(win);
  if (!editor) return null;
  const adapter = new AceAdapter(editor);
  return adapter.verified() ? adapter : null;
}
