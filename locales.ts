export type Locale = 'en' | 'zh-TW' | 'zh-CN' | 'ja' | 'ko';
type Messages = { name:string; dir:'ltr'|'rtl'; change:string; close:string; retry:string; failed:string; open:string; export:string };
export const languages = {
  en: {code:'en',name:'English',dir:'ltr',change:'Change Language',close:'Close',retry:'Retry',failed:'Language not synced.',open:'Open PDF',export:'Export PDF'},
  'zh-TW': {code:'zh-TW',name:'繁體中文',dir:'ltr',change:'變更語言',close:'關閉',retry:'重試',failed:'語言尚未同步。',open:'開啟 PDF',export:'匯出 PDF'},
  'zh-CN': {code:'zh-CN',name:'简体中文',dir:'ltr',change:'更改语言',close:'关闭',retry:'重试',failed:'语言尚未同步。',open:'打开 PDF',export:'导出 PDF'},
  ja: {code:'ja',name:'日本語',dir:'ltr',change:'言語を変更',close:'閉じる',retry:'再試行',failed:'言語が同期されていません。',open:'PDF を開く',export:'PDF を書き出す'},
  ko: {code:'ko',name:'한국어',dir:'ltr',change:'언어 변경',close:'닫기',retry:'다시 시도',failed:'언어가 동기화되지 않았습니다.',open:'PDF 열기',export:'PDF 내보내기'}
} satisfies { [L in Locale]: Messages & {code:L} };
export function isLocale(value:unknown):value is Locale {
  return typeof value==='string' && Object.hasOwn(languages,value);
}
export function initialLocale(profile:unknown,cookie:unknown):Locale {
  return isLocale(profile) ? profile : isLocale(cookie) ? cookie : 'en';
}
