import type {
  KeyboardLayoutId,
  SnippetCategory,
  SpeedPresetId,
} from './constants';

export type ConnectionStatus =
  | 'connected'
  | 'waiting'
  | 'unsupported'
  | 'needs_debugger'
  | 'debugger_attached'
  | 'typing'
  | 'capture_active'
  | 'capture_paused'
  | 'capture_unsupported'
  | 'no_output';

export type TypingMode = 'cps' | 'wpm';
export type ThemeId = 'dark' | 'light';
export type UiLanguage = 'en' | 'fa';

export interface SpeedSettings {
  mode: TypingMode;
  preset: SpeedPresetId;
  cps: number;
  wpm: number;
  charDelayMs: number;
  lineDelayMs: number;
  punctuationDelayMs: number;
  specialDelayMs: number;
  randomVariationMs: number;
  pauseAfterPunctuation: boolean;
  pauseBetweenLines: boolean;
}

export interface ScriptModeSettings {
  enabled: boolean;
  delayBetweenLinesMs: number;
  delayBetweenCommandsMs: number;
  sendEnterAfterEachLine: boolean;
  sendEnterAfterFinalLine: boolean;
  sendLineBreakWithoutEnter: boolean;
}

export interface AppSettings {
  speed: SpeedSettings;
  script: ScriptModeSettings;
  keyboardLayout: KeyboardLayoutId;
  sendOnEnter: boolean;
  pauseOnTabSwitch: boolean;
  pauseOnFocusLoss: boolean;
  theme: ThemeId;
  editorFontSize: number;
  editorFontFamily: string;
  language: UiLanguage;
  allowedWebsites: string[];
  syncSnippets: boolean;
  outputBufferMax: number;
  autoScrollOutput: boolean;
  wordWrapOutput: boolean;
}

export interface Snippet {
  id: string;
  title: string;
  content: string;
  category: SnippetCategory;
  favorite: boolean;
  order: number;
  updatedAt: number;
}

export interface CapabilityReport {
  tabId: number;
  url: string;
  title: string;
  adapterId: string;
  canType: boolean;
  canReadOutput: boolean;
  needsDebugger: boolean;
  verified: boolean;
  details?: string;
}

export interface TypingProgress {
  index: number;
  total: number;
  charsSent: number;
  linesSent: number;
  totalLines: number;
  estimatedRemainingMs: number;
  currentChar?: string;
}

export type TypingSessionState =
  | 'idle'
  | 'running'
  | 'paused'
  | 'completed'
  | 'stopped'
  | 'error';

export interface TypingSessionSnapshot {
  state: TypingSessionState;
  progress: TypingProgress | null;
  error?: string;
  boundTabId: number | null;
  debuggerAttached: boolean;
}

export interface ScriptConfirmPayload {
  totalLines: number;
  totalCharacters: number;
  sendEnter: boolean;
  estimatedDurationMs: number;
  targetUrl: string;
  targetAdapter: string;
}

export type OutputCaptureStatus =
  | 'idle'
  | 'active'
  | 'paused'
  | 'unsupported'
  | 'no_output';
