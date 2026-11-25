export async function getActiveTab(): Promise<chrome.tabs.Tab | null> {
  const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tabs[0] ?? null;
}

export async function ensureContentScript(tabId: number): Promise<void> {
  try {
    await chrome.tabs.sendMessage(tabId, { type: 'PING' });
  } catch {
    // Content script is declared in the manifest; a failed ping usually means
    // restricted page (chrome://, Web Store) or the tab has not finished loading.
    throw new Error(`Content script unavailable on tab ${tabId}`);
  }
}

export async function sendToTab<T = unknown>(
  tabId: number,
  message: unknown,
): Promise<{ ok: boolean; payload?: T; error?: string }> {
  try {
    await ensureContentScript(tabId);
    const response = await chrome.tabs.sendMessage(tabId, message);
    return response as { ok: boolean; payload?: T; error?: string };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function onTabRemoved(listener: (tabId: number) => void): void {
  chrome.tabs.onRemoved.addListener((tabId) => listener(tabId));
}

export function onTabUpdated(
  listener: (tabId: number, changeInfo: chrome.tabs.TabChangeInfo) => void,
): void {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => listener(tabId, changeInfo));
}

export function onActivated(listener: (tabId: number) => void): void {
  chrome.tabs.onActivated.addListener((info) => listener(info.tabId));
}
