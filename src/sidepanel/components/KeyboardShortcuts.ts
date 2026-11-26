import type { CapabilityReport } from '@/shared/types';
import { dialog } from './AppDialog';
import { t } from '../i18n';
import { icon } from '../icons';

export type ShortcutAction =
  | 'copy'
  | 'paste'
  | 'selectAll'
  | 'clearLine'
  | 'enter'
  | 'shiftEnter'
  | 'interrupt'
  | 'cad'
  | 'eof'
  | 'suspend'
  | 'clearScreen'
  | 'tab'
  | 'escape'
  | 'backspace'
  | 'ctrlAltBackspace'
  | 'ctrlAltF2';

interface ShortcutDef {
  id: ShortcutAction;
  keys: string[];
  labelKey: string;
  /** Which targets support this action; omit = always when target can type */
  adapters?: string[];
  needsConfirm?: boolean;
}

const SHORTCUTS: ShortcutDef[] = [
  { id: 'enter', keys: ['Enter'], labelKey: 'shortcuts.enter' },
  { id: 'tab', keys: ['Tab'], labelKey: 'shortcuts.tab' },
  { id: 'escape', keys: ['Esc'], labelKey: 'shortcuts.escape' },
  { id: 'backspace', keys: ['Backspace'], labelKey: 'shortcuts.backspace' },
  { id: 'copy', keys: ['Ctrl', 'C'], labelKey: 'shortcuts.copy' },
  { id: 'paste', keys: ['Ctrl', 'V'], labelKey: 'shortcuts.paste' },
  { id: 'selectAll', keys: ['Ctrl', 'A'], labelKey: 'shortcuts.selectAll' },
  { id: 'clearLine', keys: ['Ctrl', 'U'], labelKey: 'shortcuts.clearLine', adapters: ['xterm', 'webmks'] },
  { id: 'interrupt', keys: ['Ctrl', 'C'], labelKey: 'shortcuts.interrupt', adapters: ['xterm', 'webmks'], needsConfirm: true },
  { id: 'eof', keys: ['Ctrl', 'D'], labelKey: 'shortcuts.eof', adapters: ['xterm', 'webmks'] },
  { id: 'suspend', keys: ['Ctrl', 'Z'], labelKey: 'shortcuts.suspend', adapters: ['xterm', 'webmks'] },
  { id: 'clearScreen', keys: ['Ctrl', 'L'], labelKey: 'shortcuts.clearScreen', adapters: ['xterm', 'webmks'] },
  { id: 'shiftEnter', keys: ['Shift', 'Enter'], labelKey: 'shortcuts.shiftEnter', adapters: ['textarea', 'contenteditable', 'monaco', 'codemirror'] },
  {
    id: 'cad',
    keys: ['Ctrl', 'Alt', 'Del'],
    labelKey: 'shortcuts.cad',
    adapters: ['webmks'],
    needsConfirm: true,
  },
  {
    id: 'ctrlAltBackspace',
    keys: ['Ctrl', 'Alt', 'Bksp'],
    labelKey: 'shortcuts.ctrlAltBackspace',
    adapters: ['webmks'],
  },
  {
    id: 'ctrlAltF2',
    keys: ['Ctrl', 'Alt', 'F2'],
    labelKey: 'shortcuts.ctrlAltF2',
    adapters: ['webmks'],
  },
];

export class KeyboardShortcuts {
  readonly root: HTMLElement;
  private capability: CapabilityReport | null = null;
  private onAction: (action: ShortcutAction) => void;

  constructor(host: HTMLElement, onAction: (action: ShortcutAction) => void) {
    this.root = host;
    this.onAction = onAction;
    this.render();
  }

  setCapability(cap: CapabilityReport | null): void {
    this.capability = cap;
    this.render();
  }

  private visibleShortcuts(): ShortcutDef[] {
    const adapter = this.capability?.adapterId ?? 'none';
    const canType = Boolean(this.capability?.canType || this.capability?.needsDebugger);
    if (!canType) {
      return SHORTCUTS.filter((s) => ['enter', 'copy', 'paste', 'cad'].includes(s.id));
    }

    return SHORTCUTS.filter((s) => {
      if (!s.adapters) return true;
      if (adapter === 'webmks' && s.adapters.includes('webmks')) return true;
      return s.adapters.includes(adapter);
    });
  }

  private render(): void {
    const items = this.visibleShortcuts();
    this.root.innerHTML = `
      <h2 class="section-title">${icon('keyboard', 14)} ${t('shortcuts.title')}</h2>
      <div class="kbd-row">
        ${items
          .map(
            (s) => `
          <button class="kbd-chip" type="button" data-action="${s.id}" title="${t(s.labelKey)}">
            ${s.keys.map((k) => `<kbd>${k}</kbd>`).join('')}
            <span>${t(s.labelKey)}</span>
          </button>`,
          )
          .join('')}
      </div>
    `;

    this.root.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const action = btn.dataset.action as ShortcutAction;
        const def = SHORTCUTS.find((s) => s.id === action);
        if (def?.needsConfirm) {
          const msg =
            action === 'cad' ? t('shortcuts.confirmCad') : t('shortcuts.confirmInterrupt');
          if (!(await dialog.confirm(msg))) return;
        }
        this.onAction(action);
      });
    });
  }
}
