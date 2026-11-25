import { STORAGE_KEYS } from '@/shared/constants';
import type { IncomingMessage, StartTypingPayload } from '@/shared/messages';
import type { AppSettings, Snippet } from '@/shared/types';
import { createDefaultSettings, sanitizeSettings } from '@/shared/validators';
import { registerCommands } from './command-handler';
import { TypingSessionController } from './session';
import { getActiveTab, onActivated, onTabRemoved, onTabUpdated, sendToTab } from './tab-manager';

function broadcast(message: unknown): void {
  chrome.runtime.sendMessage(message).catch(() => undefined);
}

const session = new TypingSessionController(broadcast);

async function loadSettings(): Promise<AppSettings> {
  const data = await chrome.storage.local.get(STORAGE_KEYS.settings);
  const settings = sanitizeSettings(data[STORAGE_KEYS.settings] as Partial<AppSettings>);
  session.setSettings(settings);
  return settings;
}

async function saveSettings(settings: AppSettings): Promise<AppSettings> {
  const clean = sanitizeSettings(settings);
  await chrome.storage.local.set({ [STORAGE_KEYS.settings]: clean });
  session.setSettings(clean);
  return clean;
}

async function loadSnippets(): Promise<Snippet[]> {
  const data = await chrome.storage.local.get(STORAGE_KEYS.snippets);
  const list = data[STORAGE_KEYS.snippets];
  return Array.isArray(list) ? (list as Snippet[]) : [];
}

async function saveSnippets(snippets: Snippet[]): Promise<Snippet[]> {
  await chrome.storage.local.set({ [STORAGE_KEYS.snippets]: snippets });
  return snippets;
}

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  const existing = await chrome.storage.local.get(STORAGE_KEYS.settings);
  if (!existing[STORAGE_KEYS.settings]) {
    await chrome.storage.local.set({ [STORAGE_KEYS.settings]: createDefaultSettings() });
  }
});

chrome.runtime.onStartup.addListener(async () => {
  await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  await loadSettings();
});

registerCommands(session);

onActivated((tabId) => {
  void session.handleTabChange(tabId);
  broadcast({ type: 'TAB_CHANGED', payload: { tabId } });
});

onTabUpdated((tabId, changeInfo) => {
  if (changeInfo.status === 'loading') {
    void session.handleReload(tabId);
  }
});

onTabRemoved((tabId) => {
  void session.handleTabRemoved(tabId);
});

chrome.debugger.onDetach.addListener(() => {
  broadcast({
    type: 'TYPING_STATE',
    payload: session.getSnapshot(),
  });
});

chrome.runtime.onMessage.addListener((message: IncomingMessage | { type: string; payload?: unknown }, _sender, sendResponse) => {
  const handle = async () => {
    switch (message.type) {
      case 'GET_SETTINGS':
        return loadSettings();
      case 'SAVE_SETTINGS':
        return saveSettings((message as IncomingMessage & { type: 'SAVE_SETTINGS' }).payload!);
      case 'GET_SNIPPETS':
        return loadSnippets();
      case 'SAVE_SNIPPETS':
        return saveSnippets((message as IncomingMessage & { type: 'SAVE_SNIPPETS' }).payload!);
      case 'GET_CAPABILITY': {
        const tab = await getActiveTab();
        return session.probeCapability(tab?.id);
      }
      case 'GET_SESSION':
        return session.getSnapshot();
      case 'START_TYPING':
        return session.start((message as { payload: StartTypingPayload }).payload);
      case 'PAUSE_TYPING':
        session.pause();
        return session.getSnapshot();
      case 'RESUME_TYPING':
        await session.resume();
        return session.getSnapshot();
      case 'STOP_TYPING':
        session.stop();
        return session.getSnapshot();
      case 'RESTART_TYPING':
        await session.restart();
        return session.getSnapshot();
      case 'ATTACH_DEBUGGER':
        await session.attachDebugger();
        return session.getSnapshot();
      case 'DETACH_DEBUGGER':
        await session.detachDebugger();
        return session.getSnapshot();
      case 'CONFIRM_SCRIPT':
        await session.confirmScript(
          Boolean((message as IncomingMessage & { type: 'CONFIRM_SCRIPT' }).payload?.confirmed),
        );
        return session.getSnapshot();
      case 'DISPATCH_SHORTCUT': {
        const action = String((message as { payload?: { action?: string } }).payload?.action ?? '');
        await session.dispatchShortcut(action);
        return { ok: true };
      }
      case 'TARGET_RELOADED': {
        const tab = await getActiveTab();
        if (tab?.id) await session.handleReload(tab.id);
        return { ok: true };
      }
      case 'CAPTURE_VISIBLE_TAB': {
        const snap = session.getSnapshot();
        let tab =
          snap.boundTabId != null
            ? (await chrome.tabs.get(snap.boundTabId).catch(() => null))
            : null;
        if (!tab) tab = await getActiveTab();
        if (!tab?.windowId) throw new Error('No target tab to capture');
        const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
          format: 'png',
        });
        return { dataUrl };
      }
      default:
        // Forward content-bound messages to active tab when needed
        if (
          message.type === 'READ_OUTPUT' ||
          message.type === 'START_CAPTURE' ||
          message.type === 'STOP_CAPTURE' ||
          message.type === 'PAUSE_CAPTURE' ||
          message.type === 'RESUME_CAPTURE' ||
          message.type === 'FOCUS_TARGET'
        ) {
          const tab = await getActiveTab();
          if (!tab?.id) throw new Error('No active target');
          return sendToTab(tab.id, message);
        }
        return null;
    }
  };

  handle()
    .then((payload) => sendResponse({ ok: true, payload }))
    .catch((err: unknown) => {
      sendResponse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    });

  return true;
});

void loadSettings();
