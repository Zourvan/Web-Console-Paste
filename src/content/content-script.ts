import { mapCharToStroke } from '@/engines/keyboard-layout';
import type { IncomingMessage } from '@/shared/messages';
import type { CapabilityReport } from '@/shared/types';
import type { KeyboardLayoutId } from '@/shared/constants';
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

function buildCapability(tabId = -1): CapabilityReport {
  const target = detectTarget(window);
  return {
    tabId,
    url: location.href,
    title: document.title,
    adapterId: target.adapterId,
    canType: target.canType && target.verified,
    canReadOutput: target.canReadOutput,
    needsDebugger: target.needsDebugger,
    verified: target.verified,
    details: target.details,
  };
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
  // Unicode path still goes through adapter insert
  await target.input.typeChar(stroke.text ?? char);
}

chrome.runtime.onMessage.addListener((message: IncomingMessage, _sender, sendResponse) => {
  const handle = async () => {
    switch (message.type) {
      case 'PING':
        return { ok: true };
      case 'GET_CAPABILITY':
        return buildCapability();
      case 'FOCUS_TARGET': {
        const target = detectTarget(window);
        await target.input?.focus();
        return { ok: true, adapterId: target.adapterId };
      }
      case 'TYPE_CHAR': {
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
          chrome.runtime.sendMessage({ type: 'CAPTURE_CHUNK', payload: { text } }).catch(() => undefined);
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
    .then((payload) => sendResponse({ ok: true, payload }))
    .catch((err: unknown) => {
      const messageText = err instanceof Error ? err.message : String(err);
      sendResponse({ ok: false, error: messageText });
    });

  return true;
});

window.addEventListener('beforeunload', () => {
  chrome.runtime.sendMessage({ type: 'TARGET_RELOADED' }).catch(() => undefined);
});
