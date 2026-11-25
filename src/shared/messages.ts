import type {
  AppSettings,
  CapabilityReport,
  OutputCaptureStatus,
  ScriptConfirmPayload,
  Snippet,
  TypingProgress,
  TypingSessionSnapshot,
} from './types';
import type { SpeedSettings, ScriptModeSettings } from './types';
import type { KeyboardLayoutId } from './constants';

export type MessageType =
  | 'PING'
  | 'GET_CAPABILITY'
  | 'CAPABILITY_REPORT'
  | 'START_TYPING'
  | 'PAUSE_TYPING'
  | 'RESUME_TYPING'
  | 'STOP_TYPING'
  | 'RESTART_TYPING'
  | 'TYPING_PROGRESS'
  | 'TYPING_STATE'
  | 'GET_SESSION'
  | 'ATTACH_DEBUGGER'
  | 'DETACH_DEBUGGER'
  | 'CONFIRM_SCRIPT'
  | 'SCRIPT_CONFIRM_REQUIRED'
  | 'GET_SETTINGS'
  | 'SAVE_SETTINGS'
  | 'GET_SNIPPETS'
  | 'SAVE_SNIPPETS'
  | 'TYPE_CHAR'
  | 'TYPE_KEY'
  | 'FOCUS_TARGET'
  | 'READ_OUTPUT'
  | 'START_CAPTURE'
  | 'STOP_CAPTURE'
  | 'PAUSE_CAPTURE'
  | 'RESUME_CAPTURE'
  | 'CAPTURE_CHUNK'
  | 'CAPTURE_STATUS'
  | 'CAPTURE_VISIBLE_TAB'
  | 'TAB_CHANGED'
  | 'TARGET_RELOADED'
  | 'ERROR';

export interface Envelope<T extends MessageType = MessageType, P = unknown> {
  type: T;
  requestId?: string;
  payload?: P;
  error?: string;
}

export interface StartTypingPayload {
  text: string;
  speed: SpeedSettings;
  script: ScriptModeSettings;
  keyboardLayout: KeyboardLayoutId;
  scriptConfirmed?: boolean;
  forceDebugger?: boolean;
}

export type IncomingMessage =
  | Envelope<'PING'>
  | Envelope<'GET_CAPABILITY'>
  | Envelope<'CAPABILITY_REPORT', CapabilityReport>
  | Envelope<'START_TYPING', StartTypingPayload>
  | Envelope<'PAUSE_TYPING'>
  | Envelope<'RESUME_TYPING'>
  | Envelope<'STOP_TYPING'>
  | Envelope<'RESTART_TYPING'>
  | Envelope<'TYPING_PROGRESS', TypingProgress>
  | Envelope<'TYPING_STATE', TypingSessionSnapshot>
  | Envelope<'GET_SESSION'>
  | Envelope<'ATTACH_DEBUGGER'>
  | Envelope<'DETACH_DEBUGGER'>
  | Envelope<'CONFIRM_SCRIPT', { confirmed: boolean }>
  | Envelope<'SCRIPT_CONFIRM_REQUIRED', ScriptConfirmPayload>
  | Envelope<'GET_SETTINGS'>
  | Envelope<'SAVE_SETTINGS', AppSettings>
  | Envelope<'GET_SNIPPETS'>
  | Envelope<'SAVE_SNIPPETS', Snippet[]>
  | Envelope<'TYPE_CHAR', { char: string; layout: KeyboardLayoutId }>
  | Envelope<'TYPE_KEY', { key: string; modifiers?: string[] }>
  | Envelope<'FOCUS_TARGET'>
  | Envelope<'READ_OUTPUT', { mode: 'all' | 'visible' | 'selection' | 'lastN'; n?: number }>
  | Envelope<'START_CAPTURE'>
  | Envelope<'STOP_CAPTURE'>
  | Envelope<'PAUSE_CAPTURE'>
  | Envelope<'RESUME_CAPTURE'>
  | Envelope<'CAPTURE_CHUNK', { text: string }>
  | Envelope<'CAPTURE_STATUS', { status: OutputCaptureStatus }>
  | Envelope<'CAPTURE_VISIBLE_TAB', { dataUrl: string }>
  | Envelope<'TAB_CHANGED', { tabId: number }>
  | Envelope<'TARGET_RELOADED'>
  | Envelope<'ERROR', { code: string; message: string }>;

export function msg<T extends MessageType, P>(
  type: T,
  payload?: P,
  requestId?: string,
): Envelope<T, P> {
  return { type, payload, requestId };
}
