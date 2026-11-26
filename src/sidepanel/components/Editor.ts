import { EditorView, lineNumbers, keymap, placeholder as cmPlaceholder } from '@codemirror/view';
import { EditorState, Compartment, Prec } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, undo, redo, selectAll, insertNewline } from '@codemirror/commands';
import { json } from '@codemirror/lang-json';
import { countStats } from '@/shared/validators';

export class SidePanelEditor {
  private view: EditorView;
  private lang = new Compartment();
  private enterKeys = new Compartment();
  private onChange: (text: string) => void;
  private onEnterSend: () => void;
  private sendOnEnter = true;

  constructor(
    host: HTMLElement,
    onChange: (text: string) => void,
    placeholderText: string,
    onEnterSend: () => void = () => undefined,
  ) {
    this.onChange = onChange;
    this.onEnterSend = onEnterSend;
    this.view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: '',
        extensions: [
          lineNumbers(),
          history(),
          // defaultKeymap's Enter is checked early — our send binding must win via Prec.highest
          keymap.of([...defaultKeymap, ...historyKeymap]),
          this.enterKeys.of(this.buildEnterKeymap()),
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

  setSendOnEnter(enabled: boolean): void {
    this.sendOnEnter = enabled;
    this.view.dispatch({
      effects: this.enterKeys.reconfigure(this.buildEnterKeymap()),
    });
  }

  private buildEnterKeymap() {
    // Prec.highest: CM6 checks earlier/higher-priority keymaps first; without this,
    // defaultKeymap Enter (insertNewlineAndIndent) always wins.
    return Prec.highest(
      keymap.of([
        {
          key: 'Enter',
          run: () => {
            if (!this.sendOnEnter) return false;
            this.onEnterSend();
            return true;
          },
        },
        {
          key: 'Shift-Enter',
          run: insertNewline,
        },
      ]),
    );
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
