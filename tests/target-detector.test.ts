import { describe, expect, it } from 'vitest';
import { detectTarget } from '@/content/target-detector';
import { looksLikeVsphereConsole } from '@/engines/webmks-engine';

describe('target detection helpers', () => {
  it('detects vSphere-like URLs', () => {
    expect(looksLikeVsphereConsole('https://vc.example/ui/webconsole.html')).toBe(true);
    expect(looksLikeVsphereConsole('https://example.com/')).toBe(false);
  });

  it('detects textarea in jsdom', () => {
    document.body.innerHTML = '<textarea id="t">hi</textarea>';
    const ta = document.getElementById('t') as HTMLTextAreaElement;
    ta.focus();
    const target = detectTarget(window);
    expect(target.adapterId).toBe('textarea');
    expect(target.canType).toBe(true);
  });
});
