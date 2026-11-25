import { describe, expect, it } from 'vitest';
import { OutputCaptureBuffer, stripAnsi } from '@/engines/output-capture';

describe('output capture', () => {
  it('strips ansi sequences', () => {
    expect(stripAnsi('\u001b[31mred\u001b[0m')).toBe('red');
  });

  it('prevents duplicate consecutive appends', () => {
    const buf = new OutputCaptureBuffer();
    expect(buf.append('hello\n')).toBe('hello\n');
    expect(buf.append('hello\n')).toBe('');
    expect(buf.getText()).toBe('hello\n');
  });

  it('respects buffer limits', () => {
    const buf = new OutputCaptureBuffer({ maxChars: 10 });
    buf.append('abcdefghijklmnop');
    expect(buf.getText().length).toBe(10);
  });

  it('supports last N lines and pause', () => {
    const buf = new OutputCaptureBuffer();
    buf.append('a\nb\nc\nd\n');
    expect(buf.lastNLines(2)).toBe('c\nd');
    buf.pause();
    expect(buf.append('e\n')).toBe('');
    buf.resume();
    expect(buf.append('e\n')).toBe('e\n');
  });
});
