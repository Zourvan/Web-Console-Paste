import type { InputAdapter, OutputAdapter } from './types';

export class TextareaAdapter implements InputAdapter, OutputAdapter {
  id = 'textarea';
  private el: HTMLTextAreaElement;

  constructor(el: HTMLTextAreaElement) {
    this.el = el;
  }

  canHandle(el: Element | null): boolean {
    return el instanceof HTMLTextAreaElement;
  }

  verified(): boolean {
    return !this.el.disabled && !this.el.readOnly;
  }

  focus(): void {
    this.el.focus();
  }

  typeChar(char: string): void {
    const start = this.el.selectionStart ?? this.el.value.length;
    const end = this.el.selectionEnd ?? this.el.value.length;
    const value = this.el.value;
    const insert = char === '\r' ? '\n' : char;
    this.el.value = value.slice(0, start) + insert + value.slice(end);
    const pos = start + insert.length;
    this.el.setSelectionRange(pos, pos);
    this.el.dispatchEvent(new InputEvent('input', { bubbles: true, data: insert, inputType: 'insertText' }));
  }

  typeText(text: string): void {
    for (const ch of text) this.typeChar(ch);
  }

  readAll(): string {
    return this.el.value;
  }

  readVisible(): string {
    return this.el.value;
  }

  readSelection(): string {
    const start = this.el.selectionStart ?? 0;
    const end = this.el.selectionEnd ?? 0;
    return this.el.value.slice(start, end);
  }

  supportsLiveCapture(): boolean {
    return true;
  }
}

export function tryCreateTextareaAdapter(el: Element | null): TextareaAdapter | null {
  if (el instanceof HTMLTextAreaElement) return new TextareaAdapter(el);
  return null;
}
