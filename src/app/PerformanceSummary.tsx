// 계약(계약일 기준)과 실적(세금계산서 작성일 기준)을 나란히 집계한다.
// 목록 데이터에서 바로 계산하므로 목록이 갱신되면 총괄표와 그래프도 함께 바뀐다.
import contracts from '../data/performance.json';
import invoices from '../data/invoices.json';

type Item = { date: string; org: string; amount: number | null };
type Total = { count: number; amount: number };
type Bar = { label: string; values: number[]; texts: string[] };

const SERIES = [
  { name: '계약', color: '#3987e5' },
  { name: '실적', color: '#d95926' },
];

const won = (value: number) => `${Math.round(value).toLocaleString('ko-KR')}원`;
const eok = (value: number) => (value / 1e8).toFixed(1);
const quarterKey = (date: string) => `${date.slice(0, 4)}-${Math.ceil(Number(date.slice(5, 7)) / 3)}`;

function group(items: Item[], key: (item: Item) => string) {
  const map = new Map<string, Total>();
  for (const item of items) {
    const total = map.get(key(item)) ?? { count: 0, amount: 0 };
    map.set(key(item), { count: total.count + 1, amount: total.amount + (item.amount ?? 0) });
  }
  return map;
}

const sources: Item[][] = [contracts, invoices];
const byYear = sources.map((items) => group(items, (item) => item.date.slice(0, 4)));
const byQuarter = sources.map((items) => group(items, (item) => quarterKey(item.date)));

const years = Array.from(new Set(byYear.flatMap((map) => Array.from(map.keys())))).sort();
const quarters = Array.from(new Set(byQuarter.flatMap((map) => Array.from(map.keys())))).sort();

const total = (map: Map<string, Total>, key: string) => map.get(key) ?? { count: 0, amount: 0 };
const sums = byYear.map((map) =>
  years.reduce(
    (sum, year) => ({ count: sum.count + total(map, year).count, amount: sum.amount + total(map, year).amount }),
    { count: 0, amount: 0 },
  ),
);

const bars = (keys: string[], maps: Map<string, Total>[], label: (key: string) => string, field: keyof Total): Bar[] =>
  keys.map((key) => {
    const values = maps.map((map) => total(map, key)[field]);
    return { label: label(key), values, texts: values.map((v) => (field === 'amount' ? eok(v) : String(v))) };
  });

// 대학과 산학협력단은 한 곳으로 센다.
const topClients = (items: Item[], year: string) =>
  Array.from(
    group(
      items.filter((item) => item.date.startsWith(year)),
      (item) => item.org.replace(/\s*산학협력단/, ''),
    ),
  )
    .sort((a, b) => b[1].amount - a[1].amount)
    .slice(0, 5);

// 좁은 화면에서는 억원 단위로 줄여 표가 잘리지 않게 한다.
function Money({ value }: { value: number }) {
  return (
    <>
      <span className="sm:hidden">{eok(value)}억</span>
      <span className="hidden sm:inline">{won(value)}</span>
    </>
  );
}

