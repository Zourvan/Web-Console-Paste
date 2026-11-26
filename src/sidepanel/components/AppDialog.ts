import { t } from '../i18n';

type DialogKind = 'alert' | 'confirm' | 'prompt';

interface OpenOptions {
  kind: DialogKind;
  message: string;
  title?: string;
  defaultValue?: string;
}

type DialogResult = boolean | string | null | void;

let host: HTMLElement | null = null;
let open = false;
let settle: ((value: DialogResult) => void) | null = null;

function ensureHost(): HTMLElement {
  if (host) return host;
  host = document.createElement('div');
  host.id = 'appDialog';
  host.className = 'modal-backdrop app-dialog';
  host.setAttribute('role', 'dialog');
  host.setAttribute('aria-modal', 'true');
  host.innerHTML = `
    <div class="modal app-dialog-card">
      <h3 id="appDialogTitle"></h3>
      <p id="appDialogMessage"></p>
      <div id="appDialogPromptWrap" class="app-dialog-prompt hidden">
        <input id="appDialogInput" type="text" class="app-dialog-input" autocomplete="off" />
      </div>
      <div class="btn-row app-dialog-actions">
        <button class="btn btn-primary" id="appDialogOk" type="button"></button>
        <button class="btn" id="appDialogCancel" type="button"></button>
      </div>
    </div>
  `;
  document.body.appendChild(host);

  host.addEventListener('click', (e) => {
    if (e.target === host) closeWith(false);
  });

  host.querySelector('#appDialogOk')?.addEventListener('click', () => {
    const kind = host!.dataset.kind as DialogKind;
    if (kind === 'prompt') {
      closeWith((host!.querySelector('#appDialogInput') as HTMLInputElement).value);
      return;
    }
    if (kind === 'confirm') {
      closeWith(true);
      return;
    }
    closeWith(undefined);
  });

  host.querySelector('#appDialogCancel')?.addEventListener('click', () => {
    const kind = host!.dataset.kind as DialogKind;
    closeWith(kind === 'prompt' ? null : false);
  });

  host.querySelector('#appDialogInput')?.addEventListener('keydown', (e) => {
    if ((e as KeyboardEvent).key === 'Enter') {
      e.preventDefault();
      (host!.querySelector('#appDialogOk') as HTMLButtonElement).click();
    }
  });

  document.addEventListener(
    'keydown',
    (e) => {
      if (!open || e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      const kind = host!.dataset.kind as DialogKind;
      closeWith(kind === 'alert' ? undefined : kind === 'prompt' ? null : false);
    },
    true,
  );

  return host;
}

function closeWith(value: DialogResult): void {
  if (!open || !host) return;
  open = false;
  host.classList.remove('open');
  host.dataset.kind = '';
  const done = settle;
  settle = null;
  done?.(value);
}

function openDialog(options: OpenOptions): Promise<DialogResult> {
  const el = ensureHost();
  if (open) closeWith(options.kind === 'prompt' ? null : false);

  return new Promise((resolve) => {
    settle = resolve;
    open = true;
    el.dataset.kind = options.kind;

    const title = el.querySelector('#appDialogTitle') as HTMLElement;
    const message = el.querySelector('#appDialogMessage') as HTMLElement;
    const promptWrap = el.querySelector('#appDialogPromptWrap') as HTMLElement;
    const input = el.querySelector('#appDialogInput') as HTMLInputElement;
    const ok = el.querySelector('#appDialogOk') as HTMLButtonElement;
    const cancel = el.querySelector('#appDialogCancel') as HTMLButtonElement;

    const defaultTitle =
      options.kind === 'alert'
        ? t('dialog.notice')
        : options.kind === 'confirm'
          ? t('dialog.confirm')
          : t('dialog.prompt');

    title.textContent = options.title || defaultTitle;
    message.textContent = options.message;
    ok.textContent = t('dialog.ok');
    cancel.textContent = t('dialog.cancel');

    const showCancel = options.kind !== 'alert';
    cancel.classList.toggle('hidden', !showCancel);
    promptWrap.classList.toggle('hidden', options.kind !== 'prompt');

    if (options.kind === 'prompt') {
      input.value = options.defaultValue ?? '';
    }

    el.classList.add('open');
    el.setAttribute('aria-label', title.textContent || 'Dialog');

    requestAnimationFrame(() => {
      if (options.kind === 'prompt') {
        input.focus();
        input.select();
      } else {
        ok.focus();
      }
    });
  });
}

export const dialog = {
  isOpen(): boolean {
    return open;
  },

  alert(message: string, title?: string): Promise<void> {
    return openDialog({ kind: 'alert', message, title }) as Promise<void>;
  },

  confirm(message: string, title?: string): Promise<boolean> {
    return openDialog({ kind: 'confirm', message, title }) as Promise<boolean>;
  },

  prompt(message: string, defaultValue = '', title?: string): Promise<string | null> {
    return openDialog({ kind: 'prompt', message, defaultValue, title }) as Promise<string | null>;
  },
};
