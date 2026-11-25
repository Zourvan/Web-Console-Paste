const ANSI_RE =
  // eslint-disable-next-line no-control-regex
  /[\u001B\u009B][[\]()#;?]*(?:(?:(?:[a-zA-Z\d]*(?:;[-a-zA-Z\d\/#&.:=?%@~_]*)*)?\u0007)|(?:(?:\d{1,4}(?:;\d{0,4})*)?[\dA-PR-TZcf-ntqry=><~]))/g;

export function stripAnsi(text: string): string {
  return text.replace(ANSI_RE, '');
}

export interface OutputCaptureOptions {
  maxChars?: number;
}

export class OutputCaptureBuffer {
  private chunks: string[] = [];
  private text = '';
  private lastAppended = '';
  private paused = false;
  private maxChars: number;

  constructor(options: OutputCaptureOptions = {}) {
    this.maxChars = options.maxChars ?? 200_000;
  }

  setMaxChars(n: number): void {
    this.maxChars = Math.max(1000, n);
    this.trim();
  }

  clear(): void {
    this.chunks = [];
    this.text = '';
    this.lastAppended = '';
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
  }

  isPaused(): boolean {
    return this.paused;
  }

  getText(): string {
    return this.text;
  }

  getLines(): string[] {
    if (!this.text) return [];
    const lines = this.text.split(/\r\n|\r|\n/);
    if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
    return lines;
  }

  lastNLines(n: number): string {
    const lines = this.getLines();
    return lines.slice(Math.max(0, lines.length - n)).join('\n');
  }

  /**
   * Append new output while avoiding exact duplicate consecutive appends
   * and trimming to max buffer size.
   */
  append(raw: string): string {
    if (this.paused) return '';
    let incoming = stripAnsi(raw);
    if (!incoming) return '';

    // Avoid duplicate full chunks
    if (incoming === this.lastAppended) return '';

    // If stream overlaps with tail (common in terminal scrapes), only take suffix
    if (this.text && incoming.startsWith(this.text.slice(-Math.min(this.text.length, incoming.length)))) {
      const overlap = longestOverlap(this.text, incoming);
      incoming = incoming.slice(overlap);
      if (!incoming) return '';
    }

    this.lastAppended = incoming;
    this.chunks.push(incoming);
    this.text += incoming;
    this.trim();
    return incoming;
  }

  private trim(): void {
    if (this.text.length <= this.maxChars) return;
    this.text = this.text.slice(this.text.length - this.maxChars);
    this.chunks = [this.text];
  }
}

function longestOverlap(existing: string, incoming: string): number {
  const max = Math.min(existing.length, incoming.length);
  for (let len = max; len > 0; len -= 1) {
    if (existing.endsWith(incoming.slice(0, len))) return len;
  }
  return 0;
}
