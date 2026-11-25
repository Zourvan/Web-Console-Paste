import { mapCharToStroke } from '@/engines/keyboard-layout';
import type { IncomingMessage } from '@/shared/messages';
import type { CapabilityReport } from '@/shared/types';
import type { KeyboardLayoutId } from '@/shared/constants';
import { isVsphereWebConsoleUrl, vsphereDebuggerCapability } from '@/shared/vsphere';
import { detectTarget } from './target-detector';
import {
  clearCapture,
  pauseLiveCapture,
  readFromTarget,
  resumeLiveCapture,
  startLiveCapture,
  stopLiveCapture,
} from './output-adapters';

let currentLayout: KeyboardLayoutId = 'us';

function extensionAlive(): boolean {
  try {
    return Boolean(chrome.runtime?.id);
  } catch {
    return false;
  }
}

function safeSendResponse(sendResponse: (response: unknown) => void, response: unknown): void {
  try {
    if (!extensionAlive()) return;
    sendResponse(response);
  } catch {
    // Old content script after extension reload
  }
}

function buildCapability(tabId = -1): CapabilityReport {
  try {
    const url = location.href;
    const title = document.title;
    if (isVsphereWebConsoleUrl(url, title)) {
      try {
        const target = detectTarget(window);
        if (target.canType && target.verified && target.adapterId === 'webmks') {
          return {
            tabId,
            url,
            title,
            adapterId: target.adapterId,
            canType: true,
            canReadOutput: false,
            needsDebugger: false,
            verified: true,
            details: target.details,
          };
        }
      } catch {
        // fall through
      }
      return vsphereDebuggerCapability(tabId, url, title);
    }

    const target = detectTarget(window);
    return {
      tabId,
      url,
      title,
      adapterId: target.adapterId,
      canType: target.canType && target.verified,
      canReadOutput: target.canReadOutput,
      needsDebugger: target.needsDebugger,
      verified: target.verified,
      details: target.details,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (isVsphereWebConsoleUrl(location.href)) {
      return vsphereDebuggerCapability(tabId, location.href, document.title);
    }
    return {
      tabId,
      url: location.href,
      title: document.title,
      adapterId: 'none',
      canType: false,
      canReadOutput: false,
      needsDebugger: false,
      verified: false,
      details: `Detection failed: ${message}`,
    };
  }
}

async function typeChar(char: string, layout: KeyboardLayoutId): Promise<void> {
  const target = detectTarget(window);
  if (!target.input || !target.canType) {
    throw new Error(target.details || 'Unsupported page');
  }
  await target.input.focus();
  const stroke = mapCharToStroke(char, layout);
  if (!stroke) {
    throw new Error(`Unsupported keyboard character: ${JSON.stringify(char)}`);
  }
  await target.input.typeChar(stroke.text ?? char);
}

try {
  if (extensionAlive()) {
    chrome.runtime.onMessage.addListener((message: IncomingMessage, _sender, sendResponse) => {
      if (!extensionAlive()) {
        safeSendResponse(sendResponse, {
          ok: false,
          error: 'Extension was reloaded — refresh this tab',
        });
        return false;
      }

      const handle = async () => {
        switch (message.type) {
          case 'PING':
            return { ok: true };
          case 'GET_CAPABILITY':
            return buildCapability();
          case 'FOCUS_TARGET': {
            try {
              const target = detectTarget(window);
              await target.input?.focus();
              return { ok: true, adapterId: target.adapterId };
            } catch {
              return { ok: true, adapterId: 'none' };
            }
          }
          case 'TYPE_CHAR': {
            if (isVsphereWebConsoleUrl(location.href)) {
              throw new Error('VMware Web Console requires Debugger typing. Use Send to Console.');
            }
            currentLayout = message.payload?.layout ?? currentLayout;
            await typeChar(message.payload!.char, currentLayout);
            return { ok: true };
          }
          case 'READ_OUTPUT': {
            const target = detectTarget(window);
            return readFromTarget(target, message.payload?.mode ?? 'all', message.payload?.n);
          }
          case 'START_CAPTURE': {
            const target = detectTarget(window);
            const result = startLiveCapture(target, (text) => {
              if (!extensionAlive()) return;
              chrome.runtime
                .sendMessage({ type: 'CAPTURE_CHUNK', payload: { text } })
                .catch(() => undefined);
            });
            if (!result.ok) {
              return { status: 'unsupported', reason: result.reason };
            }
            return { status: 'active' };
          }
          case 'STOP_CAPTURE':
            stopLiveCapture();
            clearCapture();
            return { status: 'idle' };
          case 'PAUSE_CAPTURE':
            pauseLiveCapture();
            return { status: 'paused' };
          case 'RESUME_CAPTURE':
            resumeLiveCapture();
            return { status: 'active' };
          default:
            return { ok: false, error: 'Unknown message' };
        }
      };

      handle()
        .then((payload) => safeSendResponse(sendResponse, { ok: true, payload }))
        .catch((err: unknown) => {
          const messageText = err instanceof Error ? err.message : String(err);
          safeSendResponse(sendResponse, { ok: false, error: messageText });
        });

      return true;
    });
  }
} catch {
  // Restricted frame / invalidated context
}

try {
  window.addEventListener('beforeunload', () => {
    if (!extensionAlive()) return;
    try {
      chrome.runtime.sendMessage({ type: 'TARGET_RELOADED' }).catch(() => undefined);
    } catch {
      // ignore
    }
  });
} catch {
  // ignore
}
