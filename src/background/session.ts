import { debuggerEngine } from '@/engines/debugger-engine';
import {
  findUnsupportedChars,
  mapCharToStroke,
  type KeyStroke,
} from '@/engines/keyboard-layout';
import { buildScriptConfirmPayload, buildScriptText } from '@/engines/script-engine';
import { TypingEngine } from '@/engines/typing-engine';
import type { StartTypingPayload } from '@/shared/messages';
import type {
  AppSettings,
  CapabilityReport,
  ScriptConfirmPayload,
  TypingProgress,
  TypingSessionSnapshot,
  TypingSessionState,
} from '@/shared/types';
import { createDefaultSettings } from '@/shared/validators';
import { isVsphereWebConsoleUrl, vsphereDebuggerCapability } from '@/shared/vsphere';
import { getActiveTab, sendToTab } from './tab-manager';

type Broadcaster = (msg: unknown) => void;

function shortcutToStrokes(action: string): KeyStroke[] {
  switch (action) {
    case 'enter':
      return [{ key: 'Enter', code: 'Enter', keyCode: 13, text: '\r' }];
    case 'shiftEnter':
      return [{ key: 'Enter', code: 'Enter', keyCode: 13, text: '\r', shift: true }];
    case 'tab':
      return [{ key: 'Tab', code: 'Tab', keyCode: 9, text: '\t' }];
    case 'escape':
      return [{ key: 'Escape', code: 'Escape', keyCode: 27 }];
    case 'backspace':
      return [{ key: 'Backspace', code: 'Backspace', keyCode: 8 }];
    case 'interrupt':
    case 'copy':
      return [{ key: 'c', code: 'KeyC', keyCode: 67, text: 'c', ctrl: true }];
    case 'paste':
      return [{ key: 'v', code: 'KeyV', keyCode: 86, text: 'v', ctrl: true }];
    case 'selectAll':
      return [{ key: 'a', code: 'KeyA', keyCode: 65, text: 'a', ctrl: true }];
    case 'clearLine':
      return [{ key: 'u', code: 'KeyU', keyCode: 85, text: 'u', ctrl: true }];
    case 'eof':
      return [{ key: 'd', code: 'KeyD', keyCode: 68, text: 'd', ctrl: true }];
    case 'suspend':
      return [{ key: 'z', code: 'KeyZ', keyCode: 90, text: 'z', ctrl: true }];
    case 'clearScreen':
      return [{ key: 'l', code: 'KeyL', keyCode: 76, text: 'l', ctrl: true }];
    case 'cad':
      // Ctrl+Alt+Delete — critical for VMware login / lock screens
      return [{ key: 'Delete', code: 'Delete', keyCode: 46, ctrl: true, alt: true }];
    case 'ctrlAltBackspace':
      return [{ key: 'Backspace', code: 'Backspace', keyCode: 8, ctrl: true, alt: true }];
    case 'ctrlAltF2':
      return [{ key: 'F2', code: 'F2', keyCode: 113, ctrl: true, alt: true }];
    default:
      throw new Error('Unsupported shortcut');
  }
}

export class TypingSessionController {
  private engine = new TypingEngine();
  private state: TypingSessionState = 'idle';
  private boundTabId: number | null = null;
  private lastProgress: TypingProgress | null = null;
  private lastError: string | undefined;
  private pendingStart: StartTypingPayload | null = null;
  private settings: AppSettings = createDefaultSettings();
  private broadcast: Broadcaster;
  private usingDebugger = false;
  /** Sync gate so two Enter/Send clicks cannot both pass before state becomes running. */
  private startInFlight = false;

  constructor(broadcast: Broadcaster) {
    this.broadcast = broadcast;
    this.wireEngine();
  }

  setSettings(settings: AppSettings): void {
    this.settings = settings;
  }

  getSnapshot(): TypingSessionSnapshot {
    return {
      state: this.state,
      progress: this.lastProgress,
      error: this.lastError,
      boundTabId: this.boundTabId,
      debuggerAttached: debuggerEngine.isAttached(this.boundTabId ?? undefined),
    };
  }

  private wireEngine(): void {
    this.engine.on('onStart', (p) => {
      this.state = 'running';
      this.lastProgress = p as TypingProgress;
      this.emitState();
    });
    this.engine.on('onProgress', (p) => {
      this.lastProgress = p as TypingProgress;
      this.broadcast({ type: 'TYPING_PROGRESS', payload: p });
      this.emitState();
    });
    this.engine.on('onPause', (p) => {
      this.state = 'paused';
      this.lastProgress = p as TypingProgress;
      this.emitState();
    });
    this.engine.on('onResume', (p) => {
      this.state = 'running';
      this.lastProgress = p as TypingProgress;
      this.emitState();
    });
    this.engine.on('onComplete', (p) => {
      this.state = 'completed';
      this.lastProgress = p as TypingProgress;
      // Keep debugger attached — Chrome's infobar reappears on every re-attach.
      // User detaches explicitly (or tab close/reload cleans up).
      this.emitState();
    });
    this.engine.on('onStop', (p) => {
      this.state = 'stopped';
      this.lastProgress = p as TypingProgress;
      this.emitState();
    });
    this.engine.on('onError', (err) => {
      this.state = 'error';
      this.lastError = err instanceof Error ? err.message : String(err);
      this.emitState();
    });
  }

