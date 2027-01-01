// 품목·사업명으로 제조사를 가린다. 위에 있는 것이 먼저다.
const RULES = [
  ['조립PC', /조립\s*(pc|컴퓨터)|조립식|main\s?board|메인\s?보드/i],
  ['애플', /apple|애플|mac\s?(book|mini|studio|pro\b)|[맥멕]\s?(북|미니|스튜디오)|아이맥|imac|ipad|아이패드|iphone|아이폰|airpods|에어팟/i],
  ['DELL', /\bdell|델\s|alienware/i],
  ['레노버', /lenovo|레노[버바]|think(station|pad|centre)/i],
  ['HP', /\bhp(?![a-z])|hewlett/i],
  ['삼성', /samsung|삼성|갤럭시|galaxy/i],
  ['LG', /(?<![a-z])lg(?![a-z])|엘지|휘센|울트라기어|그램\s?(프로|\d{2})/i],
  ['ASUS', /asus|아수스|에이수스/i],
  ['MSI', /(?<![a-z])msi(?![a-z])/i],
  ['GIGABYTE', /gigabyte|기가바이트/i],
  ['에이서', /(?<![a-z])acer(?![a-z])|에이서/i],
  ['엔비디아', /nvidia|[엔앤][비디]{2}아|\bdgx|jetson|젯슨/i],
  ['마이크로소프트', /microsoft|마이크로소프트|surface|서피스/i],
  ['Bambu Lab', /bambu|뱀부/i],
  ['CREALITY', /creality|크리얼리티/i],
  ['시놀로지', /synology|시놀로지/i],
  ['캐논', /canon|캐논/i],
  ['엡손', /epson|엡손/i],
  ['브라더', /brother|브라더/i],
  ['교세라', /kyocera|교세라/i],
  ['소니', /(?<![a-z])sony|소니/i],
  ['Getac', /getac|게택/i],
];
const ALIAS = { 삼성전자: '삼성', LG전자: 'LG', 레노바: '레노버', 앤디비아: '엔비디아', Canon: '캐논', EPSON: '엡손', Synology: '시놀로지' };
export const OTHER = '기타·미분류';

export const byKeyword = (text) => RULES.find(([, re]) => re.test(text || ''))?.[0];

function lineMaker(item) {
  const named = ALIAS[item.mfr_name] ?? item.mfr_name;
  return byKeyword(`${item.name || ''} ${item.model || ''}`) ||
    (named && named !== '특정제조사없음' ? named : undefined) ||
    byKeyword(String(item.spec || '').slice(0, 120));
}

const toNumber = (value) => Number(String(value ?? '').replace(/[^\d.]/g, '')) || 0;
const lineAmount = (item) => toNumber(item.supply) || toNumber(item.unitPrice ?? item.price) * (toNumber(item.qty) || 1);

// 품목 목록(우선순위 순)과 보조 문구로 { 제조사: 비율 } 을 만든다.
export function makerShares(lists, texts) {
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    const lines = list.filter((item) => item.name || item.spec || item.model);
    if (lines.length === 0) continue;
    // 메인보드가 따로 잡힌 견적은 부품을 모아 조립한 PC다.
    if (lines.some((item) => RULES[0][1].test(`${item.name} ${item.spec}`))) return { 조립PC: 1 };
    const weights = lines.map(lineAmount);
    const total = weights.reduce((a, b) => a + b, 0);
    const shares = {};
    lines.forEach((item, i) => {
      const maker = lineMaker(item) ?? OTHER;
      shares[maker] = (shares[maker] || 0) + (total ? weights[i] / total : 1 / lines.length);
    });
    if (shares[OTHER] === undefined || shares[OTHER] < 0.999) return shares;
    break;
  }
  for (const text of texts) {
    const maker = byKeyword(text);
    if (maker) return { [maker]: 1 };
  }
  return { [OTHER]: 1 };
}

// 비율대로 금액을 나눈다. 반올림 차이는 가장 큰 몫에 더해 합계를 맞춘다.
export function splitAmount(amount, shares) {
  const parts = Object.entries(shares).sort((a, b) => b[1] - a[1]).map(([maker, share]) => [maker, Math.round(amount * share)]);
  parts[0][1] += amount - parts.reduce((sum, [, value]) => sum + value, 0);
  return Object.fromEntries(parts.filter(([, value]) => value !== 0));
}
