import { estimateDurationMs } from './typing-engine';
import type { ScriptConfirmPayload, ScriptModeSettings, SpeedSettings } from '@/shared/types';

export interface ScriptLine {
  index: number;
  text: string;
  isBlank: boolean;
  isLast: boolean;
}

export function splitScriptLines(text: string): ScriptLine[] {
  // Preserve blank lines and indentation; normalize only CRLF → logical lines
  const raw = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const parts = raw.split('\n');
  return parts.map((line, index) => ({
    index,
    text: line,
    isBlank: line.length === 0,
    isLast: index === parts.length - 1,
  }));
}

export function buildScriptText(
  text: string,
  script: ScriptModeSettings,
): { expanded: string; lines: ScriptLine[] } {
  const lines = splitScriptLines(text);
  if (!script.enabled) {
    return { expanded: text, lines };
  }

  const chunks: string[] = [];
  for (const line of lines) {
    chunks.push(line.text);
    const shouldEnter =
      (!line.isLast && script.sendEnterAfterEachLine) ||
      (line.isLast && script.sendEnterAfterFinalLine);
    if (shouldEnter) {
      chunks.push('\n');
    } else if (script.sendLineBreakWithoutEnter && !line.isLast) {
      // Represent soft break as newline without treating as command enter in UI copy;
      // actual inject path may map differently per adapter.
      chunks.push('\n');
    }
  }

  return { expanded: chunks.join(''), lines };
}

export function buildScriptConfirmPayload(
  text: string,
  script: ScriptModeSettings,
  speed: SpeedSettings,
  targetUrl: string,
  targetAdapter: string,
): ScriptConfirmPayload {
  const lines = splitScriptLines(text);
  const { expanded } = buildScriptText(text, script);
  const sendEnter = script.sendEnterAfterEachLine || script.sendEnterAfterFinalLine;

  return {
    totalLines: lines.length,
    totalCharacters: text.length,
    sendEnter,
    estimatedDurationMs: estimateDurationMs(expanded, {
      ...speed,
      lineDelayMs: speed.lineDelayMs + script.delayBetweenLinesMs,
      charDelayMs: speed.charDelayMs,
    }),
    targetUrl,
    targetAdapter,
  };
}

export function lineDelayExtra(script: ScriptModeSettings, line: ScriptLine): number {
  if (!script.enabled) return 0;
  let extra = script.delayBetweenLinesMs;
  if (!line.isBlank) extra += script.delayBetweenCommandsMs;
  return extra;
}
