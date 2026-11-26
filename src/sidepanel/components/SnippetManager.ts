import { SNIPPET_CATEGORIES, type SnippetCategory } from '@/shared/constants';
import type { Snippet } from '@/shared/types';
import { dialog } from './AppDialog';
import { t } from '../i18n';

export class SnippetManager {
  readonly root: HTMLElement;
  private snippets: Snippet[] = [];
  private filter = '';
  private onChange: (snippets: Snippet[]) => void;
  private onInsert: (content: string) => void;

  constructor(
    host: HTMLElement,
    onChange: (snippets: Snippet[]) => void,
    onInsert: (content: string) => void,
  ) {
    this.root = host;
    this.onChange = onChange;
    this.onInsert = onInsert;
    this.render();
  }

  setSnippets(snippets: Snippet[]): void {
    this.snippets = [...snippets].sort((a, b) => a.order - b.order);
    this.render();
  }

  private persist(): void {
    this.onChange(this.snippets);
    this.render();
  }

  private render(): void {
    const filtered = this.snippets.filter((s) => {
      if (!this.filter) return true;
      const q = this.filter.toLowerCase();
      return s.title.toLowerCase().includes(q) || s.content.toLowerCase().includes(q) || s.category.toLowerCase().includes(q);
    });

    this.root.innerHTML = `
      <h2 class="section-title">${t('snippets.title')}</h2>
      <div class="btn-row">
        <button class="btn btn-primary" id="snipSave" type="button">${t('snippets.save')}</button>
        <button class="btn" id="snipImport" type="button">${t('snippets.import')}</button>
        <button class="btn" id="snipExport" type="button">${t('snippets.export')}</button>
      </div>
      <input class="field" id="snipSearch" type="search" placeholder="${t('snippets.search')}" value="${this.filter}" style="width:100%;background:var(--bg);border:1px solid var(--border);color:var(--text);border-radius:6px;padding:0.4rem 0.5rem;font:12px var(--sans)" />
      <div id="snipList">
        ${
          filtered.length === 0
            ? `<div class="editor-stats">${t('snippets.empty')}</div>`
            : filtered
                .map(
                  (s) => `
            <div class="snippet-item" data-id="${s.id}">
              <button class="btn btn-ghost" data-fav="${s.id}" type="button">${s.favorite ? '★' : '☆'}</button>
              <div class="title" data-insert="${s.id}">${escapeHtml(s.title)} <span style="color:var(--muted)">[${s.category}]</span></div>
              <button class="btn btn-ghost" data-del="${s.id}" type="button">✕</button>
            </div>`,
                )
                .join('')
        }
      </div>
      <input id="snipFile" type="file" accept="application/json,.json" class="hidden" />
    `;

    this.root.querySelector('#snipSearch')?.addEventListener('input', (e) => {
      this.filter = (e.target as HTMLInputElement).value;
      this.render();
    });

    this.root.querySelector('#snipSave')?.addEventListener('click', async () => {
      const title = await dialog.prompt(t('snippets.titlePrompt'));
      if (!title) return;
      const content = await dialog.prompt(t('snippets.contentPrompt'));
      if (content == null) return;
      const category = ((await dialog.prompt(
        `${t('snippets.categoryPrompt')} (${SNIPPET_CATEGORIES.join(', ')})`,
        'Custom',
      )) || 'Custom') as SnippetCategory;
      this.snippets.push({
        id: crypto.randomUUID(),
        title,
        content,
        category: SNIPPET_CATEGORIES.includes(category) ? category : 'Custom',
        favorite: false,
        order: this.snippets.length,
        updatedAt: Date.now(),
      });
      this.persist();
    });

    this.root.querySelectorAll<HTMLElement>('[data-insert]').forEach((el) => {
      el.addEventListener('click', () => {
        const snip = this.snippets.find((s) => s.id === el.dataset.insert);
        if (snip) this.onInsert(snip.content);
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-fav]').forEach((el) => {
      el.addEventListener('click', () => {
        const snip = this.snippets.find((s) => s.id === el.dataset.fav);
        if (snip) {
          snip.favorite = !snip.favorite;
          this.persist();
        }
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-del]').forEach((el) => {
      el.addEventListener('click', () => {
        this.snippets = this.snippets.filter((s) => s.id !== el.dataset.del);
        this.persist();
      });
    });

    this.root.querySelector('#snipExport')?.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(this.snippets, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'typebridge-snippets.json';
      a.click();
      URL.revokeObjectURL(url);
    });

    const file = this.root.querySelector<HTMLInputElement>('#snipFile')!;
    this.root.querySelector('#snipImport')?.addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      if (!f) return;
      try {
        const raw = JSON.parse(await f.text()) as Snippet[];
        if (!Array.isArray(raw)) throw new Error('Invalid');
        this.snippets = raw.map((s, i) => ({
          id: s.id || crypto.randomUUID(),
          title: String(s.title || `Snippet ${i + 1}`),
          content: String(s.content || ''),
          category: (s.category as SnippetCategory) || 'Custom',
          favorite: Boolean(s.favorite),
          order: Number(s.order) || i,
          updatedAt: Number(s.updatedAt) || Date.now(),
        }));
        this.persist();
      } catch {
        void dialog.alert(t('snippets.invalidJson'));
      }
      file.value = '';
    });
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
