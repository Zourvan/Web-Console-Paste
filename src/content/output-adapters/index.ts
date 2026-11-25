import { OutputCaptureBuffer } from '@/engines/output-capture';
import type { DetectedTarget } from '../target-detector';

let captureTimer: ReturnType<typeof setInterval> | null = null;
let buffer: OutputCaptureBuffer | null = null;
let lastSnapshot = '';

export function getOrCreateBuffer(maxChars: number): OutputCaptureBuffer {
  if (!buffer) buffer = new OutputCaptureBuffer({ maxChars });
  else buffer.setMaxChars(maxChars);
  return buffer;
}

export function clearCapture(): void {
  buffer?.clear();
  lastSnapshot = '';
}

export function stopLiveCapture(): void {
  if (captureTimer) {
    clearInterval(captureTimer);
    captureTimer = null;
  }
}

export function startLiveCapture(
  target: DetectedTarget,
  onChunk: (text: string) => void,
  maxChars = 200_000,
): { ok: boolean; reason?: string } {
  stopLiveCapture();
  if (!target.output || !target.canReadOutput || !target.output.supportsLiveCapture()) {
    return { ok: false, reason: 'Capture unsupported for this target' };
  }
  const buf = getOrCreateBuffer(maxChars);
  buf.resume();
  lastSnapshot = target.output.readAll();
  buf.append(lastSnapshot);

  captureTimer = setInterval(() => {
    if (!target.output || buf.isPaused()) return;
    const now = target.output.readAll();
    if (now === lastSnapshot) return;
    let delta = '';
    if (now.startsWith(lastSnapshot)) {
      delta = now.slice(lastSnapshot.length);
    } else {
      delta = now;
    }
    lastSnapshot = now;
    const added = buf.append(delta);
    if (added) onChunk(added);
  }, 400);

  return { ok: true };
}

export function pauseLiveCapture(): void {
  buffer?.pause();
}

export function resumeLiveCapture(): void {
  buffer?.resume();
}

export function readFromTarget(
  target: DetectedTarget,
  mode: 'all' | 'visible' | 'selection' | 'lastN',
  n = 50,
): { text: string; unsupported?: string } {
  if (!target.output || !target.canReadOutput) {
    return {
      text: '',
      unsupported: 'The console does not expose readable text',
    };
  }
  if (mode === 'selection') return { text: target.output.readSelection?.() ?? '' };
  if (mode === 'visible') return { text: target.output.readVisible?.() ?? target.output.readAll() };
  if (mode === 'lastN') {
    const all = buffer?.getText() || target.output.readAll();
    const lines = all.split(/\r\n|\r|\n/);
    return { text: lines.slice(Math.max(0, lines.length - n)).join('\n') };
  }
  return { text: buffer?.getText() || target.output.readAll() };
}
