// 실적 목록(performance.json)에서 바로 집계한다. 목록이 갱신되면 총괄표와 그래프도 함께 바뀐다.
import items from '../data/performance.json';

type Total = { count: number; amount: number };

const won = (value: number) => `${Math.round(value).toLocaleString('ko-KR')}원`;
const eok = (value: number) => (value / 1e8).toFixed(1);

const add = (map: Map<string, Total>, key: string, amount: number | null) => {
  const total = map.get(key) ?? { count: 0, amount: 0 };
  map.set(key, { count: total.count + 1, amount: total.amount + (amount ?? 0) });
};

const byYear = new Map<string, Total>();
const byQuarter = new Map<string, Total>();
const byClient = new Map<string, Map<string, Total>>();

for (const item of items) {
  const year = item.date.slice(0, 4);
  add(byYear, year, item.amount);
  add(byQuarter, `${year}-${Math.ceil(Number(item.date.slice(5, 7)) / 3)}`, item.amount);
  if (!byClient.has(year)) byClient.set(year, new Map());
  // 대학과 산학협력단은 한 곳으로 센다.
  add(byClient.get(year)!, item.org.replace(/\s*산학협력단/, ''), item.amount);
}

const years = Array.from(byYear.keys()).sort();
const sum = years.reduce(
  (total, year) => ({
    count: total.count + byYear.get(year)!.count,
    amount: total.amount + byYear.get(year)!.amount,
  }),
  { count: 0, amount: 0 },
);

function Columns({ title, data }: { title: string; data: { label: string; value: number; text: string }[] }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
      <h3 className="text-white font-semibold mb-4">{title}</h3>
      <div className="flex items-end gap-1 sm:gap-2">
        {data.map((d) => (
          <div key={d.label} className="flex-1 min-w-0 text-center" title={`${d.label} ${d.text}`}>
            <div className="flex flex-col justify-end items-center h-44 border-b border-white/20">
              <span className="text-[10px] sm:text-sm text-white mb-1">{d.text}</span>
              <div
                className="w-full max-w-[56px] rounded-t bg-[#3987e5]"
                style={{ height: `${(d.value / max) * 80}%` }}
              />
            </div>
            <div className="text-[10px] sm:text-xs text-white/60 mt-2">{d.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function PerformanceSummary() {
  const quarters = years.flatMap((year) =>
    [1, 2, 3, 4]
      .filter((quarter) => byQuarter.has(`${year}-${quarter}`))
      .map((quarter) => {
        const value = byQuarter.get(`${year}-${quarter}`)!.amount;
        return { label: `${year.slice(2)}.${quarter}Q`, value, text: eok(value) };
      }),
  );

  return (
    <div className="space-y-6">
      <div className="overflow-x-auto">
        <table className="w-full text-sm tabular-nums whitespace-nowrap">
          <thead>
            <tr className="text-white/60 border-b border-white/20">
              <th className="py-2 pr-3 text-left font-normal">연도</th>
              <th className="py-2 px-3 text-right font-normal">건수</th>
              <th className="py-2 px-3 text-right font-normal">계약금액</th>
              <th className="hidden sm:table-cell py-2 pl-3 text-right font-normal">건당 평균</th>
            </tr>
          </thead>
          <tbody>
            {[...years.map((year) => ({ name: `${year}년`, ...byYear.get(year)! })), { name: '합계', ...sum }].map(
              (row) => (
                <tr key={row.name} className="text-white border-b border-white/10 last:font-bold">
                  <td className="py-2 pr-3">{row.name}</td>
                  <td className="py-2 px-3 text-right">{row.count}</td>
                  <td className="py-2 px-3 text-right">{won(row.amount)}</td>
                  <td className="hidden sm:table-cell py-2 pl-3 text-right">{won(row.amount / row.count)}</td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Columns
          title="연도별 계약금액 (억원)"
          data={years.map((y) => ({ label: `${y}년`, value: byYear.get(y)!.amount, text: eok(byYear.get(y)!.amount) }))}
        />
        <Columns
          title="연도별 계약 건수 (건)"
          data={years.map((y) => ({ label: `${y}년`, value: byYear.get(y)!.count, text: String(byYear.get(y)!.count) }))}
        />
      </div>

      <Columns title="분기별 계약금액 (억원)" data={quarters} />

      <div>
        <h3 className="text-white font-semibold mb-3">발주처 상위 5곳 (억원)</h3>
        <div className="grid md:grid-cols-3 gap-4">
          {years.map((year) => {
            const top = Array.from(byClient.get(year)!)
              .sort((a, b) => b[1].amount - a[1].amount)
              .slice(0, 5);
            const max = top[0]?.[1].amount || 1;
            return (
              <div key={year} className="p-4 rounded-2xl bg-white/5 border border-white/10">
                <h4 className="text-white/80 mb-3">{year}년</h4>
                {top.map(([name, total]) => (
                  <div key={name} className="mb-3">
                    <div className="flex justify-between gap-2 text-xs text-white/80">
                      <span>{name}</span>
                      <span>{eok(total.amount)}</span>
                    </div>
                    <div
                      className="h-2 mt-1 rounded-r bg-[#3987e5]"
                      style={{ width: `${(total.amount / max) * 100}%` }}
                    />
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
