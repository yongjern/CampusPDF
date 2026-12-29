'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { languages, type Locale } from './locales';

type LanguageState = { locale: Locale; choose: (value: Locale) => void; failed: boolean };
const Context = createContext<LanguageState | null>(null);
export function useLanguage() {
  const state = useContext(Context);
  if (!state) throw Error('E_LANGUAGE_PROVIDER');
  return { ...state, t: languages[state.locale], number: new Intl.NumberFormat(state.locale) };
}

export function LanguageProvider({ initial, signedIn, children }: { initial: Locale; signedIn: boolean; children: ReactNode }) {
  const [locale, setLocale] = useState(initial);
  const [failed, setFailed] = useState(false);
  const queue = useRef(Promise.resolve());
  const latest = useRef(0);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = languages[locale].dir;
  }, [locale]);
  function choose(value: Locale) {
    setLocale(value);
    setFailed(false);
    document.cookie = `ui_locale=${value}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
    if (!signedIn) return;
    const revision = ++latest.current;
    queue.current = queue.current.then(async () => {
      if (revision !== latest.current) return;
      try {
        const res = await fetch('/api/locale', {method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify({locale:value}), signal:AbortSignal.timeout(8000)});
        if (!res.ok) throw Error('E_SYNC');
      } catch {
        if (revision === latest.current) setFailed(true);
      }
    });
  }
  return <Context.Provider value={{locale,choose,failed}}>{children}</Context.Provider>;
}

export function ChangeLanguageButton() {
  const { locale, choose, failed, t } = useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button type="button" aria-haspopup="dialog" onClick={()=>dialog.current?.showModal()}>{t.change} · {t.name}</button>
    <dialog ref={dialog} aria-label={t.change}>
      <form method="dialog">
        {Object.values(languages).map(item => <button key={item.code} type="submit" lang={item.code} aria-pressed={item.code===locale} onClick={()=>choose(item.code)}>{item.name}</button>)}
        <button type="submit">{t.close}</button>
      </form>
    </dialog>
    {failed && <span role="status">{t.failed} <button type="button" onClick={()=>choose(locale)}>{t.retry}</button></span>}
  </>;
}
