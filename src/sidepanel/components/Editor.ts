import { EditorView, lineNumbers, keymap, placeholder as cmPlaceholder } from '@codemirror/view';
import { EditorState, Compartment } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, undo, redo, selectAll } from '@codemirror/commands';
import { json } from '@codemirror/lang-json';
import { countStats } from '@/shared/validators';

export class SidePanelEditor {
  private view: EditorView;
  private lang = new Compartment();
  private onChange: (text: string) => void;

  constructor(host: HTMLElement, onChange: (text: string) => void, placeholderText: string) {
    this.onChange = onChange;
    this.view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: '',
        extensions: [
          lineNumbers(),
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          this.lang.of([]),
          cmPlaceholder(placeholderText),
          EditorView.lineWrapping,
          EditorView.updateListener.of((update) => {
            if (update.docChanged) this.onChange(this.getValue());
          }),
          EditorView.theme({
            '&': { height: '220px', backgroundColor: 'transparent' },
            '.cm-content': { caretColor: 'var(--accent)' },
            '.cm-gutters': {
              backgroundColor: 'transparent',
              color: 'var(--muted)',
              border: 'none',
            },
          }),
        ],
      }),
    });
  }

  getValue(): string {
    return this.view.state.doc.toString();
  }

  setValue(text: string): void {
    this.view.dispatch({
      changes: { from: 0, to: this.view.state.doc.length, insert: text },
    });
  }

  clear(): void {
    this.setValue('');
  }

  undo(): void {
    undo(this.view);
  }

  redo(): void {
    redo(this.view);
  }

  selectAll(): void {
    selectAll(this.view);
  }

  focus(): void {
    this.view.focus();
  }

  setSyntax(mode: 'plain' | 'json'): void {
    this.view.dispatch({
      effects: this.lang.reconfigure(mode === 'json' ? json() : []),
    });
  }

  stats() {
    return countStats(this.getValue());
  }

  destroy(): void {
    this.view.destroy();
  }
}
