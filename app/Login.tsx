'use client';

import { useState, type FormEvent } from 'react';
import { ChangeLanguageButton, useLanguage } from '../Language';
import { labels } from './labels';

const copy = {
  en: ['Sign in to CampusPDF', 'Start local session', 'Free development session. Your work stays in this browser.', 'Email address', 'Send sign-in code', 'Check your email', 'Enter the code sent to', 'Sign in', 'Use another email', 'Sign-in is unavailable. Contact the site administrator.', 'One-time code'],
  'zh-TW': ['登入 CampusPDF', '開始本機工作階段', '免費開發模式。文件只儲存在這個瀏覽器中。', '電子郵件地址', '傳送登入碼', '請查看電子郵件', '請輸入傳送至此信箱的驗證碼：', '登入', '使用其他信箱', '目前無法登入，請聯絡網站管理員。', '一次性驗證碼'],
  'zh-CN': ['登录 CampusPDF', '开始本地会话', '免费开发模式。文件仅保存在此浏览器中。', '电子邮箱', '发送登录码', '请查收邮件', '请输入发送到此邮箱的验证码：', '登录', '使用其他邮箱', '暂时无法登录，请联系网站管理员。', '一次性验证码'],
  ja: ['CampusPDF にログイン', 'ローカルセッションを開始', '無料の開発モードです。作業はこのブラウザーにのみ保存されます。', 'メールアドレス', 'ログインコードを送信', 'メールをご確認ください', '次の宛先に送信したコードを入力してください：', 'ログイン', '別のメールアドレスを使用', 'ログインできません。管理者にお問い合わせください。', 'ワンタイムコード'],
  ko: ['CampusPDF 로그인', '로컬 세션 시작', '무료 개발 모드입니다. 문서는 이 브라우저에만 저장됩니다.', '이메일 주소', '로그인 코드 보내기', '이메일을 확인하세요', '다음 주소로 보낸 코드를 입력하세요:', '로그인', '다른 이메일 사용', '로그인할 수 없습니다. 관리자에게 문의하세요.', '일회용 코드'],
};

export default function Login({ method, landscape }: { method: 'local' | 'email' | 'disabled'; landscape: string }) {
  const { locale, t } = useLanguage();
  const [title, start, note, address, send, check, sent, login, reset, unavailable, code] = copy[locale];
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const label = labels(locale);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const target = email || String(data.get('email')).trim();
    setPending(true);
    setFailed(false);
    try {
      const response = await fetch('/api/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: target, token: email ? data.get('token') : undefined }),
      });
      if (!response.ok) setFailed(true);
      else if (email) location.replace('/');
      else setEmail(target);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return <main className="campus-login">
    <style>{`
      .campus-login{position:fixed;inset:0;overflow:auto;background:white;color:#153846;font:16px/1.5 system-ui,sans-serif;display:grid;grid-template-rows:auto 1fr;padding:clamp(16px,4vw,48px)}
      .campus-login nav{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
      .campus-login strong{font-size:21px;letter-spacing:-.8px}.campus-login strong span{color:#2265d5}
      .campus-login article{margin:auto;width:min(100%,396px);padding:36px 0 64px;overflow-wrap:anywhere}
      .campus-login img{display:block;width:100%;height:auto;border-radius:10px}
      .campus-login h1{font:normal clamp(26px,4vw,36px)/1.13 Georgia,serif;letter-spacing:-.04em;margin:26px 0 18px;color:#153846}
      .campus-login p{color:#47636e;margin:0 0 22px}.campus-login [role=alert]{color:#9a3024;margin:0}
      .campus-login article form{display:grid;gap:14px}.campus-login label{font-weight:600;font-size:14px}
      .campus-login input,.campus-login button{box-sizing:border-box;border:1px solid #c9d7dc;background:white;color:#153846;padding:10px 14px;border-radius:8px;min-height:44px;font:inherit}
      .campus-login input{margin-top:6px;width:100%;font-size:16px;font-weight:400}
      .campus-login button{cursor:pointer;font-size:14px;font-weight:600;white-space:normal;transition:background .2s,transform .2s}
      .campus-login button:hover{background:#eef5ff}.campus-login button:active{transform:translateY(1px)}
      .campus-login button.primary,.campus-login [aria-pressed=true]{background:#2265d5;border-color:transparent;color:white;font-size:16px;min-height:48px}
      .campus-login button.primary:hover{background:#194fae}.campus-login button:disabled{opacity:.7;cursor:wait}
      .campus-login :focus-visible{outline:3px solid #2265d5;outline-offset:3px}
      .campus-login dialog form{display:grid;gap:8px}
      @media(prefers-reduced-motion:no-preference){.campus-login [data-enter]{animation:campus-arrive .32s ease-out}@keyframes campus-arrive{from{opacity:0;transform:translateY(6px)}}}
    `}</style>
    <nav><strong>Campus<span>PDF</span></strong><ChangeLanguageButton /></nav>
    <article data-enter="">
      <img width="396" height="230" src={landscape} alt="" />
      <h1>{email ? check : title}</h1>
      {method === 'disabled' && <p role="status">{unavailable}</p>}
      {method === 'local' && <><p>{note}</p><form method="post" action="/api/login">
        <button className="primary" name="action" value="local">{start}</button>
      </form></>}
      {method === 'email' && <form method="post" action="/api/login" onSubmit={submit} aria-busy={pending}>
        {email ? <><p>{sent} <bdi>{email}</bdi></p><label>{code}<input required autoFocus name="token" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6,10}" /></label></>
          : <label>{address}<input required name="email" type="email" autoComplete="email" maxLength={254} /></label>}
        {failed && <p role="alert">{label('fail')}. {t.retry}.</p>}
        <button type="submit" className="primary" disabled={pending}>{pending ? label('processing') : email ? login : send}</button>
        {email && <button type="button" disabled={pending} onClick={() => { setEmail(''); setFailed(false); }}>{reset}</button>}
      </form>}
    </article>
  </main>;
}
