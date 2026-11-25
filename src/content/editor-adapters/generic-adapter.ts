import type { InputAdapter } from './types';

function dispatchKey(el: Element, char: string): void {
  const isEnter = char === '\n' || char === '\r';
  const key = isEnter ? 'Enter' : char;
  const opts: KeyboardEventInit = {
    key,
    code: isEnter ? 'Enter' : char.length === 1 ? `Key${char.toUpperCase()}` : 'Unidentified',
    bubbles: true,
    cancelable: true,
    composed: true,
  };
  el.dispatchEvent(new KeyboardEvent('keydown', opts));
  el.dispatchEvent(new KeyboardEvent('keypress', opts));
  if (!isEnter) {
    el.dispatchEvent(
      new InputEvent('beforeinput', {
        bubbles: true,
        cancelable: true,
        inputType: 'insertText',
        data: char,
      }),
    );
  }
  el.dispatchEvent(new KeyboardEvent('keyup', opts));
}

export class GenericInputAdapter implements InputAdapter {
  id = 'input';
  private el: HTMLInputElement;

  constructor(el: HTMLInputElement) {
    this.el = el;
  }

  canHandle(el: Element | null): boolean {
    return !!el && el instanceof HTMLInputElement && el.type !== 'file' && el.type !== 'checkbox';
  }

  verified(): boolean {
    return !this.el.disabled && !this.el.readOnly;
  }

  focus(): void {
    this.el.focus();
  }

  typeChar(char: string): void {
    if (char === '\n') return;
    const start = this.el.selectionStart ?? this.el.value.length;
    const end = this.el.selectionEnd ?? this.el.value.length;
    const value = this.el.value;
    this.el.value = value.slice(0, start) + char + value.slice(end);
    const pos = start + char.length;
    this.el.setSelectionRange(pos, pos);
    dispatchKey(this.el, char);
    this.el.dispatchEvent(new Event('input', { bubbles: true }));
    this.el.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

export function tryCreateInputAdapter(el: Element | null): InputAdapter | null {
  if (el instanceof HTMLInputElement && el.type !== 'file' && el.type !== 'checkbox' && el.type !== 'radio') {
    return new GenericInputAdapter(el);
  }
  return null;
}
