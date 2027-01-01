import { useState } from 'react';
import notices from '../data/calendar.json';
import appleMonthly from '../data/apple-monthly.json';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const APPLE_MAX = Math.max(1, ...appleMonthly.map((m) => m.count));
const SITES = Array.from(new Set(notices.map((n) => n.site))).sort();
const pad = (n: number) => String(n).padStart(2, '0');
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export default function BidCalendarModal({ onClose }: { onClose: () => void }) {
  const today = keyOf(new Date());
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  const [site, setSite] = useState('전체');

  const [appleOnly, setAppleOnly] = useState(false);

  const list = notices.filter((n) => (site === '전체' || n.site === site) && (!appleOnly || 'apple' in n));
  const counts = new Map<string, number>();
  for (const n of list) counts.set(n.date, (counts.get(n.date) ?? 0) + 1);

  const [year, mon] = month.split('-').map(Number);
  const blanks = new Date(year, mon - 1, 1).getDay();
  const days = new Date(year, mon, 0).getDate();
  const first = notices[0].date.slice(0, 7);
  const last = notices[notices.length - 1].date.slice(0, 7);
  const move = (step: number) => {
    const next = keyOf(new Date(year, mon - 1 + step, 1)).slice(0, 7);
    setMonth(next);
    setSelected(next === today.slice(0, 7) ? today : `${next}-01`);
  };
  const dayList = list.filter((n) => n.date === selected);

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-3xl p-4 sm:p-8 max-w-5xl w-full max-h-[90vh] overflow-y-auto border border-white/20">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">📅 입찰 캘린더</h2>
          <button onClick={onClose} aria-label="닫기" className="text-white/60 hover:text-white text-3xl">
            ✕
          </button>
        </div>
        <p className="text-white/60 text-sm leading-relaxed mb-4">
          자유로운영혼 입찰시스템은 AI 에이전트를 활용해 여러 기관의 입찰사이트를 손쉽게 추가하고, 입찰업체가 참가할 수 있는
          공고를 수집합니다. 입찰서의 제품 규격서를 분석해 제조사와 모델을 선정하고, 온라인과 오프라인 가격 분석으로 경쟁력 있는
          금액을 제시해 자동으로 투찰합니다. 현재 운영 중인 이 시스템에서 입찰 캘린더 부분만 공개합니다.
        </p>

        <div className="flex flex-wrap gap-2 mb-4">
          {['전체', ...SITES].map((value) => (
            <button
              key={value}
              onClick={() => setSite(value)}
              className={`px-3 py-1 rounded-full border text-sm ${
                value === site ? 'bg-white text-slate-900 border-white' : 'text-white/70 border-white/20 hover:text-white'
              }`}
            >
              {value}
            </button>
          ))}
          <button
            onClick={() => setAppleOnly(!appleOnly)}
            aria-pressed={appleOnly}
            className={`px-3 py-1 rounded-full border text-sm ${
              appleOnly ? 'bg-orange-300 text-slate-900 border-orange-300' : 'text-orange-300 border-orange-300/40 hover:bg-white/10'
            }`}
          >
            🍎 애플만
          </button>
        </div>

        <div className="flex justify-center items-center gap-6 mb-3 text-white">
          <button onClick={() => move(-1)} disabled={month <= first} aria-label="이전 달" className="px-3 text-xl disabled:opacity-20">
            ◀
          </button>
          <span className="text-lg font-semibold">
            {year}년 {mon}월
          </span>
          <button onClick={() => move(1)} disabled={month >= last} aria-label="다음 달" className="px-3 text-xl disabled:opacity-20">
            ▶
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-xs sm:text-sm">
          {WEEK.map((w) => (
            <div key={w} className="text-white/50 py-1">
              {w}
            </div>
          ))}
          {Array.from({ length: blanks }, (_, i) => (
            <div key={`blank-${i}`} />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const key = `${month}-${pad(i + 1)}`;
            const count = counts.get(key) ?? 0;
            return (
              <button
                key={key}
                onClick={() => setSelected(key)}
                className={`h-14 rounded-lg border flex flex-col items-center justify-center ${
                  key === selected ? 'border-white bg-white/15' : 'border-white/10 hover:bg-white/10'
                } ${key < today ? 'opacity-50' : ''}`}
              >
                <span className={key === today ? 'font-bold text-orange-300' : 'text-white'}>{i + 1}</span>
                {count > 0 && <span className="text-blue-300 text-[11px]">{count}건</span>}
              </button>
            );
          })}
        </div>

        <h3 className="text-white font-semibold mt-6 mb-3">
          {Number(selected.slice(5, 7))}월 {Number(selected.slice(8))}일 마감 {dayList.length}건
        </h3>
        <div className="space-y-2">
          {dayList.map((n, i) => (
            <div key={`${selected}-${i}`} className="p-3 bg-white/5 rounded-lg flex gap-3 text-sm">
              <span className="text-orange-300 tabular-nums w-12 shrink-0">{n.time || '-'}</span>
              <span className="text-white flex-1 break-words">
                {'apple' in n && <span title="애플 제품 공고">🍎 </span>}
                {n.title}
              </span>
              <span className="text-white/50 shrink-0">{n.site}</span>
            </div>
          ))}
        </div>

        <h3 className="text-white font-semibold mt-8 mb-1">🍎 월별 애플 공고 건수</h3>
        <p className="text-white/50 text-xs mb-3">마감월 기준 · 수집을 시작한 달부터 · 이번 달은 누적 중</p>
        <div className="space-y-1">
          {appleMonthly.map((m) => (
            <div key={m.month} className="flex items-center gap-2 text-sm">
              <span className="w-16 shrink-0 text-white/60 tabular-nums">{m.month.replace('-', '.')}</span>
              <div className="flex-1">
                <div className="h-3 rounded-r bg-blue-400" style={{ width: `${(m.count / APPLE_MAX) * 100}%` }} />
              </div>
              <span className="w-12 shrink-0 text-right text-white tabular-nums">{m.count}건</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
