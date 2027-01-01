import { useState } from 'react';
import contracts from '../data/performance.json';
import PerformanceSummary from './PerformanceSummary';

const years = Array.from(new Set(contracts.map((item) => item.date.slice(0, 4))));

export default function PerformanceModal({ onClose }: { onClose: () => void }) {
  const [year, setYear] = useState('총괄');
  const list = contracts.filter((item) => item.date.startsWith(year));

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-3xl p-8 max-w-6xl w-full max-h-[90vh] overflow-y-auto border border-white/20">
        <div className="flex justify-between items-center mb-8">
          <h2 className="text-2xl sm:text-4xl font-bold bg-gradient-to-r from-pink-400 to-orange-400 bg-clip-text text-transparent">
            📊 회사 실적 현황
          </h2>
          <button
            onClick={onClose}
            aria-label="닫기"
            className="text-white/60 hover:text-white text-3xl transition-colors duration-300"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-wrap gap-3 mb-6">
          {['총괄', ...years].map((value) => (
            <button
              key={value}
              onClick={() => setYear(value)}
              className={`px-5 py-2 rounded-full border transition-colors duration-300 ${
                value === year
                  ? 'bg-white text-slate-900 border-white'
                  : 'text-white/70 border-white/20 hover:text-white'
              }`}
            >
              {value === '총괄' ? value : `${value}년(계약)`}
            </button>
          ))}
        </div>
        {year === '총괄' ? (
          <PerformanceSummary />
        ) : (
          <>
            <p className="text-white/60 mb-4">{year}년 계약 {list.length}건 · 계약일자 기준</p>

            <div className="grid lg:grid-cols-2 gap-4">
              {list.map((item, index) => (
                <div key={`${year}-${index}`} className="p-4 bg-white/5 rounded-lg border-l-4 border-blue-400">
                  <div className="text-sm text-blue-400 font-semibold">{item.date.replace('-', '. ')}</div>
                  <div className="text-white font-medium">{item.title}</div>
                  {item.product && <div className="text-white/70 text-sm mt-1">대표품명: {item.product}</div>}
                  <div className="flex justify-between gap-4 mt-2 text-sm">
                    <span className="text-white/60">{item.org}</span>
                    {!!item.amount && (
                      <span className="text-orange-300 font-semibold whitespace-nowrap">
                        {item.amount.toLocaleString('ko-KR')}원
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
