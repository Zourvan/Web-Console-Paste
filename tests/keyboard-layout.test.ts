import { describe, expect, it } from 'vitest';
import { findUnsupportedChars, mapCharToStroke } from '@/engines/keyboard-layout';

describe('keyboard layout mapping', () => {
  it('maps US special characters with shift', () => {
    const pipe = mapCharToStroke('|', 'us');
    expect(pipe?.shift).toBe(true);
    expect(pipe?.text).toBe('|');
    expect(mapCharToStroke('\\', 'us')?.text).toBe('\\');
    expect(mapCharToStroke('"', 'us')?.shift).toBe(true);
  });

  it('maps Persian via unicode path', () => {
    const stroke = mapCharToStroke('س', 'fa');
    expect(stroke?.unicode).toBe(true);
    expect(stroke?.text).toBe('س');
  });

  it('reports unsupported only when unmapped', () => {
    expect(findUnsupportedChars('abc|\\', 'us')).toEqual([]);
  });
});
