import { EXTENSION_VERSION } from '@/shared/constants';
import type { IncomingMessage, StartTypingPayload } from '@/shared/messages';
import type {
  AppSettings,
  CapabilityReport,
  ScriptConfirmPayload,
  ScriptModeSettings,
  Snippet,
  TypingSessionSnapshot,
} from '@/shared/types';
import { createDefaultSettings } from '@/shared/validators';
import { ConsoleStatus } from './components/ConsoleStatus';
import { SidePanelEditor } from './components/Editor';
import { OutputPanel } from './components/OutputPanel';
import { ProgressBar } from './components/ProgressBar';
import { SnippetManager } from './components/SnippetManager';
import { SpeedControl } from './components/SpeedControl';
import { TypingControls } from './components/TypingControls';
import { applyTranslations, setLanguage, t } from './i18n';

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

function renderScriptSection(host: HTMLElement, script: ScriptModeSettings, onChange: (s: ScriptModeSettings) => void): void {
  host.innerHTML = `
    <h2 class="section-title">${t('script.title')}</h2>
    <label class="check"><input id="scriptEnabled" type="checkbox" ${script.enabled ? 'checked' : ''}/> ${t('script.enable')}</label>
    <label class="check"><input id="scriptEnter" type="checkbox" ${script.sendEnterAfterEachLine ? 'checked' : ''}/> ${t('script.autoEnter')}</label>
    <label class="check"><input id="scriptFinalEnter" type="checkbox" ${script.sendEnterAfterFinalLine ? 'checked' : ''}/> ${t('script.finalEnter')}</label>
    <div class="grid-2">
      <label class="field">Line delay (ms)<input id="scriptLineDelay" type="number" min="0" value="${script.delayBetweenLinesMs}"/></label>
      <label class="field">Command delay (ms)<input id="scriptCmdDelay" type="number" min="0" value="${script.delayBetweenCommandsMs}"/></label>
    </div>
  `;
  const sync = () => {
    onChange({
      enabled: (host.querySelector('#scriptEnabled') as HTMLInputElement).checked,
      sendEnterAfterEachLine: (host.querySelector('#scriptEnter') as HTMLInputElement).checked,
      sendEnterAfterFinalLine: (host.querySelector('#scriptFinalEnter') as HTMLInputElement).checked,
      delayBetweenLinesMs: Number((host.querySelector('#scriptLineDelay') as HTMLInputElement).value),
      delayBetweenCommandsMs: Number((host.querySelector('#scriptCmdDelay') as HTMLInputElement).value),
      sendLineBreakWithoutEnter: script.sendLineBreakWithoutEnter,
    });
  };
  host.querySelectorAll('input').forEach((el) => el.addEventListener('change', sync));
}

