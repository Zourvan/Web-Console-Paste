import type { KeyStroke } from './keyboard-layout';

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

  /**
   * Prefer rawKeyDown/keyUp for canvas/WebMKS remotes; also emit char for text fields.
   */
  async dispatchStroke(stroke: KeyStroke): Promise<void> {
    if (this.attachedTabId === null) throw new Error('Debugger unavailable');

    // CDP modifiers: Alt=1, Ctrl=2, Meta=4, Shift=8
    const modifiers =
      (stroke.alt || stroke.altGr ? 1 : 0) |
      (stroke.ctrl ? 2 : 0) |
      (stroke.meta ? 4 : 0) |
      (stroke.shift ? 8 : 0);

    const text = stroke.text ?? '';
    const key = stroke.key;
    const code = stroke.code || 'Unidentified';
    const vk = stroke.keyCode || (text ? text.charCodeAt(0) : 0);

    if (stroke.unicode && text) {
      // Insert unicode via char event (best-effort for remote consoles)
      await this.send({
        type: 'char',
        text,
        unmodifiedText: text,
        key: text,
      });
      return;
    }

    const base = {
      windowsVirtualKeyCode: vk,
      nativeVirtualKeyCode: vk,
      code,
      key: text || key,
      text: text.length === 1 ? text : '',
      unmodifiedText: text.length === 1 && !stroke.shift ? text : key,
      modifiers,
    };

    await this.send({ type: 'rawKeyDown', ...base });
    if (text && text.length === 1 && text >= ' ') {
      await this.send({ type: 'char', ...base, text, unmodifiedText: text });
    }
    await this.send({ type: 'keyUp', ...base });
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
