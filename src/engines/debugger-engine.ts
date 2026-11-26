import type { KeyStroke } from './keyboard-layout';

/** Physical modifier keys — WebMKS ignores CDP modifier bitflags alone. */
const MOD_KEYS = {
  shift: { key: 'Shift', code: 'ShiftLeft', keyCode: 16 },
  ctrl: { key: 'Control', code: 'ControlLeft', keyCode: 17 },
  alt: { key: 'Alt', code: 'AltLeft', keyCode: 18 },
  meta: { key: 'Meta', code: 'MetaLeft', keyCode: 91 },
} as const;

export class DebuggerEngine {
  private attachedTabId: number | null = null;

  isAttached(tabId?: number): boolean {
    if (tabId === undefined) return this.attachedTabId !== null;
    return this.attachedTabId === tabId;
  }

  getAttachedTabId(): number | null {
    return this.attachedTabId;
  }

  async attach(tabId: number): Promise<void> {
    if (this.attachedTabId === tabId) return;
    if (this.attachedTabId !== null) {
      await this.detach();
    }
    try {
      await chrome.debugger.attach({ tabId }, '1.3');
      this.attachedTabId = tabId;
      // Bring page forward for input targeting
      try {
        await chrome.debugger.sendCommand({ tabId }, 'Page.bringToFront');
      } catch {
        // optional
      }
    } catch (err) {
      this.attachedTabId = null;
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(`Debugger attachment failed: ${message}`);
    }
  }

  async detach(): Promise<void> {
    if (this.attachedTabId === null) return;
    const tabId = this.attachedTabId;
    this.attachedTabId = null;
    try {
      await chrome.debugger.detach({ tabId });
    } catch {
      // Already detached / tab closed — ignore
    }
  }

  /** Click / focus typical WebMKS canvas so key events reach the VM. */
  async focusConsoleSurface(): Promise<void> {
    if (this.attachedTabId === null) return;
    const tabId = this.attachedTabId;
    try {
      await chrome.debugger.sendCommand({ tabId }, 'Runtime.evaluate', {
        expression: `(() => {
          const canvas = document.querySelector(
            'canvas.wmks-canvas, #wmksContainer canvas, .wmks canvas, canvas[id*="wmks"], canvas[class*="wmks"], canvas'
          );
          if (canvas) {
            canvas.focus?.();
            canvas.click?.();
            const r = canvas.getBoundingClientRect();
            return { ok: true, x: r.left + r.width / 2, y: r.top + r.height / 2 };
          }
          window.focus();
          return { ok: false };
        })()`,
        returnByValue: true,
      });
    } catch {
      // non-fatal
    }
  }

  private async send(params: Record<string, unknown>): Promise<void> {
    if (this.attachedTabId === null) throw new Error('Debugger unavailable');
    await chrome.debugger.sendCommand(
      { tabId: this.attachedTabId },
      'Input.dispatchKeyEvent',
      params,
    );
  }

  private async sendModKey(
    which: keyof typeof MOD_KEYS,
    type: 'rawKeyDown' | 'keyUp',
    modifiers: number,
  ): Promise<void> {
    const m = MOD_KEYS[which];
    await this.send({
      type,
      windowsVirtualKeyCode: m.keyCode,
      nativeVirtualKeyCode: m.keyCode,
      code: m.code,
      key: m.key,
      modifiers,
    });
  }

  /**
   * WebMKS / remote framebuffer path:
   * - Hold real Shift/Ctrl/Alt keys (modifier bitflags alone are ignored)
   * - rawKeyDown/keyUp with key codes only — never attach `text` on keyDown
   * - skip separate `char` events (keyDown+text / keyDown+char both insert → doubles)
   */
  async dispatchStroke(stroke: KeyStroke): Promise<void> {
    if (this.attachedTabId === null) throw new Error('Debugger unavailable');

    const text = stroke.text ?? '';

    if (stroke.unicode && text) {
      await this.send({
        type: 'char',
        text,
        unmodifiedText: text,
        key: text,
      });
      return;
    }

    // CDP modifiers: Alt=1, Ctrl=2, Meta=4, Shift=8
    let modifiers = 0;
    const holdShift = Boolean(stroke.shift);
    const holdCtrl = Boolean(stroke.ctrl);
    const holdAlt = Boolean(stroke.alt || stroke.altGr);
    const holdMeta = Boolean(stroke.meta);

    if (holdAlt) {
      modifiers |= 1;
      await this.sendModKey('alt', 'rawKeyDown', modifiers);
    }
    if (holdCtrl) {
      modifiers |= 2;
      await this.sendModKey('ctrl', 'rawKeyDown', modifiers);
    }
    if (holdMeta) {
      modifiers |= 4;
      await this.sendModKey('meta', 'rawKeyDown', modifiers);
    }
    if (holdShift) {
      modifiers |= 8;
      await this.sendModKey('shift', 'rawKeyDown', modifiers);
    }

    const key = stroke.key;
    const code = stroke.code || 'Unidentified';
    const vk = stroke.keyCode || 0;

    // No `text` on rawKeyDown — Chrome inserts from text and a following char doubles it.
    // WebMKS also types from key codes; text+char produced every character twice.
    const base = {
      windowsVirtualKeyCode: vk,
      nativeVirtualKeyCode: vk,
      code,
      key,
      modifiers,
    };

    await this.send({ type: 'rawKeyDown', ...base });
    await this.send({ type: 'keyUp', ...base });

    if (holdShift) {
      modifiers &= ~8;
      await this.sendModKey('shift', 'keyUp', modifiers);
    }
    if (holdMeta) {
      modifiers &= ~4;
      await this.sendModKey('meta', 'keyUp', modifiers);
    }
    if (holdCtrl) {
      modifiers &= ~2;
      await this.sendModKey('ctrl', 'keyUp', modifiers);
    }
    if (holdAlt) {
      modifiers &= ~1;
      await this.sendModKey('alt', 'keyUp', modifiers);
    }
  }

  async dispatchChar(char: string, stroke: KeyStroke | null): Promise<void> {
    if (char === '\n' || char === '\r') {
      await this.dispatchStroke(
        stroke ?? { key: 'Enter', code: 'Enter', keyCode: 13, text: '\r' },
      );
      return;
    }
    if (char === '\t') {
      await this.dispatchStroke(stroke ?? { key: 'Tab', code: 'Tab', keyCode: 9, text: '\t' });
      return;
    }
    if (stroke) {
      await this.dispatchStroke(stroke);
      return;
    }
    await this.send({
      type: 'char',
      text: char,
      unmodifiedText: char,
      key: char,
    });
  }
}

export const debuggerEngine = new DebuggerEngine();
