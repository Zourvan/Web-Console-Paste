import { EXTENSION_VERSION } from '@/shared/constants';
import type { IncomingMessage, StartTypingPayload } from '@/shared/messages';
import type {
  AppSettings,
  CapabilityReport,
  ScriptConfirmPayload,
  Snippet,
  TypingSessionSnapshot,
} from '@/shared/types';
import { createDefaultSettings } from '@/shared/validators';
import { SidePanelEditor } from './components/Editor';
import { KeyboardShortcuts, type ShortcutAction } from './components/KeyboardShortcuts';
import { OutputPanel } from './components/OutputPanel';
import { ProgressBar } from './components/ProgressBar';
import { SettingsView } from './components/SettingsView';
import { SnippetManager } from './components/SnippetManager';
import { SpeedSelector } from './components/SpeedSelector';
import { TargetStatus } from './components/TargetStatus';
import { TypingActionBar } from './components/TypingActionBar';
import { dialog } from './components/AppDialog';
import { icon } from './icons';
import { applyTranslations, setLanguage, t } from './i18n';
import { recognizeImage } from './ocr';

const SOCIAL_LINKS = [
  { name: 'instagram' as const, href: 'https://instagram.com/Nima.hydrz', title: 'Instagram' },
  { name: 'linkedin' as const, href: 'https://www.linkedin.com/in/nima-heydarzadeh/', title: 'LinkedIn' },
  { name: 'github' as const, href: 'https://github.com/Zourvan', title: 'GitHub' },
  { name: 'globe' as const, href: 'https://your-website.com', title: 'Website' },
];

