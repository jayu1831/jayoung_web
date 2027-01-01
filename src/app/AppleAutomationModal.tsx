import { useState } from 'react';

// 소개 화면. 예시 공고는 가상이며 가격·투찰가·마진·재고는 보여주지 않는다.
const STEPS = [
  {
    title: '애플 공고 판별',
    text: '수집한 입찰 공고 가운데 Mac·iPad 등 애플 제품을 구매하는 공고를 골라냅니다.',
    sample: ['공고명: ○○대학교 디자인학과 노트북 구매 (예시)', '판별 결과: 애플 제품 공고'],
  },
  {
    title: '규격서 분석',
    text: 'AI가 규격서에서 모델, 사양, 수량과 AppleCare+ 포함 여부를 읽습니다.',
    sample: ['MacBook Air 13형 / 메모리 16GB / 저장장치 512GB', '수량 2대 · AppleCare+ 미포함'],
  },
  {
    title: '재고·가격 확인',
    text: '규격에 맞는 구성을 공급처에서 찾아 재고와 가격을 확인합니다.',
    sample: ['규격 일치 구성 확인', '재고 확인 완료 (가격은 비공개)'],
  },
  {
    title: '투찰 초안 작성',
    text: '확인한 가격과 설정한 기준으로 투찰 금액과 견적 초안을 만듭니다.',
    sample: ['견적서·투찰 초안 생성', '투찰 대기열에 등록'],
  },
  {
    title: '사람 확인 후 투찰',
    text: '담당자가 규격과 금액을 확인한 뒤에 입찰사이트에 투찰합니다.',
    sample: ['담당자 확인', '자동 투찰 실행'],
  },
  {
    title: '낙찰 후 통합 관리',
    text: '낙찰된 건은 발주, 납품, 세금계산서, 입금 처리까지 한곳에서 관리합니다.',
    sample: ['발주 → 납품', '세금계산서 → 입금 확인'],
  },
];

export default function AppleAutomationModal({ onClose, onCalendar }: { onClose: () => void; onCalendar: () => void }) {
  const [step, setStep] = useState(0);
  const current = STEPS[step];

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-3xl p-4 sm:p-8 max-w-3xl w-full max-h-[90vh] overflow-y-auto border border-white/20">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">🍎 애플 입찰 자동화</h2>
          <button onClick={onClose} aria-label="닫기" className="text-white/60 hover:text-white text-3xl">
            ✕
          </button>
        </div>
        <p className="text-white/60 text-sm leading-relaxed mb-2">
          애플 제품에 특화된 맞춤형 입찰 자동화 시스템입니다. 애플 관련 입찰정보를 수집·분석해 낙찰 가능한 금액을
          선정하고 자동으로 입찰하며, 낙찰 후에는 발주와 납품, 세금계산서, 입금 처리까지 일괄 관리합니다.
        </p>
        <p className="text-white/40 text-xs mb-6">
          단계를 누르면 가상의 예시 공고가 어떻게 처리되는지 볼 수 있습니다.
        </p>

        <ol className="space-y-2 mb-6">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <button
                onClick={() => setStep(i)}
                aria-current={i === step ? 'step' : undefined}
                className={`w-full text-left px-4 py-3 rounded-lg border flex items-center gap-3 ${
                  i === step ? 'border-white bg-white/15 text-white' : 'border-white/10 text-white/70 hover:bg-white/10'
                }`}
              >
                <span className="w-7 h-7 shrink-0 rounded-full bg-blue-500/30 flex items-center justify-center text-sm">{i + 1}</span>
                <span className="font-semibold">{s.title}</span>
              </button>
              {i === step && (
                <div className="mt-2 ml-2 sm:ml-10 p-4 bg-white/5 rounded-lg text-sm">
                  <p className="text-white/80 mb-3">{current.text}</p>
                  <div className="text-orange-300 text-xs mb-1">예시 (가상)</div>
                  {current.sample.map((line) => (
                    <div key={line} className="text-white">{line}</div>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>

        <div className="flex flex-wrap justify-between gap-3">
          <button
            onClick={() => setStep((step + 1) % STEPS.length)}
            className="px-6 py-3 rounded-full bg-white text-slate-900 font-semibold"
          >
            {step === STEPS.length - 1 ? '처음부터' : '다음 단계'}
          </button>
          <button onClick={onCalendar} className="px-6 py-3 rounded-full border border-white/30 text-white hover:bg-white/10">
            📅 애플 공고 일정 보기
          </button>
        </div>
      </div>
    </div>
  );
}
