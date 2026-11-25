import { debuggerEngine } from '@/engines/debugger-engine';
import { findUnsupportedChars, mapCharToStroke } from '@/engines/keyboard-layout';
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
      void this.cleanupDebugger();
      this.emitState();
    });
    this.engine.on('onStop', (p) => {
      this.state = 'stopped';
      this.lastProgress = p as TypingProgress;
      void this.cleanupDebugger();
      this.emitState();
    });
    this.engine.on('onError', (err) => {
      this.state = 'error';
      this.lastError = err instanceof Error ? err.message : String(err);
      void this.cleanupDebugger();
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

  private async cleanupDebugger(): Promise<void> {
    if (this.usingDebugger || debuggerEngine.isAttached()) {
      await debuggerEngine.detach();
    }
    this.usingDebugger = false;
  }

  async start(payload: StartTypingPayload): Promise<{ needsConfirm?: ScriptConfirmPayload } | void> {
    if (this.state === 'running') {
      throw new Error('Typing already in progress');
    }

    const tab = await getActiveTab();
    if (!tab?.id) throw new Error('No active target');

    const capability = await this.probeCapability(tab.id);
    if (!capability.canType && !capability.needsDebugger && !payload.forceDebugger) {
      throw new Error(capability.details || 'Unsupported page');
    }

    const unsupported = findUnsupportedChars(payload.text, payload.keyboardLayout);
    if (unsupported.length > 0) {
      throw new Error(
        `Unsupported keyboard character(s) for layout ${payload.keyboardLayout}: ${unsupported
          .slice(0, 10)
          .map((c) => JSON.stringify(c))
          .join(', ')}`,
      );
    }

    if (payload.script.enabled && payload.script.sendEnterAfterEachLine && !payload.scriptConfirmed) {
      this.pendingStart = payload;
      const confirm = buildScriptConfirmPayload(
        payload.text,
        payload.script,
        payload.speed,
        capability.url,
        capability.adapterId,
      );
      this.broadcast({ type: 'SCRIPT_CONFIRM_REQUIRED', payload: confirm });
      return { needsConfirm: confirm };
    }

    await this.beginTyping(payload, capability, tab.id);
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
