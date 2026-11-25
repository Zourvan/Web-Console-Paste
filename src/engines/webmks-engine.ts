/**
 * VMware WebMKS adapter helpers.
 * Isolates any undocumented API access behind feature detection.
 * Never claims support without verification.
 */

import { isVsphereWebConsoleUrl } from '@/shared/vsphere';

export interface WebMksHandle {
  sendKeyCodes?: (codes: number[]) => void;
  sendCAD?: () => void;
  sendInputString?: (text: string) => void;
  raw: unknown;
}

export interface WebMksDetection {
  detected: boolean;
  verified: boolean;
  canType: boolean;
  canReadOutput: boolean;
  needsDebugger: boolean;
  details: string;
  handle: WebMksHandle | null;
}

export function looksLikeVsphereConsole(url: string, title = ''): boolean {
  return isVsphereWebConsoleUrl(url, title);
}

function pickFunction(
  obj: Record<string, unknown>,
  names: string[],
): ((...args: never[]) => unknown) | undefined {
  for (const name of names) {
    const value = obj[name];
    if (typeof value === 'function') return value as (...args: never[]) => unknown;
  }
  return undefined;
}

function safeQuery(win: Window, selectors: string[]): Element | null {
  for (const sel of selectors) {
    try {
      const el = win.document.querySelector(sel);
      if (el) return el;
    } catch {
      // Invalid selector in this document — try next
    }
  }
  return null;
}

function collectWmksCandidates(win: Window): unknown[] {
  const candidates: unknown[] = [];
  const w = win as unknown as Record<string, unknown>;
  for (const key of ['WMKS', 'wmks', 'webmks', 'WMKSManager', '_wmks', 'wmksImpl']) {
    try {
      if (w[key]) candidates.push(w[key]);
    } catch {
      // ignore
    }
  }
  return candidates;
}

export function detectWebMksInWindow(win: Window = window): WebMksDetection {
  try {
    const url = win.location?.href ?? '';
    const title = win.document?.title ?? '';
    const vsphereish = looksLikeVsphereConsole(url, title);

    const candidates = collectWmksCandidates(win);
    const canvas = safeQuery(win, [
      'canvas.wmks-canvas',
      '#wmksContainer canvas',
      '.wmks canvas',
      'canvas[id*="wmks"]',
      'canvas[class*="wmks"]',
      '.console-canvas canvas',
      '#console-canvas',
      'canvas',
    ]);

    let handle: WebMksHandle | null = null;

    for (const candidate of candidates) {
      if (!candidate || typeof candidate !== 'object') continue;
      const obj = candidate as Record<string, unknown>;
      const target = (typeof obj.create === 'function' ? null : obj) ?? obj;
      const sendInputString = pickFunction(target as Record<string, unknown>, [
        'sendInputString',
        'sendString',
        'typeString',
        'sendText',
      ]);
      const sendKeyCodes = pickFunction(target as Record<string, unknown>, [
        'sendKeyCodes',
        'sendKeys',
        'sendKeyCode',
      ]);

      if (sendInputString || sendKeyCodes) {
        handle = {
          raw: candidate,
          sendInputString: sendInputString
            ? (text: string) => {
                sendInputString(text as never);
              }
            : undefined,
          sendKeyCodes: sendKeyCodes
            ? (codes: number[]) => {
                sendKeyCodes(codes as never);
              }
            : undefined,
        };
        break;
      }
    }

    if (!handle && canvas) {
      const el = canvas as HTMLElement & { wmks?: unknown };
      try {
        if (el.wmks && typeof el.wmks === 'object') {
          const target = el.wmks as Record<string, unknown>;
          const sendInputString = pickFunction(target, ['sendInputString', 'sendString']);
          if (sendInputString) {
            handle = {
              raw: el.wmks,
              sendInputString: (text: string) => sendInputString(text as never),
            };
          }
        }
      } catch {
        // ignore
      }
    }

    if (handle && (handle.sendInputString || handle.sendKeyCodes)) {
      return {
        detected: true,
        verified: true,
        canType: true,
        canReadOutput: false,
        needsDebugger: false,
        details: 'WebMKS input API detected and verified',
        handle,
      };
    }

    if (vsphereish || canvas) {
      return {
        detected: true,
        verified: false,
        canType: false,
        canReadOutput: false,
        needsDebugger: true,
        details:
          'VMware Web Console detected — Attach Debugger, click the console, then Start',
        handle: null,
      };
    }

    return {
      detected: false,
      verified: false,
      canType: false,
      canReadOutput: false,
      needsDebugger: false,
      details: 'Not a WebMKS console',
      handle: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      detected: looksLikeVsphereConsole(win.location?.href ?? ''),
      verified: false,
      canType: false,
      canReadOutput: false,
      needsDebugger: true,
      details: `WebMKS detection error; use Debugger fallback (${message})`,
      handle: null,
    };
  }
}

export async function sendViaWebMks(handle: WebMksHandle, text: string): Promise<void> {
  if (handle.sendInputString) {
    handle.sendInputString(text);
    return;
  }
  if (handle.sendKeyCodes) {
    const codes: number[] = [];
    for (const ch of text) {
      if (ch === '\n') codes.push(13);
      else if (ch === '\t') codes.push(9);
      else codes.push(ch.charCodeAt(0));
    }
    handle.sendKeyCodes(codes);
    return;
  }
  throw new Error('WebMKS API unavailable');
}

/** WebMKS framebuffer does not expose terminal text. */
export function readWebMksOutput(): {
  supported: false;
  reason: string;
} {
  return {
    supported: false,
    reason:
      'WebMKS does not expose readable terminal text (remote framebuffer). Output capture unsupported.',
  };
}
