import type { CapabilityReport, ConnectionStatus } from '@/shared/types';
import { icon } from '../icons';
import { t } from '../i18n';

export class TargetStatus {
  private collapsed = true;
  private lastCap: CapabilityReport | null = null;
  private lastDebuggerAttached = false;

  constructor(
    private host: HTMLElement,
    private headerPill: HTMLElement,
    private onRefresh: () => void,
    private onAttach: () => void,
    private onDetach: () => void,
  ) {
    this.render();
  }

  setStatus(status: ConnectionStatus): void {
    this.headerPill.dataset.status = status;
    this.headerPill.textContent = t(`status.${status}`);
  }

  update(
    cap: CapabilityReport | null,
    typing: boolean,
    debuggerAttached: boolean,
  ): void {
    let status: ConnectionStatus = 'waiting';
    if (!cap) status = 'waiting';
    else if (typing) status = 'typing';
    else if (debuggerAttached) status = 'debugger_attached';
    else if (cap.canType && cap.verified) status = 'connected';
    else if (cap.needsDebugger) status = 'needs_debugger';
    else if (!cap.url) status = 'waiting';
    else status = 'unsupported';

    this.setStatus(status);
    this.lastCap = cap;
    this.lastDebuggerAttached = debuggerAttached;
    this.render();
  }

  private hostname(url: string): string {
    try {
      return new URL(url).hostname || url;
    } catch {
      return url || '—';
    }
  }

  private render(): void {
    const cap = this.lastCap;
    const debuggerAttached = this.lastDebuggerAttached;
    const host = cap?.url ? this.hostname(cap.url) : '—';
    const adapter = cap?.adapterId ?? '—';
    const details = cap?.details ?? '';
    const needsDbg = Boolean(cap?.needsDebugger && !debuggerAttached);
    const summary = host !== '—' ? host : t('target.label');

    this.host.classList.toggle('is-collapsed', this.collapsed);
    this.host.innerHTML = `
      <button class="target-toggle" id="btnToggleTarget" type="button" aria-expanded="${!this.collapsed}">
        <span class="target-toggle-left">
          <span class="target-chevron">${icon(this.collapsed ? 'chevronRight' : 'chevronDown', 16)}</span>
          ${icon('crosshair', 14)}
          <span class="section-title" style="margin:0">${t('target.label')}</span>
          <span class="target-summary" title="${escapeHtml(cap?.url ?? '')}">${escapeHtml(summary)}</span>
        </span>
        <span class="target-toggle-right">
          <span class="status-pill" data-status="${this.headerPill.dataset.status ?? 'waiting'}">${this.headerPill.textContent ?? ''}</span>
        </span>
      </button>
      <div class="target-body ${this.collapsed ? 'hidden' : ''}">
        <div class="target-meta">
          <div class="row">
            ${icon('globe', 14)}
            <span class="host" title="${cap?.url ?? ''}">${escapeHtml(host)}</span>
            <button class="btn btn-ghost btn-icon" id="btnRefreshTarget" type="button" title="${t('target.refresh')}" aria-label="${t('target.refresh')}">${icon('refresh', 16)}</button>
          </div>
          <div class="row">
            ${icon('cable', 14)}
            <span class="adapter" title="${escapeHtml(details)}">${escapeHtml(adapter)}${details ? ` — ${escapeHtml(details)}` : ''}</span>
          </div>
        </div>
        <div class="btn-row">
          <button class="btn ${needsDbg ? 'btn-primary' : ''}" id="btnAttach" type="button" ${debuggerAttached ? 'disabled' : ''}>
            ${icon('bug', 14)} ${t('controls.attachDebugger')}
          </button>
          <button class="btn" id="btnDetach" type="button" ${debuggerAttached ? '' : 'disabled'}>
            ${t('controls.detachDebugger')}
          </button>
        </div>
      </div>
    `;

    this.host.querySelector('#btnToggleTarget')?.addEventListener('click', (e) => {
      // Don't toggle when clicking nested controls — only the header button itself
      e.preventDefault();
      this.collapsed = !this.collapsed;
      this.render();
    });
    this.host.querySelector('#btnRefreshTarget')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onRefresh();
    });
    this.host.querySelector('#btnAttach')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onAttach();
    });
    this.host.querySelector('#btnDetach')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onDetach();
    });
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
