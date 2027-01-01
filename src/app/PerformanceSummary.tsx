// 계약(계약일 기준)과 실적(세금계산서 작성일 기준 + 기타 매출)을 나란히 집계한다.
// 목록 데이터에서 바로 계산하므로 목록이 갱신되면 총괄표와 그래프도 함께 바뀐다.
import contracts from '../data/performance.json';
import invoices from '../data/invoices.json';
import otherSales from '../data/other-sales.json';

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

// 기타: 면세 계산서, 온라인 매출(신용카드·판매대행). 국세청 자료를 옮긴 값이라 자동 갱신되지 않는다.
const others: Item[] = otherSales.map((item) => ({ ...item, org: '' }));

function groupOthers(key: (date: string) => string) {
  const map = new Map<string, Total>();
  for (const item of otherSales) {
    const total = map.get(key(item.date)) ?? { count: 0, amount: 0 };
    map.set(key(item.date), { count: total.count + item.count, amount: total.amount + item.amount });
  }
  return map;
}

const yearOf = (date: string) => date.slice(0, 4);
const taxByYear = group(invoices, (item) => yearOf(item.date));
const otherByYear = groupOthers(yearOf);

// 그래프의 실적은 세금계산서와 기타를 합한 값이다.
const sales: Item[] = [...invoices, ...others];
const byYear = [group(contracts, (item) => yearOf(item.date)), group(sales, (item) => yearOf(item.date))];
const byQuarter = [contracts, sales].map((items) => group(items, (item) => quarterKey(item.date)));
// 온라인 매출은 한 줄에 여러 건이 묶여 있어 건수를 따로 더한다.
for (const [maps, key] of [[byYear, yearOf], [byQuarter, quarterKey]] as const) {
  for (const item of otherSales) maps[1].get(key(item.date))!.count += item.count - 1;
}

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
      <span className="sm:hidden">{(value / 1e8).toFixed(2)}억</span>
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
  const add = (list: Total[]) =>
    list.reduce((sum, t) => ({ count: sum.count + t.count, amount: sum.amount + t.amount }), { count: 0, amount: 0 });
  const rows = [
    ...years.map((year) => ({
      name: `${year}년`,
      contract: total(byYear[0], year),
      tax: total(taxByYear, year),
      other: total(otherByYear, year),
    })),
    {
      name: '합계',
      contract: sums[0],
      tax: add(Array.from(taxByYear.values())),
      other: add(Array.from(otherByYear.values())),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm tabular-nums whitespace-nowrap">
            <thead className="text-white/60">
              <tr className="hidden sm:table-row">
                <th rowSpan={2} className="py-2 pr-2 text-left font-normal border-b border-white/20">
                  연도
                </th>
                <th colSpan={2} className="py-1 px-1 sm:px-3 text-center font-semibold text-white">
                  계약
                </th>
                <th colSpan={4} className="py-1 px-1 sm:px-3 text-center font-semibold text-white border-l border-white/20">
                  실적
                </th>
              </tr>
              <tr className="border-b border-white/20">
                <th className="sm:hidden py-2 pr-2 text-left font-normal">연도</th>
                <th className="hidden sm:table-cell py-2 px-3 text-right font-normal">건수</th>
                <th className="py-2 px-1 sm:px-3 text-right font-normal">
                  <span className="sm:hidden">계약</span>
                  <span className="hidden sm:inline">계약금액</span>
                </th>
                <th className="hidden sm:table-cell py-2 px-3 text-right font-normal border-l border-white/20">건수</th>
                <th className="py-2 px-1 sm:px-3 text-right font-normal">세금계산서</th>
                <th className="py-2 px-1 sm:px-3 text-right font-normal">기타</th>
                <th className="py-2 px-1 sm:px-3 text-right font-normal">합계</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.name} className="text-white border-b border-white/10 last:font-bold">
                  <td className="py-2 pr-2">{row.name}</td>
                  <td className="hidden sm:table-cell py-2 px-3 text-right">{row.contract.count}</td>
                  <td className="py-2 px-1 sm:px-3 text-right">
                    <Money value={row.contract.amount} />
                  </td>
                  <td className="hidden sm:table-cell py-2 px-3 text-right border-l border-white/20">
                    {row.tax.count + row.other.count}
                  </td>
                  <td className="py-2 px-1 sm:px-3 text-right">
                    <Money value={row.tax.amount} />
                  </td>
                  <td className="py-2 px-1 sm:px-3 text-right">
                    <Money value={row.other.amount} />
                  </td>
                  <td className="py-2 px-1 sm:px-3 text-right font-semibold">
                    <Money value={row.tax.amount + row.other.amount} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-white/50 text-xs mt-2">
          계약은 계약일자 기준, 실적은 국세청 매출자료 기준(부가세 포함)입니다. 기타는 면세 계산서와 온라인 매출(신용카드·판매대행, 현금영수증 제외)입니다.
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
      <Clients title="세금계산서 거래처 상위 5곳" items={invoices} color={SERIES[1].color} />
    </div>
  );
}
