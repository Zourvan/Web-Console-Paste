import type { TypingSessionController } from './session';

export function registerCommands(session: TypingSessionController): void {
  chrome.commands.onCommand.addListener(async (command) => {
    if (command === 'toggle-sidepanel') {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.windowId !== undefined) {
        try {
          await chrome.sidePanel.open({ windowId: tab.windowId });
        } catch {
          // Side panel may already be open
        }
      }
      return;
    }
    if (command === 'start-typing') {
      // Side panel holds text; ask it to start via runtime broadcast
      chrome.runtime.sendMessage({ type: 'COMMAND_START_TYPING' }).catch(() => undefined);
      return;
    }
    if (command === 'stop-typing') {
      session.stop();
    }
  });
}
