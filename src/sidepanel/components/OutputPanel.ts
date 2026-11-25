import type { OutputCaptureStatus } from '@/shared/types';
import { icon } from '../icons';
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
  onOcr: () => void;
}

export class OutputPanel {
  readonly root: HTMLElement;
  private text = '';
  private status: OutputCaptureStatus = 'idle';
  private autoscroll = true;
  private wrap = false;
  private search = '';
  private ocrBusy = false;
  private ocrProgress = '';
  private handlers: OutputPanelHandlers;

  constructor(host: HTMLElement, handlers: OutputPanelHandlers) {
    this.root = host;
    this.handlers = handlers;
    this.render();
  }

  setStatus(status: OutputCaptureStatus): void {
    this.status = status;
    this.updateStatusPill();
    this.updateCaptureButtons();
  }

  setText(text: string): void {
    this.text = text;
    this.renderLines();
  }

  appendText(chunk: string): void {
    this.text += chunk;
    this.renderLines();
  }

  /** Replace panel text (e.g. after OCR). */
  replaceText(text: string): void {
    this.text = text;
    this.renderLines();
  }

  getText(): string {
    return this.text;
  }

  getSelection(): string {
    return window.getSelection()?.toString() ?? '';
  }

  setOcrBusy(busy: boolean, progress = ''): void {
    this.ocrBusy = busy;
    this.ocrProgress = progress;
    const btn = this.root.querySelector('#outOcr') as HTMLButtonElement | null;
    const label = this.root.querySelector('#outOcrLabel');
    const hint = this.root.querySelector('#outOcrHint');
    if (btn) {
      btn.disabled = busy;
      btn.classList.toggle('is-busy', busy);
    }
    if (label) {
      label.textContent = busy
        ? progress || t('output.ocrRunning')
        : t('output.ocr');
    }
    if (hint) {
      hint.textContent = busy
        ? progress || t('output.ocrRunning')
        : t('output.ocrHint');
    }
  }

  private render(): void {
    this.root.innerHTML = `
      <div class="output-panel">
        <div class="output-header">
          <h2 class="section-title">${icon('terminal', 14)} ${t('tabs.output')}</h2>
          <span class="status-pill" id="captureStatus" data-status="waiting">${t('status.waiting')}</span>
        </div>

        <button class="btn btn-primary btn-ocr" id="outOcr" type="button">
          ${icon('scanText', 16)}
          <span id="outOcrLabel">${t('output.ocr')}</span>
        </button>
        <p class="output-hint" id="outOcrHint">${t('output.ocrHint')}</p>

        <div class="output-toolbar">
          <div class="icon-btn-row" role="group" aria-label="Capture">
            <button class="btn btn-ghost btn-icon" id="outStart" type="button" title="${t('output.startCapture')}" aria-label="${t('output.startCapture')}">${icon('play', 15)}</button>
            <button class="btn btn-ghost btn-icon" id="outPause" type="button" title="${t('output.pauseCapture')}" aria-label="${t('output.pauseCapture')}">${icon('pause', 15)}</button>
            <button class="btn btn-ghost btn-icon" id="outResume" type="button" title="${t('output.resumeCapture')}" aria-label="${t('output.resumeCapture')}">${icon('play', 15)}</button>
            <button class="btn btn-ghost btn-icon" id="outStop" type="button" title="${t('output.stopCapture')}" aria-label="${t('output.stopCapture')}">${icon('square', 15)}</button>
          </div>
          <span class="toolbar-sep" aria-hidden="true"></span>
          <div class="icon-btn-row" role="group" aria-label="Clipboard">
            <button class="btn btn-ghost btn-icon" id="outCopyAll" type="button" title="${t('output.copyAll')}" aria-label="${t('output.copyAll')}">${icon('copy', 15)}</button>
            <button class="btn btn-ghost btn-icon" id="outCopySel" type="button" title="${t('output.copySelection')}" aria-label="${t('output.copySelection')}">${icon('fileText', 15)}</button>
            <button class="btn btn-ghost btn-icon" id="outCopyN" type="button" title="${t('output.copyLastN')}" aria-label="${t('output.copyLastN')}">${icon('listEnd', 15)}</button>
            <button class="btn btn-ghost btn-icon" id="outDownload" type="button" title="${t('output.download')}" aria-label="${t('output.download')}">${icon('download', 15)}</button>
            <button class="btn btn-ghost btn-icon" id="outClear" type="button" title="${t('output.clear')}" aria-label="${t('output.clear')}">${icon('trash', 15)}</button>
          </div>
          <div class="output-toggles">
            <label class="check tight" title="${t('output.autoscroll')}">
              <input id="outAutoscroll" type="checkbox" ${this.autoscroll ? 'checked' : ''}/>
              <span>${t('output.autoscroll')}</span>
            </label>
            <label class="check tight" title="${t('output.wrap')}">
              <input id="outWrap" type="checkbox" ${this.wrap ? 'checked' : ''}/>
              <span>${t('output.wrap')}</span>
            </label>
          </div>
        </div>

        <div class="output-search">
          ${icon('search', 14)}
          <input id="outSearch" type="search" placeholder="${t('output.search')}" />
        </div>

        <div class="output-host ${this.wrap ? 'wrap' : ''}" id="outHost"></div>
      </div>
    `;

    this.root.querySelector('#outOcr')?.addEventListener('click', () => {
      if (!this.ocrBusy) this.handlers.onOcr();
    });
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
    if (this.ocrBusy) this.setOcrBusy(true, this.ocrProgress);
    this.renderLines();
  }

  private updateStatusPill(): void {
    const el = this.root.querySelector('#captureStatus');
    if (!el) return;
    const key =
      this.status === 'active'
        ? 'capture_active'
        : this.status === 'paused'
          ? 'capture_paused'
          : this.status === 'unsupported'
            ? 'capture_unsupported'
            : this.status === 'no_output'
              ? 'no_output'
              : 'waiting';
    el.textContent = t(`status.${key}`);
    (el as HTMLElement).dataset.status = key;
  }

  private updateCaptureButtons(): void {
    const start = this.root.querySelector('#outStart') as HTMLButtonElement | null;
    const pause = this.root.querySelector('#outPause') as HTMLButtonElement | null;
    const resume = this.root.querySelector('#outResume') as HTMLButtonElement | null;
    const stop = this.root.querySelector('#outStop') as HTMLButtonElement | null;
    const active = this.status === 'active';
    const paused = this.status === 'paused';
    const unsupported = this.status === 'unsupported' || this.status === 'no_output';

    if (start) {
      start.disabled = active || paused || unsupported;
      start.hidden = active || paused;
    }
    if (pause) {
      pause.hidden = !active;
      pause.disabled = !active;
    }
    if (resume) {
      resume.hidden = !paused;
      resume.disabled = !paused;
    }
    if (stop) {
      stop.disabled = !(active || paused);
    }
  }

  private renderLines(): void {
    const host = this.root.querySelector('#outHost');
    if (!host) return;

    if (!this.text.trim()) {
      host.innerHTML = `<div class="output-empty">${escapeHtml(t('output.empty'))}</div>`;
      return;
    }

    const lines = this.text.split(/\r\n|\r|\n/);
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
