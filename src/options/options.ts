import type { AppSettings } from '@/shared/types';
import { createDefaultSettings, sanitizeSettings } from '@/shared/validators';

async function load(): Promise<AppSettings> {
  const res = await chrome.runtime.sendMessage({ type: 'GET_SETTINGS' });
  return sanitizeSettings(res?.payload);
}

function fillForm(settings: AppSettings): void {
  const form = document.getElementById('settingsForm') as HTMLFormElement;
  (form.elements.namedItem('language') as HTMLSelectElement).value = settings.language;
  (form.elements.namedItem('theme') as HTMLSelectElement).value = settings.theme;
  (form.elements.namedItem('keyboardLayout') as HTMLSelectElement).value = settings.keyboardLayout;
  (form.elements.namedItem('cps') as HTMLInputElement).value = String(settings.speed.cps);
  (form.elements.namedItem('charDelayMs') as HTMLInputElement).value = String(settings.speed.charDelayMs);
  (form.elements.namedItem('lineDelayMs') as HTMLInputElement).value = String(settings.speed.lineDelayMs);
  (form.elements.namedItem('punctuationDelayMs') as HTMLInputElement).value = String(
    settings.speed.punctuationDelayMs,
  );
  (form.elements.namedItem('randomVariationMs') as HTMLInputElement).value = String(
    settings.speed.randomVariationMs,
  );
  (form.elements.namedItem('editorFontSize') as HTMLInputElement).value = String(settings.editorFontSize);
  (form.elements.namedItem('editorFontFamily') as HTMLInputElement).value = settings.editorFontFamily;
  (form.elements.namedItem('allowedWebsites') as HTMLTextAreaElement).value =
    settings.allowedWebsites.join('\n');
  (form.elements.namedItem('pauseOnTabSwitch') as HTMLInputElement).checked = settings.pauseOnTabSwitch;
  (form.elements.namedItem('pauseOnFocusLoss') as HTMLInputElement).checked = settings.pauseOnFocusLoss;
  (form.elements.namedItem('scriptEnabled') as HTMLInputElement).checked = settings.script.enabled;
  (form.elements.namedItem('sendEnterAfterEachLine') as HTMLInputElement).checked =
    settings.script.sendEnterAfterEachLine;
  (form.elements.namedItem('syncSnippets') as HTMLInputElement).checked = settings.syncSnippets;
  document.documentElement.dataset.theme = settings.theme;
}

function readForm(base: AppSettings): AppSettings {
  const form = document.getElementById('settingsForm') as HTMLFormElement;
  const next = sanitizeSettings(base);
  next.language = (form.elements.namedItem('language') as HTMLSelectElement).value as AppSettings['language'];
  next.theme = (form.elements.namedItem('theme') as HTMLSelectElement).value as AppSettings['theme'];
  next.keyboardLayout = (form.elements.namedItem('keyboardLayout') as HTMLSelectElement)
    .value as AppSettings['keyboardLayout'];
  next.speed.cps = Number((form.elements.namedItem('cps') as HTMLInputElement).value);
  next.speed.charDelayMs = Number((form.elements.namedItem('charDelayMs') as HTMLInputElement).value);
  next.speed.lineDelayMs = Number((form.elements.namedItem('lineDelayMs') as HTMLInputElement).value);
  next.speed.punctuationDelayMs = Number(
    (form.elements.namedItem('punctuationDelayMs') as HTMLInputElement).value,
  );
  next.speed.randomVariationMs = Number(
    (form.elements.namedItem('randomVariationMs') as HTMLInputElement).value,
  );
  next.editorFontSize = Number((form.elements.namedItem('editorFontSize') as HTMLInputElement).value);
  next.editorFontFamily = (form.elements.namedItem('editorFontFamily') as HTMLInputElement).value;
  next.allowedWebsites = (form.elements.namedItem('allowedWebsites') as HTMLTextAreaElement).value
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  next.pauseOnTabSwitch = (form.elements.namedItem('pauseOnTabSwitch') as HTMLInputElement).checked;
  next.pauseOnFocusLoss = (form.elements.namedItem('pauseOnFocusLoss') as HTMLInputElement).checked;
  next.script.enabled = (form.elements.namedItem('scriptEnabled') as HTMLInputElement).checked;
  next.script.sendEnterAfterEachLine = (
    form.elements.namedItem('sendEnterAfterEachLine') as HTMLInputElement
  ).checked;
  next.syncSnippets = (form.elements.namedItem('syncSnippets') as HTMLInputElement).checked;
  return next;
}

async function init(): Promise<void> {
  let settings = await load();
  fillForm(settings);

  document.getElementById('settingsForm')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    settings = readForm(settings);
    const res = await chrome.runtime.sendMessage({ type: 'SAVE_SETTINGS', payload: settings });
    if (res?.ok) {
      fillForm(res.payload);
      alert('Saved');
    } else {
      alert(res?.error || 'Save failed');
    }
  });

  document.getElementById('btnReset')!.addEventListener('click', async () => {
    settings = createDefaultSettings();
    await chrome.runtime.sendMessage({ type: 'SAVE_SETTINGS', payload: settings });
    fillForm(settings);
  });
}

void init();
