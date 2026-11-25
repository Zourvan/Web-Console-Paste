import {
  detectWebMksInWindow,
  sendViaWebMks,
  type WebMksHandle,
} from '@/engines/webmks-engine';
import type { InputAdapter, OutputAdapter } from './types';

export class WebMksAdapter implements InputAdapter, OutputAdapter {
  id = 'webmks';
  private handle: WebMksHandle;
  private details: string;

  constructor(handle: WebMksHandle, details: string) {
    this.handle = handle;
    this.details = details;
  }

  canHandle(): boolean {
    return true;
  }

  verified(): boolean {
    return !!(this.handle.sendInputString || this.handle.sendKeyCodes);
  }

  getDetails(): string {
    return this.details;
  }

  focus(): void {
    const canvas = document.querySelector(
      'canvas.wmks-canvas, canvas[id*="wmks" i], #wmksContainer canvas',
    ) as HTMLElement | null;
    canvas?.focus();
    canvas?.click();
  }

  async typeChar(char: string): Promise<void> {
    await sendViaWebMks(this.handle, char === '\n' ? '\n' : char);
  }

  async typeText(text: string): Promise<void> {
    await sendViaWebMks(this.handle, text);
  }

  readAll(): string {
    return '';
  }

  supportsLiveCapture(): boolean {
    return false;
  }
}

export function tryCreateWebMksAdapter(win: Window = window): {
  adapter: WebMksAdapter | null;
  needsDebugger: boolean;
  detected: boolean;
  details: string;
} {
  const detection = detectWebMksInWindow(win);
  if (detection.handle && detection.canType) {
    return {
      adapter: new WebMksAdapter(detection.handle, detection.details),
      needsDebugger: false,
      detected: true,
      details: detection.details,
    };
  }
  return {
    adapter: null,
    needsDebugger: detection.needsDebugger,
    detected: detection.detected,
    details: detection.details,
  };
}
