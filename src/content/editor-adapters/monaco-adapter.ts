import type { InputAdapter, OutputAdapter } from './types';

interface MonacoEditor {
  focus: () => void;
  trigger: (source: string, handlerId: string, payload: unknown) => void;
  getValue: () => string;
  getModel: () => { getValue: () => string } | null;
  getSelection: () => { startLineNumber: number; startColumn: number; endLineNumber: number; endColumn: number } | null;
  executeEdits: (source: string, edits: unknown[]) => void;
  getPosition: () => { lineNumber: number; column: number } | null;
}

function findMonaco(win: Window): MonacoEditor | null {
  const w = win as unknown as Record<string, unknown>;
  const monaco = w.monaco as { editor?: { getEditors?: () => MonacoEditor[] } } | undefined;
  const editors = monaco?.editor?.getEditors?.();
  if (editors && editors.length > 0) return editors[0]!;

  const el = win.document.querySelector('.monaco-editor');
  if (!el) return null;
  return null;
}

export class MonacoAdapter implements InputAdapter, OutputAdapter {
  id = 'monaco';
  private editor: MonacoEditor;

  constructor(editor: MonacoEditor) {
    this.editor = editor;
  }

  canHandle(): boolean {
    return true;
  }

  verified(): boolean {
    return typeof this.editor.trigger === 'function' || typeof this.editor.executeEdits === 'function';
  }

  focus(): void {
    this.editor.focus();
  }

  typeChar(char: string): void {
    this.editor.focus();
    if (char === '\n' || char === '\r') {
      this.editor.trigger('typebridge', 'type', { text: '\n' });
      return;
    }
    if (typeof this.editor.trigger === 'function') {
      this.editor.trigger('typebridge', 'type', { text: char });
      return;
    }
    const pos = this.editor.getPosition();
    if (pos && this.editor.executeEdits) {
      this.editor.executeEdits('typebridge', [
        {
          range: {
            startLineNumber: pos.lineNumber,
            startColumn: pos.column,
            endLineNumber: pos.lineNumber,
            endColumn: pos.column,
          },
          text: char,
          forceMoveMarkers: true,
        },
      ]);
    }
  }

  readAll(): string {
    return this.editor.getValue?.() ?? this.editor.getModel?.()?.getValue?.() ?? '';
  }

  supportsLiveCapture(): boolean {
    return true;
  }
}

export function tryCreateMonacoAdapter(win: Window = window): MonacoAdapter | null {
  const editor = findMonaco(win);
  if (!editor) return null;
  const adapter = new MonacoAdapter(editor);
  return adapter.verified() ? adapter : null;
}
