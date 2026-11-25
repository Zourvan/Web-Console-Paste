import { SPEED_PRESETS, type SpeedPresetId } from '@/shared/constants';
import type { SpeedSettings } from '@/shared/types';
import { estimateDurationMs } from '@/engines/typing-engine';
import { t } from '../i18n';

export class SpeedControl {
  readonly root: HTMLElement;
  private settings: SpeedSettings;
  private text = '';
  private onChange: (s: SpeedSettings) => void;

  constructor(host: HTMLElement, settings: SpeedSettings, onChange: (s: SpeedSettings) => void) {
    this.settings = { ...settings };
    this.onChange = onChange;
    this.root = host;
    this.render();
  }

  setText(text: string): void {
    this.text = text;
    this.updateEta();
  }

  getSettings(): SpeedSettings {
    return { ...this.settings };
  }

  setSettings(settings: SpeedSettings): void {
    this.settings = { ...settings };
    this.render();
  }

  private emit(): void {
    this.onChange(this.getSettings());
    this.updateEta();
  }

  private updateEta(): void {
    const el = this.root.querySelector('#etaValue');
    if (!el) return;
    const ms = estimateDurationMs(this.text, this.settings);
    const sec = Math.round(ms / 1000);
    const min = Math.floor(sec / 60);
    const rem = sec % 60;
    el.textContent = min > 0 ? `${min}m ${rem}s` : `${sec}s`;
  }

  private render(): void {
    this.root.innerHTML = `
      <h2 class="section-title">${t('speed.title')}</h2>
      <div class="btn-row" id="speedModes">
        <button class="btn ${this.settings.mode === 'cps' ? 'btn-primary' : ''}" data-mode="cps" type="button">${t('speed.mode.cps')}</button>
        <button class="btn ${this.settings.mode === 'wpm' ? 'btn-primary' : ''}" data-mode="wpm" type="button">${t('speed.mode.wpm')}</button>
      </div>
      <div class="field">
        <label>Preset</label>
        <select id="speedPreset">
          ${Object.keys(SPEED_PRESETS)
            .map((id) => {
              const key = SPEED_PRESETS[id as SpeedPresetId].labelKey;
              return `<option value="${id}" ${this.settings.preset === id ? 'selected' : ''}>${t(key)}</option>`;
            })
            .join('')}
        </select>
      </div>
      <div class="grid-2">
        <label class="field">${this.settings.mode === 'cps' ? 'CPS' : 'WPM'}
          <input id="speedValue" type="number" min="1" max="500" value="${
            this.settings.mode === 'cps' ? this.settings.cps : this.settings.wpm
          }" />
        </label>
        <label class="field">${t('speed.charDelay')}
          <input id="charDelay" type="number" min="0" max="5000" value="${this.settings.charDelayMs}" />
        </label>
        <label class="field">${t('speed.lineDelay')}
          <input id="lineDelay" type="number" min="0" max="10000" value="${this.settings.lineDelayMs}" />
        </label>
        <label class="field">${t('speed.specialDelay')}
          <input id="specialDelay" type="number" min="0" max="5000" value="${this.settings.specialDelayMs}" />
        </label>
        <label class="field">${t('speed.random')}
          <input id="randomDelay" type="number" min="0" max="1000" value="${this.settings.randomVariationMs}" />
        </label>
      </div>
      <label class="check"><input id="pausePunct" type="checkbox" ${
        this.settings.pauseAfterPunctuation ? 'checked' : ''
      } /> ${t('speed.pausePunct')}</label>
      <label class="check"><input id="pauseLines" type="checkbox" ${
        this.settings.pauseBetweenLines ? 'checked' : ''
      } /> ${t('speed.pauseLines')}</label>
      <div class="editor-stats">${t('speed.eta')}: <strong id="etaValue">0s</strong></div>
    `;

    this.root.querySelectorAll<HTMLButtonElement>('#speedModes .btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.settings.mode = btn.dataset.mode === 'wpm' ? 'wpm' : 'cps';
        this.render();
        this.emit();
      });
    });

    const preset = this.root.querySelector<HTMLSelectElement>('#speedPreset')!;
    preset.addEventListener('change', () => {
      const id = preset.value as SpeedPresetId;
      this.settings.preset = id;
      if (id !== 'custom') {
        this.settings.cps = SPEED_PRESETS[id].cps;
        this.settings.charDelayMs = Math.round(1000 / this.settings.cps);
      }
      this.render();
      this.emit();
    });

    const bindNum = (id: string, key: keyof SpeedSettings) => {
      const input = this.root.querySelector<HTMLInputElement>(`#${id}`);
      input?.addEventListener('change', () => {
        const n = Number(input.value);
        (this.settings as unknown as Record<string, unknown>)[key as string] = n;
        if (id === 'speedValue') {
          if (this.settings.mode === 'cps') this.settings.cps = n;
          else this.settings.wpm = n;
          this.settings.preset = 'custom';
        }
        if (id === 'charDelay') this.settings.preset = 'custom';
        this.emit();
      });
    };

    bindNum('speedValue', 'cps');
    bindNum('charDelay', 'charDelayMs');
    bindNum('lineDelay', 'lineDelayMs');
    bindNum('specialDelay', 'specialDelayMs');
    bindNum('randomDelay', 'randomVariationMs');

    this.root.querySelector<HTMLInputElement>('#pausePunct')?.addEventListener('change', (e) => {
      this.settings.pauseAfterPunctuation = (e.target as HTMLInputElement).checked;
      this.emit();
    });
    this.root.querySelector<HTMLInputElement>('#pauseLines')?.addEventListener('change', (e) => {
      this.settings.pauseBetweenLines = (e.target as HTMLInputElement).checked;
      this.emit();
    });

    this.updateEta();
  }
}