async function main(): Promise<void> {
  const settingsRes = await send<AppSettings>('GET_SETTINGS');
  let settings = settingsRes.payload ?? createDefaultSettings();

  setLanguage(settings.language);
  document.documentElement.dataset.theme = settings.theme;
  document.documentElement.style.setProperty('--editor-font-size', `${settings.editorFontSize}px`);
  document.documentElement.style.setProperty('--editor-font-family', settings.editorFontFamily);
  applyTranslations();

  document.getElementById('versionLabel')!.textContent = t('app.version', { version: EXTENSION_VERSION });
  document.getElementById('footerVersion')!.textContent = EXTENSION_VERSION;

  let capability: CapabilityReport | null = null;
  let session: TypingSessionSnapshot = {
    state: 'idle',
    progress: null,
    boundTabId: null,
    debuggerAttached: false,
  };

  const status = new ConsoleStatus(
    document.getElementById('connectionStatus')!,
    document.getElementById('targetUrl')!,
    document.getElementById('targetAdapter')!,
  );

  const editor = new SidePanelEditor(
    document.getElementById('editorHost')!,
    (text) => {
      const stats = editor.stats();
      document.getElementById('statChars')!.textContent = String(stats.characters);
      document.getElementById('statWords')!.textContent = String(stats.words);
      document.getElementById('statLines')!.textContent = String(stats.lines);
      speed.setText(text);
      // light syntax hint
      const trimmed = text.trim();
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) editor.setSyntax('json');
      else editor.setSyntax('plain');
    },
    t('editor.placeholder'),
  );

  const speed = new SpeedControl(
    document.getElementById('speedSection')!,
    settings.speed,
    (s) => {
      settings.speed = s;
      void send('SAVE_SETTINGS', settings);
    },
  );

  renderScriptSection(document.getElementById('scriptSection')!, settings.script, (s) => {
    settings.script = s;
    void send('SAVE_SETTINGS', settings);
  });

  const progress = new ProgressBar(document.getElementById('progressSection')!);

  const controls = new TypingControls(document.getElementById('controlsSection')!, settings.keyboardLayout, {
    onStart: () => void startTyping(),
    onPause: () => void send('PAUSE_TYPING'),
    onResume: () => void send('RESUME_TYPING'),
    onStop: () => void send('STOP_TYPING'),
    onRestart: () => {
      if (!confirm(t('confirm.restart'))) return;
      void send('RESTART_TYPING');
    },
    onClear: () => {
      if (!confirm(t('confirm.clearEditor'))) return;
      editor.clear();
    },
    onAttachDebugger: async () => {
      const res = await send('ATTACH_DEBUGGER');
      if (!res.ok) toast(res.error || t('error.generic'), 'error');
      else toast(t('status.debugger_attached'), 'success');
      await refreshSession();
    },
    onDetachDebugger: async () => {
      await send('DETACH_DEBUGGER');
      await refreshSession();
    },
    onLayoutChange: (layout) => {
      settings.keyboardLayout = layout;
      void send('SAVE_SETTINGS', settings);
    },
  });

  const snippets = new SnippetManager(
    document.getElementById('snippetsSection')!,
    (list) => void send('SAVE_SNIPPETS', list),
    (content) => editor.setValue(content),
  );

  const snipRes = await send<Snippet[]>('GET_SNIPPETS');
  snippets.setSnippets(snipRes.payload ?? []);

  const output = new OutputPanel(document.getElementById('outputSection')!, {
    onStartCapture: async () => {
      const res = await send<{ status: string; reason?: string }>('START_CAPTURE');
      const payload = res.payload;
      if (!res.ok || payload?.status === 'unsupported') {
        output.setStatus('unsupported');
        toast(payload?.reason || res.error || t('status.capture_unsupported'), 'error');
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
      const ok = await copyText(output.getText());
      toast(ok ? 'Copied' : 'Clipboard permission denied', ok ? 'success' : 'error');
    },
    onCopySelection: async () => {
      const sel = output.getSelection() || window.getSelection()?.toString() || '';
      const ok = await copyText(sel);
      toast(ok ? 'Copied selection' : 'Nothing selected / clipboard failed', ok ? 'success' : 'error');
    },
    onCopyLastN: async () => {
      const n = Number(prompt('N lines', '50') || '50');
      const lines = output.getText().split(/\r\n|\r|\n/);
      const ok = await copyText(lines.slice(Math.max(0, lines.length - n)).join('\n'));
      toast(ok ? 'Copied' : 'Clipboard failed', ok ? 'success' : 'error');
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
  });

  async function refreshCapability(): Promise<void> {
    const res = await send<CapabilityReport>('GET_CAPABILITY');
    capability = res.payload ?? null;
    status.updateFromCapability(capability, session.state === 'running', session.debuggerAttached);
    controls.setState(session.state, session.debuggerAttached, Boolean(capability?.needsDebugger));
  }

  async function refreshSession(): Promise<void> {
    const res = await send<TypingSessionSnapshot>('GET_SESSION');
    if (res.payload) {
      session = res.payload;
      controls.setState(session.state, session.debuggerAttached, Boolean(capability?.needsDebugger));
      progress.update(session.progress);
      status.updateFromCapability(capability, session.state === 'running', session.debuggerAttached);
    }
  }

  async function startTyping(): Promise<void> {
    const sendBtn = document.getElementById('btnSend') as HTMLButtonElement | null;
    const payload: StartTypingPayload = {
      text: editor.getValue(),
      speed: speed.getSettings(),
      script: settings.script,
      keyboardLayout: settings.keyboardLayout,
      forceDebugger: Boolean(capability?.needsDebugger || session.debuggerAttached),
    };
    if (!payload.text) {
      toast('Editor is empty', 'error');
      return;
    }

    // For vSphere: auto-attach debugger once, then type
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

    if (sendBtn) {
      sendBtn.disabled = true;
      sendBtn.textContent = t('controls.sending');
    }

    try {
      const res = await send<{ needsConfirm?: ScriptConfirmPayload }>('START_TYPING', payload);
      if (!res.ok) {
        toast(res.error || t('error.generic'), 'error');
        return;
      }
      if (res.payload?.needsConfirm) {
        showScriptConfirm(res.payload.needsConfirm);
      } else {
        toast(t('controls.send'), 'success');
      }
    } finally {
      if (sendBtn) {
        sendBtn.disabled = false;
        sendBtn.textContent = t('controls.send');
      }
    }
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

  // Editor toolbar
  document.getElementById('btnSend')?.addEventListener('click', () => void startTyping());
  document.getElementById('btnUndo')?.addEventListener('click', () => editor.undo());
  document.getElementById('btnRedo')?.addEventListener('click', () => editor.redo());
  document.getElementById('btnSelectAll')?.addEventListener('click', () => editor.selectAll());
  document.getElementById('btnClearEditor')?.addEventListener('click', () => {
    if (confirm(t('confirm.clearEditor'))) editor.clear();
  });
  document.getElementById('btnPaste')?.addEventListener('click', async () => {
    try {
      const text = await navigator.clipboard.readText();
      editor.setValue(editor.getValue() + text);
    } catch {
      toast('Clipboard read denied', 'error');
    }
  });
  const fileImport = document.getElementById('fileImport') as HTMLInputElement;
  document.getElementById('btnImport')?.addEventListener('click', () => fileImport.click());
  fileImport.addEventListener('change', async () => {
    const f = fileImport.files?.[0];
    if (!f) return;
    editor.setValue(await f.text());
    fileImport.value = '';
  });

  // Tabs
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
    chrome.runtime.openOptionsPage();
  });

  document.getElementById('btnTheme')?.addEventListener('click', () => {
    settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = settings.theme;
    void send('SAVE_SETTINGS', settings);
  });

  document.getElementById('btnLang')?.addEventListener('click', () => {
    settings.language = settings.language === 'en' ? 'fa' : 'en';
    setLanguage(settings.language);
    applyTranslations();
    (document.getElementById('btnLang') as HTMLButtonElement).textContent = settings.language.toUpperCase();
    speed.setSettings(settings.speed);
    renderScriptSection(document.getElementById('scriptSection')!, settings.script, (s) => {
      settings.script = s;
      void send('SAVE_SETTINGS', settings);
    });
    controls.setLayout(settings.keyboardLayout);
    void send('SAVE_SETTINGS', settings);
  });
  (document.getElementById('btnLang') as HTMLButtonElement).textContent = settings.language.toUpperCase();

  chrome.runtime.onMessage.addListener((message: IncomingMessage | { type: string; payload?: unknown }) => {
    if (message.type === 'TYPING_PROGRESS' && message.payload) {
      progress.update(message.payload as TypingSessionSnapshot['progress']);
    }
    if (message.type === 'TYPING_STATE' && message.payload) {
      session = message.payload as TypingSessionSnapshot;
      controls.setState(session.state, session.debuggerAttached, Boolean(capability?.needsDebugger));
      progress.update(session.progress);
      status.updateFromCapability(capability, session.state === 'running', session.debuggerAttached);
      if (session.error) toast(session.error, 'error');
    }
    if (message.type === 'SCRIPT_CONFIRM_REQUIRED' && message.payload) {
      showScriptConfirm(message.payload as ScriptConfirmPayload);
    }
    if (message.type === 'CAPTURE_CHUNK' && (message as { payload?: { text: string } }).payload?.text) {
      output.appendText((message as { payload: { text: string } }).payload.text);
    }
    if (message.type === 'ERROR' && (message as { payload?: { message: string } }).payload?.message) {
      toast((message as { payload: { message: string } }).payload.message, 'error');
    }
    if (message.type === 'TAB_CHANGED') {
      void refreshCapability();
    }
    if (message.type === 'COMMAND_START_TYPING') {
      void startTyping();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      void send('STOP_TYPING');
    }
  });

  await refreshCapability();
  await refreshSession();
  setInterval(() => void refreshCapability(), 2500);
}

void main();
