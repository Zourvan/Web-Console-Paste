import type { TypingProgress } from '@/shared/types';
import { t } from '../i18n';

export class ProgressBar {
  readonly root: HTMLElement;

  constructor(host: HTMLElement) {
    this.root = host;
    this.render(null);
  }

  update(progress: TypingProgress | null): void {
    this.render(progress);
  }

  private render(progress: TypingProgress | null): void {
    const pct = progress && progress.total > 0 ? Math.round((progress.charsSent / progress.total) * 100) : 0;
    const sent = progress?.charsSent ?? 0;
    const total = progress?.total ?? 0;
    const remain = progress ? Math.round(progress.estimatedRemainingMs / 1000) : 0;
    this.root.innerHTML = `
      <h2 class="section-title">${t('progress.title')}</h2>
      <div class="progress"><span style="width:${pct}%"></span></div>
      <div class="editor-stats">
        <span>${t('progress.sent', { sent, total })}</span>
        <span>${pct}%</span>
        <span>ETA ${remain}s</span>
      </div>
    `;
  }
}