  private emitState(): void {
    this.broadcast({ type: 'TYPING_STATE', payload: this.getSnapshot() });
  }

  async probeCapability(tabId?: number): Promise<CapabilityReport> {
    const active = await getActiveTab();
    const id = tabId ?? active?.id;
    if (!id) {
      return {
        tabId: -1,
        url: '',
        title: '',
        adapterId: 'none',
        canType: false,
        canReadOutput: false,
        needsDebugger: false,
        verified: false,
        details: 'No active target',
      };
    }
    const url = active?.url ?? '';
    const title = active?.title ?? '';

    // URL-level detection works even if the content script errors in a console frame
    if (isVsphereWebConsoleUrl(url, title)) {
      const res = await sendToTab<CapabilityReport>(id, { type: 'GET_CAPABILITY' });
      if (res.ok && res.payload?.canType && res.payload.verified) {
        return { ...res.payload, tabId: id };
      }
      return vsphereDebuggerCapability(id, url, title);
    }

    const res = await sendToTab<CapabilityReport>(id, { type: 'GET_CAPABILITY' });
    if (!res.ok || !res.payload) {
      return {
        tabId: id,
        url,
        title,
        adapterId: 'none',
        canType: false,
        canReadOutput: false,
        needsDebugger: false,
        verified: false,
        details: res.error || 'Unsupported page',
      };
    }
    return { ...res.payload, tabId: id };
  }

  async attachDebugger(tabId?: number): Promise<void> {
    const tab = tabId ? { id: tabId } : await getActiveTab();
    if (!tab?.id) throw new Error('No active target');
    await debuggerEngine.attach(tab.id);
    this.usingDebugger = true;
    this.boundTabId = tab.id;
    this.emitState();
  }

  async detachDebugger(): Promise<void> {
    await this.cleanupDebugger();
    this.emitState();
  }

  /** Send a short chord to the bound/active console (Enter, Ctrl+C, CAD, etc.). */
  async dispatchShortcut(action: string): Promise<void> {
    const tab = await getActiveTab();
    if (!tab?.id) throw new Error('No active target');

    const capability = await this.probeCapability(tab.id);
    if (!capability.canType && !capability.needsDebugger) {
      throw new Error(capability.details || 'Unsupported page');
    }

    let useDbg = capability.needsDebugger || this.usingDebugger || debuggerEngine.isAttached(tab.id);

    // Auto-attach for vSphere / debugger-required targets (no manual step)
    if (useDbg && !debuggerEngine.isAttached(tab.id)) {
      await debuggerEngine.attach(tab.id);
      this.usingDebugger = true;
      this.boundTabId = tab.id;
      this.emitState();
    }

    // Combos that only work reliably via CDP on remote consoles
    const debuggerOnly = new Set([
      'cad',
      'ctrlAltBackspace',
      'ctrlAltF2',
      'interrupt',
      'eof',
      'suspend',
      'clearScreen',
      'clearLine',
      'escape',
      'tab',
      'backspace',
      'copy',
      'paste',
      'selectAll',
    ]);
    if (debuggerOnly.has(action) && !debuggerEngine.isAttached(tab.id)) {
      await debuggerEngine.attach(tab.id);
      this.usingDebugger = true;
      this.boundTabId = tab.id;
      this.emitState();
      useDbg = true;
    }

    if (useDbg || debuggerEngine.isAttached(tab.id)) {
      await debuggerEngine.focusConsoleSurface();
      const strokes = shortcutToStrokes(action);
      for (const stroke of strokes) {
        await debuggerEngine.dispatchStroke(stroke);
      }
      return;
    }

    // Non-debugger targets: map a few safe actions via TYPE_CHAR
    if (action === 'enter' || action === 'shiftEnter') {
      const res = await sendToTab(tab.id, {
        type: 'TYPE_CHAR',
        payload: { char: '\n', layout: this.settings.keyboardLayout },
      });
      if (!res.ok) throw new Error(res.error || 'Shortcut failed');
      return;
    }
    if (action === 'tab') {
      const res = await sendToTab(tab.id, {
        type: 'TYPE_CHAR',
        payload: { char: '\t', layout: this.settings.keyboardLayout },
      });
      if (!res.ok) throw new Error(res.error || 'Shortcut failed');
      return;
    }
    throw new Error('Shortcut unsupported for this target without Debugger');
  }

  private async cleanupDebugger(): Promise<void> {
    if (this.usingDebugger || debuggerEngine.isAttached()) {
      await debuggerEngine.detach();
    }
    this.usingDebugger = false;
  }

