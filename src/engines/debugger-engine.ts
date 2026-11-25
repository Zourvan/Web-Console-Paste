import type { KeyStroke } from './keyboard-layout';
import { strokeToCdpKeyEvents } from './keyboard-layout';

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

  async dispatchStroke(stroke: KeyStroke): Promise<void> {
    if (this.attachedTabId === null) {
      throw new Error('Debugger unavailable');
    }
    const tabId = this.attachedTabId;
    const events = strokeToCdpKeyEvents(stroke);
    for (const params of events) {
      await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchKeyEvent', params);
    }
  }

  async dispatchChar(char: string, stroke: KeyStroke | null): Promise<void> {
    if (stroke) {
      await this.dispatchStroke(stroke);
      return;
    }
    if (this.attachedTabId === null) throw new Error('Debugger unavailable');
    await chrome.debugger.sendCommand({ tabId: this.attachedTabId }, 'Input.dispatchKeyEvent', {
      type: 'char',
      text: char,
      unmodifiedText: char,
      key: char,
    });
  }
}

export const debuggerEngine = new DebuggerEngine();
