import type { UiLanguage } from '@/shared/types';
import en from './en.json';
import fa from './fa.json';

const catalogs: Record<UiLanguage, Record<string, string>> = {
  en,
  fa,
};

let current: UiLanguage = 'en';

export function setLanguage(lang: UiLanguage): void {
  current = lang;
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
}

export function getLanguage(): UiLanguage {
  return current;
}

export function t(key: string, vars?: Record<string, string | number>): string {
  const catalog = catalogs[current] ?? catalogs.en;
  let value = catalog[key] ?? catalogs.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      value = value.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
  }
  return value;
}

export function applyTranslations(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key) el.textContent = t(key);
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-placeholder]').forEach((el) => {
    const key = el.dataset.i18nPlaceholder;
    if (key && 'placeholder' in el) {
      (el as HTMLInputElement).placeholder = t(key);
    }
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach((el) => {
    const key = el.dataset.i18nTitle;
    if (key) el.title = t(key);
  });
}
