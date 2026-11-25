import { describe, expect, it } from 'vitest';
import {
  buildScriptConfirmPayload,
  buildScriptText,
  splitScriptLines,
} from '@/engines/script-engine';
import { createDefaultSettings } from '@/shared/validators';

describe('script engine multiline', () => {
  it('preserves blank lines and indentation', () => {
    const text = 'a\n\n  b\n';
    const lines = splitScriptLines(text);
    expect(lines.map((l) => l.text)).toEqual(['a', '', '  b', '']);
    expect(lines[1]!.isBlank).toBe(true);
  });

  it('appends enter per line when enabled', () => {
    const script = {
      ...createDefaultSettings().script,
      enabled: true,
      sendEnterAfterEachLine: true,
      sendEnterAfterFinalLine: true,
    };
    const { expanded } = buildScriptText('echo 1\necho 2', script);
    expect(expanded).toBe('echo 1\necho 2\n');
  });

  it('builds confirm payload', () => {
    const settings = createDefaultSettings();
    settings.script.enabled = true;
    settings.script.sendEnterAfterEachLine = true;
    const payload = buildScriptConfirmPayload(
      'sudo apt update\nsudo apt upgrade -y',
      settings.script,
      settings.speed,
      'https://example.test',
      'textarea',
    );
    expect(payload.totalLines).toBe(2);
    expect(payload.sendEnter).toBe(true);
    expect(payload.targetAdapter).toBe('textarea');
  });
});
