import type { TypingSessionState } from '@/shared/types';
import { KEYBOARD_LAYOUTS, type KeyboardLayoutId } from '@/shared/constants';
import { icon } from '../icons';
import { t } from '../i18n';

export interface ActionHandlers {
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onLayoutChange: (layout: KeyboardLayoutId) => void;
  onSendOnEnterChange: (enabled: boolean) => void;
  onCmdDelayChange: (ms: number) => void;
}

export class TypingActionBar {
  private state: TypingSessionState = 'idle';
  private layout: KeyboardLayoutId;
  private sendOnEnter: boolean;
  private cmdDelayMs: number;

  constructor(
    private host: HTMLElement,
    layout: KeyboardLayoutId,
    sendOnEnter: boolean,
    cmdDelayMs: number,
    private handlers: ActionHandlers,
  ) {
    this.layout = layout;
    this.sendOnEnter = sendOnEnter;
    this.cmdDelayMs = cmdDelayMs;
    this.render();
  }

  setState(state: TypingSessionState): void {
    this.state = state;
    this.render();
  }

  setLayout(layout: KeyboardLayoutId): void {
    this.layout = layout;
    this.render();
  }

  setSendOnEnter(enabled: boolean): void {
    this.sendOnEnter = enabled;
    this.render();
  }

  setCmdDelay(ms: number): void {
    this.cmdDelayMs = ms;
    this.render();
  }

  private render(): void {
    const running = this.state === 'running';
    const paused = this.state === 'paused';
    const startLabel = paused ? t('controls.resume') : t('controls.send');
    const startIcon = paused ? icon('play', 14) : icon('send', 14);

    this.host.innerHTML = `
      <h2 class="section-title">${icon('send', 14)} Controls</h2>
      <label class="field">${t('layout.label')}
        <select id="layoutSelect">
          ${KEYBOARD_LAYOUTS.map(
            (id) => `<option value="${id}" ${id === this.layout ? 'selected' : ''}>${id.toUpperCase()}</option>`,
          ).join('')}
        </select>
      </label>
      <div class="setting-row" title="${t('controls.sendOnEnterHint')}">
        <div class="label"><strong>${t('controls.sendOnEnter')}</strong></div>
        <label class="toggle">
          <input id="sendOnEnter" type="checkbox" ${this.sendOnEnter ? 'checked' : ''}/>
          <span></span>
        </label>
      </div>
      <label class="field" title="${t('script.cmdDelayHint')}">${t('script.cmdDelay')}
        <input id="cmdDelay" type="number" min="0" step="500" value="${this.cmdDelayMs}" />
      </label>
      <p class="field-hint">${t('script.cmdDelayHint')}</p>
      <div class="action-bar">
        <button class="btn btn-primary" id="btnStart" type="button" ${running ? 'disabled' : ''}>
          ${startIcon} ${startLabel}
        </button>
        <button class="btn" id="btnPause" type="button" ${running ? '' : 'disabled'}>
          ${icon('pause', 14)} ${t('controls.pause')}
        </button>
        <button class="btn btn-danger" id="btnStop" type="button" ${running || paused ? '' : 'disabled'}>
          ${icon('square', 14)} ${t('controls.stop')}
        </button>
      </div>
    `;

    this.host.querySelector('#btnStart')?.addEventListener('click', () => {
      if (paused) this.handlers.onResume();
      else this.handlers.onStart();
    });
    this.host.querySelector('#btnPause')?.addEventListener('click', () => this.handlers.onPause());
    this.host.querySelector('#btnStop')?.addEventListener('click', () => this.handlers.onStop());
    this.host.querySelector('#layoutSelect')?.addEventListener('change', (e) => {
      this.handlers.onLayoutChange((e.target as HTMLSelectElement).value as KeyboardLayoutId);
    });
    this.host.querySelector('#sendOnEnter')?.addEventListener('change', (e) => {
      this.handlers.onSendOnEnterChange((e.target as HTMLInputElement).checked);
    });
    this.host.querySelector('#cmdDelay')?.addEventListener('change', (e) => {
      const ms = Math.max(0, Number((e.target as HTMLInputElement).value) || 0);
      this.handlers.onCmdDelayChange(ms);
    });
  }
}