async function send<T = unknown>(
  type: string,
  payload?: unknown,
): Promise<{ ok: boolean; payload?: T; error?: string }> {
  try {
    return await chrome.runtime.sendMessage({ type, payload });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function toast(message: string, kind: 'info' | 'error' | 'success' = 'info'): void {
  const el = document.getElementById('toast')!;
  el.textContent = message;
  el.className = `toast show ${kind}`;
  setTimeout(() => el.classList.remove('show'), 2800);
}

function formatDuration(ms: number): string {
  const sec = Math.round(ms / 1000);
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  return min > 0 ? `${min}m ${rem}s` : `${sec}s`;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

function showView(which: 'main' | 'settings'): void {
  document.getElementById('viewMain')!.classList.toggle('hidden', which !== 'main');
  document.getElementById('viewSettings')!.classList.toggle('hidden', which !== 'settings');
}

function openAbout(): void {
  document.getElementById('aboutModal')!.classList.add('open');
}

function closeAbout(): void {
  document.getElementById('aboutModal')!.classList.remove('open');
}

function wireHeaderIcons(): void {
  document.getElementById('btnAbout')!.innerHTML = icon('info', 16);
  document.getElementById('btnTheme')!.innerHTML = icon(
    document.documentElement.dataset.theme === 'light' ? 'sun' : 'moon',
    16,
  );
  document.getElementById('btnSettings')!.innerHTML = icon('settings', 16);
  document.getElementById('btnBackSettings')!.innerHTML = icon('arrowLeft', 16);
  document.getElementById('btnCloseAbout')!.innerHTML = icon('x', 16);
  document.getElementById('aboutHeart')!.innerHTML = icon('heart', 16);
  document.getElementById('tabEditorIcon')!.innerHTML = icon('fileText', 14);
  document.getElementById('tabOutputIcon')!.innerHTML = icon('terminal', 14);

  const social = document.getElementById('socialRow')!;
  social.innerHTML = SOCIAL_LINKS.map(
    (l) =>
      `<a class="btn btn-ghost btn-icon" href="${l.href}" target="_blank" rel="noopener noreferrer" title="${l.title}" aria-label="${l.title}">${icon(l.name, 18)}</a>`,
  ).join('');
}

function renderEditorToolbar(
  host: HTMLElement,
  handlers: {
    paste: () => void;
    copy: () => void;
    selectAll: () => void;
    clear: () => void;
    importFile: () => void;
  },
): void {
  host.innerHTML = `
    <button class="btn btn-ghost btn-icon" id="tbPaste" type="button" title="${t('editor.paste')}" aria-label="${t('editor.paste')}">${icon('clipboardPaste', 16)}</button>
    <button class="btn btn-ghost btn-icon" id="tbCopy" type="button" title="${t('editor.copy')}" aria-label="${t('editor.copy')}">${icon('copy', 16)}</button>
    <button class="btn btn-ghost btn-icon" id="tbSelect" type="button" title="${t('editor.selectAll')}" aria-label="${t('editor.selectAll')}">${icon('fileText', 16)}</button>
    <button class="btn btn-ghost btn-icon" id="tbClear" type="button" title="${t('editor.clear')}" aria-label="${t('editor.clear')}">${icon('trash', 16)}</button>
    <button class="btn btn-ghost btn-icon" id="tbImport" type="button" title="${t('editor.import')}" aria-label="${t('editor.import')}">${icon('import', 16)}</button>
  `;
  host.querySelector('#tbPaste')?.addEventListener('click', handlers.paste);
  host.querySelector('#tbCopy')?.addEventListener('click', handlers.copy);
  host.querySelector('#tbSelect')?.addEventListener('click', handlers.selectAll);
  host.querySelector('#tbClear')?.addEventListener('click', handlers.clear);
  host.querySelector('#tbImport')?.addEventListener('click', handlers.importFile);
}

async function main(): Promise<void> {
  const settingsRes = await send<AppSettings>('GET_SETTINGS');
  let settings = settingsRes.payload ?? createDefaultSettings();

  setLanguage(settings.language);
  document.documentElement.dataset.theme = settings.theme;
  document.documentElement.style.setProperty('--editor-font-size', `${settings.editorFontSize}px`);
  document.documentElement.style.setProperty('--editor-font-family', settings.editorFontFamily);
  applyTranslations();
  wireHeaderIcons();

  document.getElementById('versionLabel')!.textContent = t('app.version', { version: EXTENSION_VERSION });
  document.getElementById('aboutVersion')!.textContent = t('app.version', { version: EXTENSION_VERSION });
  document.getElementById('footerVersion')!.textContent = EXTENSION_VERSION;
  (document.getElementById('btnLang') as HTMLButtonElement).textContent = settings.language.toUpperCase();

  let capability: CapabilityReport | null = null;
  let session: TypingSessionSnapshot = {
    state: 'idle',
    progress: null,
    boundTabId: null,
    debuggerAttached: false,
  };

  const editor = new SidePanelEditor(
    document.getElementById('editorHost')!,
    (text) => {
      const stats = editor.stats();
      document.getElementById('statChars')!.textContent = String(stats.characters);
      document.getElementById('statWords')!.textContent = String(stats.words);
      document.getElementById('statLines')!.textContent = String(stats.lines);
      speed.setText(text);
      const trimmed = text.trim();
      editor.setSyntax(trimmed.startsWith('{') || trimmed.startsWith('[') ? 'json' : 'plain');
    },
    t('editor.placeholder'),
    () => {
      if (session.state === 'running' || session.state === 'paused') return;
      void startTyping({ sendEnter: true });
    },
  );
  editor.setSendOnEnter(settings.sendOnEnter);

  const speed = new SpeedSelector(
    document.getElementById('speedBar')!,
    document.getElementById('speedCustomHost')!,
    settings.speed,
    (s) => {
      settings.speed = s;
      void send('SAVE_SETTINGS', settings);
    },
  );

  const progress = new ProgressBar(document.getElementById('progressSection')!);

  const target = new TargetStatus(
    document.getElementById('targetSection')!,
    document.getElementById('connectionStatus')!,
    () => void refreshCapability(),
    async () => {
      const res = await send('ATTACH_DEBUGGER');
      if (!res.ok) toast(res.error || t('error.generic'), 'error');
      else toast(t('status.debugger_attached'), 'success');
      await refreshSession();
      await refreshCapability();
    },
    async () => {
      await send('DETACH_DEBUGGER');
      await refreshSession();
      await refreshCapability();
    },
  );

  const actions = new TypingActionBar(
    document.getElementById('controlsSection')!,
    settings.keyboardLayout,
    settings.sendOnEnter,
    settings.script.delayBetweenCommandsMs,
    {
      onStart: () => void startTyping({ sendEnter: true }),
      onPause: () => void send('PAUSE_TYPING'),
      onResume: () => void send('RESUME_TYPING'),
      onStop: () => void send('STOP_TYPING'),
      onLayoutChange: (layout) => {
        settings.keyboardLayout = layout;
        void send('SAVE_SETTINGS', settings);
      },
      onSendOnEnterChange: (enabled) => {
        settings.sendOnEnter = enabled;
        editor.setSendOnEnter(enabled);
        void send('SAVE_SETTINGS', settings);
      },
      onCmdDelayChange: (ms) => {
        settings.script = { ...settings.script, delayBetweenCommandsMs: ms };
        actions.setCmdDelay(ms);
        void send('SAVE_SETTINGS', settings);
      },
    },
  );

  const shortcuts = new KeyboardShortcuts(
    document.getElementById('shortcutsSection')!,
    (action) => void runShortcut(action),
  );

  const snippets = new SnippetManager(
    document.getElementById('snippetsSection')!,
    (list) => void send('SAVE_SNIPPETS', list),
    (content) => editor.setValue(content),
  );
  const snipRes = await send<Snippet[]>('GET_SNIPPETS');
  snippets.setSnippets(snipRes.payload ?? []);

  const settingsView = new SettingsView(
    document.getElementById('settingsRoot')!,
    settings,
    (next) => {
      settings = next;
      void send('SAVE_SETTINGS', settings);
      setLanguage(settings.language);
      document.documentElement.dataset.theme = settings.theme;
      applyTranslations();
      wireHeaderIcons();
      (document.getElementById('btnLang') as HTMLButtonElement).textContent =
        settings.language.toUpperCase();
      speed.setSettings(settings.speed);
      actions.setLayout(settings.keyboardLayout);
      actions.setSendOnEnter(settings.sendOnEnter);
      actions.setCmdDelay(settings.script.delayBetweenCommandsMs);
      renderEditorToolbar(document.getElementById('editorToolbar')!, toolbarHandlers);
    },
  );

  const output = new OutputPanel(document.getElementById('outputSection')!, {
    onStartCapture: async () => {
      const res = await send<{ status: string; reason?: string }>('START_CAPTURE');
      if (!res.ok || res.payload?.status === 'unsupported') {
        output.setStatus('unsupported');
        toast(res.payload?.reason || res.error || t('status.capture_unsupported'), 'error');
        return;
      }
      output.setStatus('active');
    },
    onPauseCapture: async () => {
      await send('PAUSE_CAPTURE');
      output.setStatus('paused');
    },
    onResumeCapture: async () => {
      await send('RESUME_CAPTURE');
      output.setStatus('active');
    },
    onStopCapture: async () => {
      await send('STOP_CAPTURE');
      output.setStatus('idle');
    },
    onCopyAll: async () => {
      toast((await copyText(output.getText())) ? 'Copied' : 'Clipboard failed', 'success');
    },
    onCopySelection: async () => {
      const sel = output.getSelection() || window.getSelection()?.toString() || '';
      toast((await copyText(sel)) ? 'Copied' : 'Clipboard failed', 'success');
    },
    onCopyLastN: async () => {
      const raw = await dialog.prompt(t('output.copyLastNPrompt'), '50');
      if (raw == null) return;
      const n = Number(raw || '50');
      const lines = output.getText().split(/\r\n|\r|\n/);
      toast(
        (await copyText(lines.slice(Math.max(0, lines.length - n)).join('\n'))) ? 'Copied' : 'Failed',
        'success',
      );
    },
    onDownload: () => {
      const blob = new Blob([output.getText()], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'typebridge-output.txt';
      a.click();
      URL.revokeObjectURL(url);
    },
    onClear: () => undefined,
    onToggleAutoscroll: (v) => {
      settings.autoScrollOutput = v;
      void send('SAVE_SETTINGS', settings);
    },
    onToggleWrap: (v) => {
      settings.wordWrapOutput = v;
      void send('SAVE_SETTINGS', settings);
    },
    onOcr: async () => {
      output.setOcrBusy(true, t('output.ocrRunning'));
      try {
        const cap = await send<{ dataUrl: string }>('CAPTURE_VISIBLE_TAB');
        if (!cap.ok || !cap.payload?.dataUrl) {
          throw new Error(cap.error || t('output.ocrFailed'));
        }
        const text = await recognizeImage(cap.payload.dataUrl, (status, progress) => {
          const pct = Math.round(progress * 100);
          output.setOcrBusy(true, `${status} ${pct}%`);
        });
        if (!text) {
          toast(t('output.ocrEmpty'), 'info');
          return;
        }
        const existing = output.getText().trim();
        const stamp = new Date().toLocaleString();
        const block = existing
          ? `${existing}\n\n—— OCR ${stamp} ——\n${text}`
          : text;
        output.replaceText(block);
        toast(t('output.ocrDone'), 'success');
      } catch (err) {
        toast(err instanceof Error ? err.message : t('output.ocrFailed'), 'error');
      } finally {
        output.setOcrBusy(false);
      }
    },
  });

  const toolbarHandlers = {
    paste: async () => {
      try {
        editor.setValue(editor.getValue() + (await navigator.clipboard.readText()));
      } catch {
        toast('Clipboard read denied', 'error');
      }
    },
    copy: async () => {
      toast((await copyText(editor.getValue())) ? 'Copied' : 'Clipboard failed', 'success');
    },
    selectAll: () => editor.selectAll(),
    clear: async () => {
      if (await dialog.confirm(t('confirm.clearEditor'))) editor.clear();
    },
    importFile: () => (document.getElementById('fileImport') as HTMLInputElement).click(),
  };
  renderEditorToolbar(document.getElementById('editorToolbar')!, toolbarHandlers);

  async function refreshCapability(): Promise<void> {
    const res = await send<CapabilityReport>('GET_CAPABILITY');
    capability = res.payload ?? null;
    target.update(capability, session.state === 'running', session.debuggerAttached);
    shortcuts.setCapability(capability);
  }

  async function refreshSession(): Promise<void> {
    const res = await send<TypingSessionSnapshot>('GET_SESSION');
    if (res.payload) {
      session = res.payload;
      actions.setState(session.state);
      progress.update(session.progress);
      target.update(capability, session.state === 'running', session.debuggerAttached);
    }
  }

  async function startTyping(options: { sendEnter?: boolean } = {}): Promise<void> {
    let text = editor.getValue();
    // Start/Send: append Enter so the console executes the command
    if (options.sendEnter && text.length > 0 && !text.endsWith('\n') && !text.endsWith('\r')) {
      text += '\n';
    }
    const payload: StartTypingPayload = {
      text,
      speed: speed.getSettings(),
      script: options.sendEnter
        ? {
            ...settings.script,
            enabled: false,
            sendEnterAfterEachLine: false,
            sendEnterAfterFinalLine: false,
          }
        : settings.script,
      keyboardLayout: settings.keyboardLayout,
      forceDebugger: Boolean(capability?.needsDebugger || session.debuggerAttached),
      scriptConfirmed: true,
    };
    if (!payload.text) {
      toast('Editor is empty', 'error');
      return;
    }

    if (capability?.needsDebugger && !session.debuggerAttached) {
      toast(t('hint.attachDebugger'), 'info');
      const attach = await send('ATTACH_DEBUGGER');
      if (!attach.ok) {
        toast(attach.error || t('error.generic'), 'error');
        return;
      }
      await refreshSession();
      payload.forceDebugger = true;
    }

    const res = await send('START_TYPING', payload);
    if (!res.ok) {
      toast(res.error || t('error.generic'), 'error');
      return;
    }
    toast(t('controls.start'), 'success');
  }

  async function runShortcut(action: ShortcutAction): Promise<void> {
    if (!capability || (!capability.canType && !capability.needsDebugger)) {
      toast(t('status.unsupported'), 'error');
      return;
    }
    // Local editor shortcuts that don't need console
    if (action === 'copy' && !capability.needsDebugger && capability.adapterId === 'none') {
      await copyText(editor.getValue());
      return;
    }
    const res = await send('DISPATCH_SHORTCUT', { action });
    if (!res.ok) toast(res.error || t('error.generic'), 'error');
    else toast(t('shortcuts.sent'), 'success');
  }

  function showScriptConfirm(payload: ScriptConfirmPayload): void {
    const modal = document.getElementById('scriptModal')!;
    document.getElementById('scriptConfirmBody')!.textContent = t('script.confirmBody', {
      lines: payload.totalLines,
      chars: payload.totalCharacters,
      target: payload.targetUrl || payload.targetAdapter,
      enter: payload.sendEnter ? 'yes' : 'no',
      eta: formatDuration(payload.estimatedDurationMs),
    });
    modal.classList.add('open');
  }

  document.getElementById('btnConfirmScript')?.addEventListener('click', async () => {
    document.getElementById('scriptModal')!.classList.remove('open');
    const res = await send('CONFIRM_SCRIPT', { confirmed: true });
    if (!res.ok) toast(res.error || t('error.generic'), 'error');
  });
  document.getElementById('btnCancelScript')?.addEventListener('click', async () => {
    document.getElementById('scriptModal')!.classList.remove('open');
    await send('CONFIRM_SCRIPT', { confirmed: false });
  });

  const fileImport = document.getElementById('fileImport') as HTMLInputElement;
  fileImport.addEventListener('change', async () => {
    const f = fileImport.files?.[0];
    if (!f) return;
    editor.setValue(await f.text());
    fileImport.value = '';
  });

  const tabEditor = document.getElementById('tabEditor')!;
  const tabOutput = document.getElementById('tabOutput')!;
  tabEditor.addEventListener('click', () => {
    tabEditor.setAttribute('aria-selected', 'true');
    tabOutput.setAttribute('aria-selected', 'false');
    document.getElementById('panelEditor')!.classList.remove('hidden');
    document.getElementById('panelOutput')!.classList.add('hidden');
  });
  tabOutput.addEventListener('click', () => {
    tabOutput.setAttribute('aria-selected', 'true');
    tabEditor.setAttribute('aria-selected', 'false');
    document.getElementById('panelOutput')!.classList.remove('hidden');
    document.getElementById('panelEditor')!.classList.add('hidden');
  });

  document.getElementById('btnSettings')?.addEventListener('click', () => {
    settingsView.setSettings(settings);
    showView('settings');
  });
  document.getElementById('btnBackSettings')?.addEventListener('click', () => showView('main'));

  document.getElementById('btnAbout')?.addEventListener('click', openAbout);
  document.getElementById('btnCloseAbout')?.addEventListener('click', closeAbout);
  document.getElementById('aboutModal')?.addEventListener('click', (e) => {
    if (e.target === document.getElementById('aboutModal')) closeAbout();
  });

  document.getElementById('btnTheme')?.addEventListener('click', () => {
    settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = settings.theme;
    wireHeaderIcons();
    void send('SAVE_SETTINGS', settings);
  });

  document.getElementById('btnLang')?.addEventListener('click', () => {
    settings.language = settings.language === 'en' ? 'fa' : 'en';
    setLanguage(settings.language);
    applyTranslations();
    wireHeaderIcons();
    (document.getElementById('btnLang') as HTMLButtonElement).textContent =
      settings.language.toUpperCase();
    speed.setSettings(settings.speed);
    actions.setLayout(settings.keyboardLayout);
    renderEditorToolbar(document.getElementById('editorToolbar')!, toolbarHandlers);
    shortcuts.setCapability(capability);
    target.update(capability, session.state === 'running', session.debuggerAttached);
    void send('SAVE_SETTINGS', settings);
  });

  chrome.runtime.onMessage.addListener((message: IncomingMessage | { type: string; payload?: unknown }) => {
    if (message.type === 'TYPING_PROGRESS' && message.payload) {
      progress.update(message.payload as TypingSessionSnapshot['progress']);
    }
    if (message.type === 'TYPING_STATE' && message.payload) {
      session = message.payload as TypingSessionSnapshot;
      actions.setState(session.state);
      progress.update(session.progress);
      target.update(capability, session.state === 'running', session.debuggerAttached);
      if (session.error) toast(session.error, 'error');
    }
    // Script confirm modal disabled — typing starts immediately on Send/Start
    if (message.type === 'CAPTURE_CHUNK' && (message as { payload?: { text: string } }).payload?.text) {
      output.appendText((message as { payload: { text: string } }).payload.text);
    }
    if (message.type === 'ERROR' && (message as { payload?: { message: string } }).payload?.message) {
      toast((message as { payload: { message: string } }).payload.message, 'error');
    }
    if (message.type === 'TAB_CHANGED') void refreshCapability();
    if (message.type === 'COMMAND_START_TYPING') void startTyping({ sendEnter: true });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (document.getElementById('aboutModal')!.classList.contains('open')) {
        closeAbout();
        return;
      }
      void send('STOP_TYPING');
    }
  });

  await refreshCapability();
  await refreshSession();
  setInterval(() => void refreshCapability(), 2500);
}

void main();