function Columns({ title, data }: { title: string; data: Bar[] }) {
  const max = Math.max(...data.flatMap((d) => d.values), 1);
  return (
    <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
      <div className="flex flex-wrap justify-between gap-2 mb-4">
        <h3 className="text-white font-semibold">{title}</h3>
        <div className="flex gap-4 text-xs text-white/70">
          {SERIES.map((s) => (
            <span key={s.name} className="flex items-center gap-1">
              <i className="inline-block w-3 h-3 rounded-sm" style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto">
        <div className="flex gap-2 min-w-max sm:min-w-0">
          {data.map((d) => (
            <div key={d.label} className="flex-1 min-w-[56px] text-center">
              <div className="flex justify-center items-end gap-[2px] h-44 border-b border-white/20">
                {d.values.map((value, i) => (
                  <div
                    key={SERIES[i].name}
                    title={`${d.label} ${SERIES[i].name} ${d.texts[i]}`}
                    className="flex flex-col justify-end items-center h-full w-full max-w-[44px]"
                  >
                    <span className="text-[10px] sm:text-xs text-white mb-1">{d.texts[i]}</span>
                    <div
                      className="w-full rounded-t"
                      style={{ height: `${(value / max) * 80}%`, background: SERIES[i].color }}
                    />
                  </div>
                ))}
              </div>
              <div className="text-[10px] sm:text-xs text-white/60 mt-2">{d.label}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Clients({ title, items, color }: { title: string; items: Item[]; color: string }) {
  return (
    <div>
      <h3 className="text-white font-semibold mb-3">{title} (억원)</h3>
      <div className="grid md:grid-cols-3 gap-4">
        {years.map((year) => {
          const top = topClients(items, year);
          const max = top[0]?.[1].amount || 1;
          return (
            <div key={year} className="p-4 rounded-2xl bg-white/5 border border-white/10">
              <h4 className="text-white/80 mb-3">{year}년</h4>
              {top.map(([name, value]) => (
                <div key={name} className="mb-3">
                  <div className="flex justify-between gap-2 text-xs text-white/80">
                    <span>{name}</span>
                    <span>{eok(value.amount)}</span>
                  </div>
                  <div
                    className="h-2 mt-1 rounded-r"
                    style={{ width: `${(value.amount / max) * 100}%`, background: color }}
                  />
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function PerformanceSummary() {
  const rows = [
    ...years.map((year) => ({ name: `${year}년`, totals: byYear.map((map) => total(map, year)) })),
    { name: '합계', totals: sums },
  ];

  return (
    <div className="space-y-6">
      <div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums whitespace-nowrap">
            <thead className="text-white/60">
              <tr>
                <th rowSpan={2} className="py-2 pr-3 text-left font-normal border-b border-white/20">
                  연도
                </th>
                <th colSpan={2} className="py-1 px-1 sm:px-3 text-center font-semibold text-white">
                  계약
                </th>
                <th colSpan={2} className="py-1 px-1 sm:px-3 text-center font-semibold text-white border-l border-white/20">
                  실적
                </th>
              </tr>
              <tr className="border-b border-white/20">
                <th className="py-2 px-1 sm:px-3 text-right font-normal">건수</th>
                <th className="py-2 px-1 sm:px-3 text-right font-normal">계약금액</th>
                <th className="py-2 px-1 sm:px-3 text-right font-normal border-l border-white/20">건수</th>
                <th className="py-2 px-1 sm:px-3 text-right font-normal">발행금액</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.name} className="text-white border-b border-white/10 last:font-bold">
                  <td className="py-2 pr-3">{row.name}</td>
                  <td className="py-2 px-1 sm:px-3 text-right">{row.totals[0].count}</td>
                  <td className="py-2 px-1 sm:px-3 text-right"><Money value={row.totals[0].amount} /></td>
                  <td className="py-2 px-1 sm:px-3 text-right border-l border-white/20">{row.totals[1].count}</td>
                  <td className="py-2 px-1 sm:px-3 text-right"><Money value={row.totals[1].amount} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-white/50 text-xs mt-2">
          계약은 계약일자 기준, 실적은 매출 세금계산서 작성일 기준(부가세 포함)입니다.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Columns title="연도별 금액 (억원)" data={bars(years, byYear, (y) => `${y}년`, 'amount')} />
        <Columns title="연도별 건수 (건)" data={bars(years, byYear, (y) => `${y}년`, 'count')} />
      </div>

      <Columns
        title="분기별 금액 (억원)"
        data={bars(quarters, byQuarter, (q) => `${q.slice(2, 4)}.${q.slice(5)}Q`, 'amount')}
      />

      <Clients title="계약 발주처 상위 5곳" items={contracts} color={SERIES[0].color} />
      <Clients title="실적 거래처 상위 5곳" items={invoices} color={SERIES[1].color} />
    </div>
  );
}
