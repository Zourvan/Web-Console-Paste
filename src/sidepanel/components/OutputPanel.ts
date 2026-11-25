import type { OutputCaptureStatus } from '@/shared/types';
import { t } from '../i18n';

export interface OutputPanelHandlers {
  onStartCapture: () => void;
  onPauseCapture: () => void;
  onResumeCapture: () => void;
  onStopCapture: () => void;
  onCopyAll: () => void;
  onCopySelection: () => void;
  onCopyLastN: () => void;
  onDownload: () => void;
  onClear: () => void;
  onToggleAutoscroll: (v: boolean) => void;
  onToggleWrap: (v: boolean) => void;
}

export class OutputPanel {
  readonly root: HTMLElement;
  private text = '';
  private status: OutputCaptureStatus = 'idle';
  private autoscroll = true;
  private wrap = false;
  private search = '';
  private handlers: OutputPanelHandlers;

  constructor(host: HTMLElement, handlers: OutputPanelHandlers) {
    this.root = host;
    this.handlers = handlers;
    this.render();
  }

  setStatus(status: OutputCaptureStatus): void {
    this.status = status;
    const el = this.root.querySelector('#captureStatus');
    if (el) {
      const key =
        status === 'active'
          ? 'capture_active'
          : status === 'paused'
            ? 'capture_paused'
            : status === 'unsupported'
              ? 'capture_unsupported'
              : status === 'no_output'
                ? 'no_output'
                : 'waiting';
      el.textContent = t(`status.${key}`);
      (el as HTMLElement).dataset.status = key;
    }
  }

  setText(text: string): void {
    this.text = text;
    this.renderLines();
  }

  appendText(chunk: string): void {
    this.text += chunk;
    this.renderLines();
  }

  getText(): string {
    return this.text;
  }

  getSelection(): string {
    return window.getSelection()?.toString() ?? '';
  }

  private render(): void {
    this.root.innerHTML = `
      <div class="btn-row" style="justify-content:space-between;align-items:center">
        <h2 class="section-title" style="margin:0">OUTPUT</h2>
        <span class="status-pill" id="captureStatus" data-status="waiting">${t('status.waiting')}</span>
      </div>
      <div class="btn-row">
        <button class="btn" id="outStart" type="button">${t('output.startCapture')}</button>
        <button class="btn" id="outPause" type="button">${t('output.pauseCapture')}</button>
        <button class="btn" id="outResume" type="button">${t('output.resumeCapture')}</button>
        <button class="btn" id="outStop" type="button">${t('output.stopCapture')}</button>
      </div>
      <div class="btn-row">
        <button class="btn" id="outCopyAll" type="button">${t('output.copyAll')}</button>
        <button class="btn" id="outCopySel" type="button">${t('output.copySelection')}</button>
        <button class="btn" id="outCopyN" type="button">${t('output.copyLastN')}</button>
        <button class="btn" id="outDownload" type="button">${t('output.download')}</button>
        <button class="btn" id="outClear" type="button">${t('output.clear')}</button>
      </div>
      <div class="btn-row">
        <label class="check"><input id="outAutoscroll" type="checkbox" ${this.autoscroll ? 'checked' : ''}/> ${t('output.autoscroll')}</label>
        <label class="check"><input id="outWrap" type="checkbox" ${this.wrap ? 'checked' : ''}/> ${t('output.wrap')}</label>
      </div>
      <input id="outSearch" type="search" placeholder="${t('output.search')}" style="width:100%;background:var(--bg);border:1px solid var(--border);color:var(--text);border-radius:6px;padding:0.4rem 0.5rem;font:12px var(--mono)" />
      <div class="output-host ${this.wrap ? 'wrap' : ''}" id="outHost"></div>
    `;

    this.root.querySelector('#outStart')?.addEventListener('click', () => this.handlers.onStartCapture());
    this.root.querySelector('#outPause')?.addEventListener('click', () => this.handlers.onPauseCapture());
    this.root.querySelector('#outResume')?.addEventListener('click', () => this.handlers.onResumeCapture());
    this.root.querySelector('#outStop')?.addEventListener('click', () => this.handlers.onStopCapture());
    this.root.querySelector('#outCopyAll')?.addEventListener('click', () => this.handlers.onCopyAll());
    this.root.querySelector('#outCopySel')?.addEventListener('click', () => this.handlers.onCopySelection());
    this.root.querySelector('#outCopyN')?.addEventListener('click', () => this.handlers.onCopyLastN());
    this.root.querySelector('#outDownload')?.addEventListener('click', () => this.handlers.onDownload());
    this.root.querySelector('#outClear')?.addEventListener('click', () => {
      this.text = '';
      this.renderLines();
      this.handlers.onClear();
    });
    this.root.querySelector('#outAutoscroll')?.addEventListener('change', (e) => {
      this.autoscroll = (e.target as HTMLInputElement).checked;
      this.handlers.onToggleAutoscroll(this.autoscroll);
    });
    this.root.querySelector('#outWrap')?.addEventListener('change', (e) => {
      this.wrap = (e.target as HTMLInputElement).checked;
      this.handlers.onToggleWrap(this.wrap);
      this.root.querySelector('#outHost')?.classList.toggle('wrap', this.wrap);
    });
    this.root.querySelector('#outSearch')?.addEventListener('input', (e) => {
      this.search = (e.target as HTMLInputElement).value;
      this.renderLines();
    });

    this.setStatus(this.status);
    this.renderLines();
  }

  private renderLines(): void {
    const host = this.root.querySelector('#outHost');
    if (!host) return;
    const lines = this.text ? this.text.split(/\r\n|\r|\n/) : [];
    const q = this.search.toLowerCase();
    host.innerHTML = lines
      .map((line, i) => {
        if (q && !line.toLowerCase().includes(q)) return '';
        return `<div class="output-line"><span class="ln">${i + 1}</span><span>${escapeHtml(line)}</span></div>`;
      })
      .join('');
    if (this.autoscroll) host.scrollTop = host.scrollHeight;
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
