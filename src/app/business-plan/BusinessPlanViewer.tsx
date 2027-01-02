'use client';

import { FormEvent, useState } from 'react';

const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

// 내용은 암호문으로만 배포된다. 비밀번호로 브라우저에서 풀며, 비밀번호는 전송·저장하지 않는다.
async function decrypt(password: string) {
  const res = await fetch('/business-plan.enc.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('load');
  const { iterations, salt, iv, data } = await res.json();
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: bytes(salt), iterations, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['decrypt'],
  );
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(iv) }, key, bytes(data)));
}

export default function BusinessPlanViewer() {
  const [password, setPassword] = useState('');
  const [html, setHtml] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const open = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      setHtml(await decrypt(password.trim()));
      setPassword('');
    } catch (err) {
      setError((err as Error).message === 'load' ? '문서를 불러오지 못했습니다.' : '비밀번호가 맞지 않습니다.');
    } finally {
      setBusy(false);
    }
  };

  if (!html) {
    return (
      <main className="min-h-screen bg-slate-900 text-white flex items-center justify-center p-4">
        <form onSubmit={open} className="w-full max-w-sm space-y-4">
          <h1 className="text-2xl font-bold">사업계획서</h1>
          <p className="text-white/60 text-sm">열람 비밀번호를 입력하세요.</p>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="off"
            aria-label="열람 비밀번호"
            className="w-full rounded-lg bg-white/10 border border-white/20 px-4 py-3"
          />
          <button disabled={busy || !password} className="w-full rounded-lg bg-blue-600 px-4 py-3 font-bold disabled:opacity-50">
            {busy ? '확인 중…' : '열기'}
          </button>
          {error && <p role="alert" className="text-red-400 text-sm">{error}</p>}
          <a href="/" className="block text-center text-white/50 text-sm">홈페이지로 돌아가기</a>
        </form>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-white text-slate-900">
      <div className="max-w-5xl mx-auto px-4 py-8">
        <div className="flex justify-between items-center gap-4 mb-8">
          <h1 className="text-3xl font-bold">자유로운영혼 주식회사 사업계획서</h1>
          <button onClick={() => window.print()} className="print:hidden shrink-0 rounded-lg border border-slate-300 px-4 py-2">
            인쇄 · PDF 저장
          </button>
        </div>
        <article
          className="space-y-10 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:mb-3 [&_h2]:border-b-2 [&_h2]:border-slate-800 [&_h2]:pb-1 [&_table]:w-full [&_table]:border-collapse [&_table]:text-sm [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:p-2 [&_th]:text-left [&_td]:border [&_td]:border-slate-300 [&_td]:p-2 [&_table.num_td]:text-right [&_table.num_td]:tabular-nums [&_img]:w-full [&_p.unit]:text-sm [&_p.unit]:text-slate-500 [&_section]:break-inside-avoid"
          dangerouslySetInnerHTML={{ __html: html }}
        />
        <p className="text-slate-400 text-xs mt-10">대외비. 계획과 추정치는 상황에 따라 달라질 수 있습니다.</p>
      </div>
    </main>
  );
}
