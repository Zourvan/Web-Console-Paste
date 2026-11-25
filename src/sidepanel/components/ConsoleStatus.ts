import type { CapabilityReport, ConnectionStatus } from '@/shared/types';
import { t } from '../i18n';

export class ConsoleStatus {
  constructor(
    private statusEl: HTMLElement,
    private urlEl: HTMLElement,
    private adapterEl: HTMLElement,
  ) {}

  setStatus(status: ConnectionStatus): void {
    this.statusEl.dataset.status = status;
    this.statusEl.textContent = t(`status.${status}`);
  }

  updateFromCapability(
    cap: CapabilityReport | null,
    typing: boolean,
    debuggerAttached: boolean,
  ): void {
    if (!cap) {
      this.setStatus('waiting');
      this.urlEl.textContent = '—';
      this.adapterEl.textContent = '—';
      return;
    }
    this.urlEl.textContent = cap.url || '—';
    this.adapterEl.textContent = `${cap.adapterId}${cap.details ? ` — ${cap.details}` : ''}`;

    if (typing) this.setStatus('typing');
    else if (debuggerAttached) this.setStatus('debugger_attached');
    else if (cap.canType && cap.verified) this.setStatus('connected');
    else if (cap.needsDebugger) this.setStatus('needs_debugger');
    else if (!cap.url) this.setStatus('waiting');
    else this.setStatus('unsupported');
  }
}
