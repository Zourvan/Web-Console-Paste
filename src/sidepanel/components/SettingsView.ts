import type { AppSettings } from '@/shared/types';
import { SPEED_PRESETS, type SpeedPresetId } from '@/shared/constants';
import { dialog } from './AppDialog';
import { icon } from '../icons';
import { t } from '../i18n';

export class SettingsView {
  constructor(
    private host: HTMLElement,
    private settings: AppSettings,
    private onChange: (s: AppSettings) => void,
  ) {
    this.render();
  }

  setSettings(settings: AppSettings): void {
    this.settings = settings;
    this.render();
  }

  private save(patch: Partial<AppSettings>): void {
    this.settings = { ...this.settings, ...patch };
    this.onChange(this.settings);
  }

  private render(): void {
    const s = this.settings;
    this.host.innerHTML = `
      <section class="section">
        <h2 class="section-title"><span class="settings-section-icon">${icon('gauge', 14)}</span> ${t('settings.typing')}</h2>
        <label class="field">${t('speed.title')}
          <select id="setPreset">
            ${Object.keys(SPEED_PRESETS)
              .map((id) => `<option value="${id}" ${s.speed.preset === id ? 'selected' : ''}>${t(SPEED_PRESETS[id as SpeedPresetId].labelKey)}</option>`)
              .join('')}
          </select>
        </label>
        ${rowInput('setCharDelay', t('speed.charDelay'), s.speed.charDelayMs)}
        ${rowInput('setLineDelay', t('speed.lineDelay'), s.speed.lineDelayMs)}
        ${rowInput('setPunctDelay', t('speed.punctuationDelay') || 'Punctuation delay (ms)', s.speed.punctuationDelayMs)}
        ${rowInput('setRandom', t('speed.random'), s.speed.randomVariationMs)}
      </section>

      <section class="section">
        <h2 class="section-title"><span class="settings-section-icon">${icon('code2', 14)}</span> ${t('script.title')}</h2>
        ${toggle('setScriptEnabled', t('script.enable'), s.script.enabled)}
        ${toggle('setAutoEnter', t('script.autoEnter'), s.script.sendEnterAfterEachLine)}
        ${toggle('setFinalEnter', t('script.finalEnter'), s.script.sendEnterAfterFinalLine)}
        ${rowInput('setCmdDelay', t('script.cmdDelay'), s.script.delayBetweenCommandsMs)}
        <p class="field-hint">${t('script.cmdDelayHint')}</p>
        ${rowInput('setScriptLineDelay', t('script.lineDelay'), s.script.delayBetweenLinesMs)}
      </section>

      <section class="section">
        <h2 class="section-title"><span class="settings-section-icon">${icon('sliders', 14)}</span> ${t('settings.controls')}</h2>
        ${toggle('setPauseTab', t('settings.pauseTab'), s.pauseOnTabSwitch)}
        ${toggle('setPauseFocus', t('settings.pauseFocus'), s.pauseOnFocusLoss)}
        <label class="field">${t('lang.toggle')}
          <select id="setLang">
            <option value="en" ${s.language === 'en' ? 'selected' : ''}>English</option>
            <option value="fa" ${s.language === 'fa' ? 'selected' : ''}>فارسی</option>
          </select>
        </label>
        <label class="field">${t('theme.toggle')}
          <select id="setTheme">
            <option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>Dark</option>
            <option value="light" ${s.theme === 'light' ? 'selected' : ''}>Light</option>
          </select>
        </label>
      </section>
    `;

    this.host.querySelector('#setPreset')?.addEventListener('change', (e) => {
      const preset = (e.target as HTMLSelectElement).value as SpeedPresetId;
      const speed = { ...s.speed, preset };
      if (preset !== 'custom') {
        speed.cps = SPEED_PRESETS[preset].cps;
        speed.charDelayMs = Math.round(1000 / speed.cps);
      }
      this.save({ speed });
      this.render();
    });

    bindNum(this.host, 'setCharDelay', (n) => this.save({ speed: { ...this.settings.speed, charDelayMs: n, preset: 'custom' } }));
    bindNum(this.host, 'setLineDelay', (n) => this.save({ speed: { ...this.settings.speed, lineDelayMs: n } }));
    bindNum(this.host, 'setPunctDelay', (n) => this.save({ speed: { ...this.settings.speed, punctuationDelayMs: n } }));
    bindNum(this.host, 'setRandom', (n) => this.save({ speed: { ...this.settings.speed, randomVariationMs: n } }));
    bindNum(this.host, 'setCmdDelay', (n) => this.save({ script: { ...this.settings.script, delayBetweenCommandsMs: n } }));
    bindNum(this.host, 'setScriptLineDelay', (n) => this.save({ script: { ...this.settings.script, delayBetweenLinesMs: n } }));

    bindToggle(this.host, 'setScriptEnabled', async (v) => {
      if (v && this.settings.script.sendEnterAfterEachLine) {
        if (!(await dialog.confirm(t('script.confirmEnable')))) {
          this.render();
          return;
        }
      }
      this.save({ script: { ...this.settings.script, enabled: v } });
      this.render();
    });
    bindToggle(this.host, 'setAutoEnter', async (v) => {
      if (v) {
        if (!(await dialog.confirm(t('script.confirmEnable')))) {
          this.render();
          return;
        }
      }
      this.save({ script: { ...this.settings.script, sendEnterAfterEachLine: v } });
      this.render();
    });
    bindToggle(this.host, 'setFinalEnter', (v) => this.save({ script: { ...this.settings.script, sendEnterAfterFinalLine: v } }));
    bindToggle(this.host, 'setPauseTab', (v) => this.save({ pauseOnTabSwitch: v }));
    bindToggle(this.host, 'setPauseFocus', (v) => this.save({ pauseOnFocusLoss: v }));

    this.host.querySelector('#setLang')?.addEventListener('change', (e) => {
      this.save({ language: (e.target as HTMLSelectElement).value as AppSettings['language'] });
    });
    this.host.querySelector('#setTheme')?.addEventListener('change', (e) => {
      this.save({ theme: (e.target as HTMLSelectElement).value as AppSettings['theme'] });
    });
  }
}

function rowInput(id: string, label: string, value: number): string {
  return `<label class="field">${label}<input id="${id}" type="number" min="0" value="${value}" /></label>`;
}

function toggle(id: string, label: string, checked: boolean): string {
  return `
    <div class="setting-row">
      <div class="label"><strong>${label}</strong></div>
      <label class="toggle"><input id="${id}" type="checkbox" ${checked ? 'checked' : ''}/><span></span></label>
    </div>`;
}

function bindNum(host: HTMLElement, id: string, fn: (n: number) => void): void {
  host.querySelector(`#${id}`)?.addEventListener('change', (e) => fn(Number((e.target as HTMLInputElement).value)));
}

function bindToggle(
  host: HTMLElement,
  id: string,
  fn: (v: boolean) => void | Promise<void>,
): void {
  host.querySelector(`#${id}`)?.addEventListener('change', (e) => {
    void fn((e.target as HTMLInputElement).checked);
  });
}
