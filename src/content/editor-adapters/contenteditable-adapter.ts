import type { InputAdapter, OutputAdapter } from './types';

export class ContenteditableAdapter implements InputAdapter, OutputAdapter {
  id = 'contenteditable';
  private el: HTMLElement;

  constructor(el: HTMLElement) {
    this.el = el;
  }

  canHandle(el: Element | null): boolean {
    return !!el && el instanceof HTMLElement && el.isContentEditable;
  }

  verified(): boolean {
    return this.el.isContentEditable;
  }

  focus(): void {
    this.el.focus();
  }

  typeChar(char: string): void {
    this.el.focus();
    if (char === '\n' || char === '\r') {
      document.execCommand('insertLineBreak');
      return;
    }
    const ok = document.execCommand('insertText', false, char);
    if (!ok) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        range.insertNode(document.createTextNode(char));
        range.collapse(false);
      } else {
        this.el.textContent = (this.el.textContent ?? '') + char;
      }
    }
    this.el.dispatchEvent(new InputEvent('input', { bubbles: true, data: char, inputType: 'insertText' }));
  }

  readAll(): string {
    return this.el.innerText ?? this.el.textContent ?? '';
  }

  readSelection(): string {
    const sel = window.getSelection();
    return sel?.toString() ?? '';
  }

  supportsLiveCapture(): boolean {
    return true;
  }

  verifiedOutput(): boolean {
    return true;
  }
}

export function tryCreateContenteditableAdapter(el: Element | null): ContenteditableAdapter | null {
  if (el instanceof HTMLElement && el.isContentEditable) return new ContenteditableAdapter(el);
  return null;
}
