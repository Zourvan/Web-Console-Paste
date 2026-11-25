import { describe, expect, it } from 'vitest';
import { detectWebMksInWindow, readWebMksOutput } from '@/engines/webmks-engine';

describe('WebMKS detection honesty', () => {
  it('does not claim support on ordinary pages', () => {
    const result = detectWebMksInWindow(window);
    expect(result.canType).toBe(false);
    expect(result.verified).toBe(false);
  });

  it('reports output extraction unsupported', () => {
    const out = readWebMksOutput();
    expect(out.supported).toBe(false);
  });
});
