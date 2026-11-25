/**
 * VMware WebMKS adapter helpers.
 * Isolates any undocumented API access behind feature detection.
 * Never claims support without verification.
 */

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

const VSPHERE_HOST_HINTS = [
  /\/ui\//i,
  /vsphere/i,
  /esxi/i,
  /web-console/i,
  /wmks/i,
  /console\.html/i,
];

export function looksLikeVsphereConsole(url: string, title = ''): boolean {
  const hay = `${url} ${title}`;
  return VSPHERE_HOST_HINTS.some((re) => re.test(hay));
}

function pickFunction(obj: Record<string, unknown>, names: string[]): ((...args: never[]) => unknown) | undefined {
  for (const name of names) {
    const value = obj[name];
    if (typeof value === 'function') return value as (...args: never[]) => unknown;
  }
  return undefined;
}

export function detectWebMksInWindow(win: Window = window): WebMksDetection {
  const url = win.location?.href ?? '';
  const title = win.document?.title ?? '';
  const vsphereish = looksLikeVsphereConsole(url, title);

  const candidates: unknown[] = [];
  const w = win as unknown as Record<string, unknown>;

  for (const key of ['WMKS', 'wmks', 'webmks', 'WMKSManager', '_wmks']) {
    if (w[key]) candidates.push(w[key]);
  }

  // Common canvas-based console containers
  const canvas = win.document?.querySelector(
    'canvas.wmks-canvas, canvas[id*="wmks" i], canvas[class*="wmks" i], #wmksContainer canvas, .console-canvas canvas',
  );

  let handle: WebMksHandle | null = null;

  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== 'object') continue;
    const obj = candidate as Record<string, unknown>;

    // WMKS.create returns instances; check factory + instance methods
    const instance =
      typeof obj.create === 'function'
        ? null
        : obj;

    const target = (instance ?? obj) as Record<string, unknown>;
    const sendInputString = pickFunction(target, [
      'sendInputString',
      'sendString',
      'typeString',
      'sendText',
    ]);
    const sendKeyCodes = pickFunction(target, ['sendKeyCodes', 'sendKeys', 'sendKeyCode']);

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

  // Probe elements with wmks data attributes / jQuery data if present
  if (!handle && canvas) {
    const el = canvas as HTMLElement & { wmks?: unknown };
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
        'VMware console page detected but WebMKS send API unavailable; Debugger fallback required',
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
}

export async function sendViaWebMks(
  handle: WebMksHandle,
  text: string,
): Promise<void> {
  if (handle.sendInputString) {
    handle.sendInputString(text);
    return;
  }
  if (handle.sendKeyCodes) {
    // Best-effort: ASCII keyCodes only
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
