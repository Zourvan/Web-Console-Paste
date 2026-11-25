import { t } from '../i18n';
import type { TypingSessionState } from '@/shared/types';
import { KEYBOARD_LAYOUTS, type KeyboardLayoutId } from '@/shared/constants';

export interface TypingControlsHandlers {
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onRestart: () => void;
  onClear: () => void;
  onAttachDebugger: () => void;
  onDetachDebugger: () => void;
  onLayoutChange: (layout: KeyboardLayoutId) => void;
}

export class TypingControls {
  readonly root: HTMLElement;
  private state: TypingSessionState = 'idle';
  private debuggerAttached = false;
  private needsDebugger = false;
  private layout: KeyboardLayoutId;
  private handlers: TypingControlsHandlers;

  constructor(
    host: HTMLElement,
    layout: KeyboardLayoutId,
    handlers: TypingControlsHandlers,
  ) {
    this.root = host;
    this.layout = layout;
    this.handlers = handlers;
    this.render();
  }

  setState(state: TypingSessionState, debuggerAttached: boolean, needsDebugger = false): void {
    this.state = state;
    this.debuggerAttached = debuggerAttached;
    this.needsDebugger = needsDebugger;
    this.render();
  }

  setLayout(layout: KeyboardLayoutId): void {
    this.layout = layout;
    this.render();
  }

  private render(): void {
    const running = this.state === 'running';
    const paused = this.state === 'paused';
    const highlightAttach = this.needsDebugger && !this.debuggerAttached;
    this.root.innerHTML = `
      <h2 class="section-title">Controls</h2>
      ${
        highlightAttach
          ? `<div class="editor-stats" style="color:var(--warning)">${t('hint.attachDebugger')}</div>`
          : ''
      }
      <label class="field">${t('layout.label')}
        <select id="layoutSelect">
          ${KEYBOARD_LAYOUTS.map(
            (id) => `<option value="${id}" ${id === this.layout ? 'selected' : ''}>${id.toUpperCase()}</option>`,
          ).join('')}
        </select>
      </label>
      <div class="btn-row">
        <button class="btn btn-primary" id="btnStart" type="button" ${running ? 'disabled' : ''}>${t('controls.start')}</button>
        <button class="btn" id="btnPause" type="button" ${running ? '' : 'disabled'}>${t('controls.pause')}</button>
        <button class="btn" id="btnResume" type="button" ${paused ? '' : 'disabled'}>${t('controls.resume')}</button>
        <button class="btn btn-danger" id="btnStop" type="button" ${
          running || paused ? '' : 'disabled'
        }>${t('controls.stop')}</button>
        <button class="btn" id="btnRestart" type="button">${t('controls.restart')}</button>
        <button class="btn" id="btnClear" type="button">${t('controls.clear')}</button>
      </div>
      <div class="btn-row">
        <button class="btn ${highlightAttach ? 'btn-primary' : ''}" id="btnAttach" type="button" ${
          this.debuggerAttached ? 'disabled' : ''
        }>${t('controls.attachDebugger')}</button>
        <button class="btn" id="btnDetach" type="button" ${this.debuggerAttached ? '' : 'disabled'}>${t(
          'controls.detachDebugger',
        )}</button>
      </div>
    `;

    this.root.querySelector('#btnStart')?.addEventListener('click', () => this.handlers.onStart());
    this.root.querySelector('#btnPause')?.addEventListener('click', () => this.handlers.onPause());
    this.root.querySelector('#btnResume')?.addEventListener('click', () => this.handlers.onResume());
    this.root.querySelector('#btnStop')?.addEventListener('click', () => this.handlers.onStop());
    this.root.querySelector('#btnRestart')?.addEventListener('click', () => this.handlers.onRestart());
    this.root.querySelector('#btnClear')?.addEventListener('click', () => this.handlers.onClear());
    this.root.querySelector('#btnAttach')?.addEventListener('click', () => this.handlers.onAttachDebugger());
    this.root.querySelector('#btnDetach')?.addEventListener('click', () => this.handlers.onDetachDebugger());
    this.root.querySelector<HTMLSelectElement>('#layoutSelect')?.addEventListener('change', (e) => {
      this.handlers.onLayoutChange((e.target as HTMLSelectElement).value as KeyboardLayoutId);
    });
  }
}
