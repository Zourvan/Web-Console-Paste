import { SPEED_PRESETS, type SpeedPresetId } from '@/shared/constants';
import type { SpeedSettings } from '@/shared/types';
import { icon } from '../icons';
import { t } from '../i18n';

export class SpeedSelector {
  private settings: SpeedSettings;
  private onChange: (s: SpeedSettings) => void;

  constructor(
    private barHost: HTMLElement,
    private customHost: HTMLElement,
    settings: SpeedSettings,
    onChange: (s: SpeedSettings) => void,
  ) {
    this.settings = { ...settings };
    this.onChange = onChange;
    this.render();
  }

  getSettings(): SpeedSettings {
    return { ...this.settings };
  }

  setSettings(settings: SpeedSettings): void {
    this.settings = { ...settings };
    this.render();
  }

  setText(_text: string): void {
    // ETA removed from compact selector; kept for API compat with previous SpeedControl
  }

  private emit(): void {
    this.onChange(this.getSettings());
  }

  private render(): void {
    this.barHost.innerHTML = `
      ${icon('gauge', 16)}
      <select id="speedPreset" aria-label="${t('speed.title')}">
        ${Object.keys(SPEED_PRESETS)
          .map((id) => {
            const key = SPEED_PRESETS[id as SpeedPresetId].labelKey;
            return `<option value="${id}" ${this.settings.preset === id ? 'selected' : ''}>${t(key)}</option>`;
          })
          .join('')}
      </select>
    `;

    const customOpen = this.settings.preset === 'custom';
    this.customHost.classList.toggle('open', customOpen);
    this.customHost.innerHTML = customOpen
      ? `
      <label class="field">${t('speed.charDelay')}
        <input id="charDelay" type="number" min="0" max="5000" value="${this.settings.charDelayMs}" />
      </label>
      <label class="field">${t('speed.lineDelay')}
        <input id="lineDelay" type="number" min="0" max="10000" value="${this.settings.lineDelayMs}" />
      </label>
    `
      : '';

    this.barHost.querySelector('#speedPreset')?.addEventListener('change', (e) => {
      const id = (e.target as HTMLSelectElement).value as SpeedPresetId;
      this.settings.preset = id;
      if (id !== 'custom') {
        this.settings.cps = SPEED_PRESETS[id].cps;
        this.settings.charDelayMs = Math.round(1000 / this.settings.cps);
      }
      this.render();
      this.emit();
    });

    this.customHost.querySelector('#charDelay')?.addEventListener('change', (e) => {
      this.settings.charDelayMs = Number((e.target as HTMLInputElement).value);
      this.settings.preset = 'custom';
      this.emit();
    });
    this.customHost.querySelector('#lineDelay')?.addEventListener('change', (e) => {
      this.settings.lineDelayMs = Number((e.target as HTMLInputElement).value);
      this.emit();
    });
  }
}