  async start(payload: StartTypingPayload): Promise<{ needsConfirm?: ScriptConfirmPayload } | void> {
    // Lock synchronously before any await — prevents double-start races (Enter/Send).
    if (this.state === 'running' || this.startInFlight) {
      throw new Error('Typing already in progress');
    }
    this.startInFlight = true;

    try {
      const tab = await getActiveTab();
      if (!tab?.id) throw new Error('No active target');

      const capability = await this.probeCapability(tab.id);
      if (!capability.canType && !capability.needsDebugger && !payload.forceDebugger) {
        throw new Error(capability.details || 'Unsupported page');
      }

      // Normalize CRLF so `\r`+`\n` are not typed as two Enter keystrokes
      const normalized: StartTypingPayload = {
        ...payload,
        text: payload.text.replace(/\r\n/g, '\n').replace(/\r/g, '\n'),
      };

      const unsupported = findUnsupportedChars(normalized.text, normalized.keyboardLayout);
      if (unsupported.length > 0) {
        throw new Error(
          `Unsupported keyboard character(s) for layout ${normalized.keyboardLayout}: ${unsupported
            .slice(0, 10)
            .map((c) => JSON.stringify(c))
            .join(', ')}`,
        );
      }

      // No confirmation modal — Send/Start begin typing immediately.
      this.pendingStart = null;
      await this.beginTyping(normalized, capability, tab.id);
    } finally {
      this.startInFlight = false;
    }
  }

  async confirmScript(confirmed: boolean): Promise<void> {
    if (!confirmed) {
      this.pendingStart = null;
      this.state = 'idle';
      this.emitState();
      return;
    }
    if (!this.pendingStart) throw new Error('No pending script confirmation');
    const payload = { ...this.pendingStart, scriptConfirmed: true };
    this.pendingStart = null;
    await this.start(payload);
  }

  private async beginTyping(
    payload: StartTypingPayload,
    capability: CapabilityReport,
    tabId: number,
  ): Promise<void> {
    this.boundTabId = tabId;
    this.lastError = undefined;
    this.state = 'running';

    const needsDbg =
      payload.forceDebugger || capability.needsDebugger || !capability.canType;
    if (needsDbg) {
      if (!debuggerEngine.isAttached(tabId)) {
        throw new Error('Debugger attachment required — attach debugger first');
      }
      this.usingDebugger = true;
      await debuggerEngine.focusConsoleSurface();
    }

    const { expanded } = buildScriptText(payload.text, payload.script);

    this.engine.configure({
      text: expanded,
      speed: payload.speed,
      // Always apply — even when Script Mode expansion is off (Send path).
      // After Enter on a finished command (no trailing `\`), wait so apt/etc. can finish.
      newlineWait: {
        waitAfterCommandMs: payload.script.delayBetweenCommandsMs,
        waitBetweenLinesMs: payload.script.delayBetweenLinesMs,
      },
      sendChar: async (char) => {
        // Guard: never type into another tab
        const active = await getActiveTab();
        if (!active?.id || active.id !== this.boundTabId) {
          throw new Error('Tab changed');
        }

        const stroke = mapCharToStroke(char, payload.keyboardLayout);
        if (!stroke) throw new Error(`Unsupported keyboard character: ${JSON.stringify(char)}`);

        if (this.usingDebugger) {
          await debuggerEngine.dispatchChar(char, stroke);
          return;
        }

        const res = await sendToTab(tabId, {
          type: 'TYPE_CHAR',
          payload: { char, layout: payload.keyboardLayout },
        });
        if (!res.ok) throw new Error(res.error || 'Type failed');
      },
    });

    this.emitState();
    await this.engine.start();
  }

  pause(): void {
    this.engine.pause();
  }

  async resume(): Promise<void> {
    await this.engine.resume();
  }

  stop(): void {
    this.engine.stop();
  }

  async restart(): Promise<void> {
    await this.engine.restart();
  }

  async handleTabChange(activeTabId: number): Promise<void> {
    if (this.boundTabId === null) return;
    if (activeTabId !== this.boundTabId && (this.state === 'running' || this.state === 'paused')) {
      if (this.settings.pauseOnTabSwitch) {
        this.pause();
        this.broadcast({
          type: 'ERROR',
          payload: { code: 'TAB_CHANGED', message: 'Tab changed — typing paused' },
        });
      } else {
        this.stop();
        this.broadcast({
          type: 'ERROR',
          payload: { code: 'TAB_CHANGED', message: 'Tab changed — typing stopped' },
        });
      }
    }
  }

  async handleReload(tabId: number): Promise<void> {
    if (this.boundTabId !== tabId) return;
    if (this.state === 'running' || this.state === 'paused') {
      this.stop();
      this.lastError = 'Target page reloaded';
      this.broadcast({
        type: 'ERROR',
        payload: { code: 'TARGET_RELOADED', message: 'Target page reloaded' },
      });
    }
    await this.cleanupDebugger();
  }

  async handleTabRemoved(tabId: number): Promise<void> {
    if (this.boundTabId !== tabId) return;
    this.stop();
    await this.cleanupDebugger();
    this.boundTabId = null;
  }
}
