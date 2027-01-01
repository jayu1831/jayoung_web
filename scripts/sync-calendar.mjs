// CORE DB(읽기 전용) → src/data/calendar.json (홈페이지 입찰 캘린더)
// 월별 애플 공고 건수는 src/data/apple-monthly.json 에 쓴다.
// 공개 항목은 공고명·마감일시·사이트·애플 여부뿐이다. 참가 여부·금액·담당자·공고번호는 읽지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const coreDir = process.env.BID_CORE_DIR || path.resolve(root, '../BID/core');
const Database = createRequire(path.join(coreDir, 'package.json'))('better-sqlite3');
const db = new Database(process.env.BID_DB || 'C:/BID/shared.db', { readonly: true, fileMustExist: true });

const SITES = {
  ebiz4u: '이비즈포유', g2b: '나라장터', etri: 'ETRI(견적)', etri_bid: 'ETRI(입찰공고)', 'korea-university': '고려대학교',
  koreauniversity: '고려대학교', sookmyung: '숙명여대', hanyang: '한양대학교(견적)', hanyang_bid: '한양대학교(입찰공고)', starbill: '스타빌',
};

// CORE 자동 수집과 같은 포함·제외 키워드
const keywords = db.prepare('SELECT keyword, mode FROM notice_filter_keywords WHERE enabled = 1').all();
const words = (mode) => keywords.filter((k) => k.mode === mode).map((k) => k.keyword.toLowerCase());
const include = words('include');
const exclude = words('exclude');
// 짧은 영문 키워드(pc, hp …)는 다른 단어 속에서는 걸리지 않게 한다.
const has = (text, word) => /^[a-z]{2,4}$/.test(word)
  ? new RegExp(`(?<![a-z])${word}(?![a-z])`).test(text) : text.includes(word);

// 구분 기호 사이에 홀로 있는 세 글자 이름. 같은 모양의 품목 낱말은 남긴다.
const NAME = '(?!노트북|모니터|태블릿|컴퓨터|구매용|연구용|서버용|신입생|전산실|장비용|유지비)[김이박최정강조윤장임한오서신권황안송류전홍허곽나남심문양배백유고노하주구민진지차채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용][가-힣]{2}';

const maskTitle = (raw) => String(raw)
  .replace(/\s+/g, ' ')
  .replace(/<[^>]*>|\[[^\]]*\]/g, ' ')
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+|01\d-?\d{3,4}-?\d{4}/g, ' ')
  .replace(/(?<![가-힣*])[가-힣]{2,4}(?=\s?(교수|교원|박사|연구원님|선생)(님)?)/g, '****')
  .replace(/\((?!재|긴|당|변|수|단|총|일)[김이박최정강조윤장임한오서신권황안송류전홍][가-힣]{2}\)/g, '')
  // '…_이름_품목', '…_이름', '이름/품목', '(…번호,이름)', '(이름)_' 형식
  .replace(new RegExp(`(?<=_)${NAME}(?=_|$)`, 'g'), '****')
  .replace(new RegExp(`^\\s*${NAME}(?=/)`), '****')
  .replace(new RegExp(`(?<=\\d{6},\\s?)${NAME}(?=\\))`, 'g'), '****')
  .replace(new RegExp(`\\(${NAME}\\)(?=_)`, 'g'), '(****)')
  // '(번호 이름)', '(비목 이름)', '(…/이름)', '이름_…', '이름(이름)교수' 형식
  .replace(new RegExp(`(?<=\\([^()]*(?:\\d{4}-\\d{3,}|간접비|후속) ?[ /]?)${NAME}(?=\\))`, 'g'), '****')
  .replace(new RegExp(`^\\s*${NAME}(?=_)`), '****')
  .replace(new RegExp(`${NAME}\\(${NAME}\\)(?= ?(교수|박사))`, 'g'), '****')
  // 괄호 이름을 지운 뒤 '이름 교수' 가 새로 생기는 경우
  .replace(/(?<![가-힣*])[가-힣]{2,4}(?= ?(교수|박사))/g, '****')
  .replace(/(?<=책임자\s?[:：]\s?)[가-힣]{2,4}/g, '****')
  // '기관/학과/이름/과제번호/품목' 형식의 이름
  .replace(/(?<=\/)\s*[가-힣]{2,4}\s*(?=\/\s*[A-Z]\d{6,})/g, '****')
  .replace(/\s+/g, ' ')
  .trim();

const day = (offset) => new Date(Date.now() + offset * 86400000).toLocaleString('sv-SE').slice(0, 10);
const from = day(-31);
const to = day(120);

const seen = new Set();
const numbers = new Set();
const items = [];
const appleByMonth = new Map(); // 'YYYY-MM' → 공고번호 Set
const countApple = (date, number) => {
  const month = date.slice(0, 7);
  if (month > day(0).slice(0, 7)) return;
  if (!appleByMonth.has(month)) appleByMonth.set(month, new Set());
  appleByMonth.get(month).add(number);
};
for (const row of db.prepare('SELECT notice_number, notice_name, deadline, site, is_apple FROM bidding_notices').iterate()) {
  // 'YYYY-MM-DD HH:mm~YYYY-MM-DD HH:mm' 은 끝 시각이 마감이다.
  const end = [...String(row.deadline || '').matchAll(/(\d{4}-\d{2}-\d{2})(?:\s+(\d{2}:\d{2}))?/g)].at(-1);
  if (!end || !SITES[row.site]) continue;
  if (row.is_apple) countApple(end[1], row.notice_number);
  if (end[1] < from || end[1] > to) continue;
  // '프로그램'이 LG '그램' 키워드에 걸리지 않게 뺀다.
  const text = String(row.notice_name || '').toLowerCase().replace(/프로그램/g, ' ');
  // ETRI 입찰공고는 용역·연구과제까지 모두 보여준다.
  if (!row.is_apple && row.site !== 'etri_bid' && (!include.some((w) => has(text, w)) || exclude.some((w) => has(text, w)))) continue;
  const item = { date: end[1], time: end[2] || '', title: maskTitle(row.notice_name), site: SITES[row.site] };
  const key = `${item.date}|${item.title}|${item.site}`;
  if (row.is_apple) item.apple = true;
  if (!item.title || seen.has(key)) continue;
  seen.add(key);
  numbers.add(row.notice_number);
  items.push(item);
}
db.close();

// 나라장터(입찰공고)는 애플 판별값이 없어 공고명으로 가린다.
const APPLE_NAME = /애플|맥북|아이맥|맥\s?미니|맥\s?스튜디오|아이패드|macbook|imac|ipad|mac\s?(mini|studio|pro)(?![a-z])/i;

// 나라장터(입찰공고): CORE 캘린더처럼 G2B_NARA 의 서류검증 통과분을 가져온다. 키워드는 다시 거르지 않는다.
const nara = new Database(process.env.G2B_NARA_DB || path.resolve(coreDir, '../G2B_NARA/bidding.db'),
  { readonly: true, fileMustExist: true });
const naraRows = nara.prepare(`
  SELECT n.notice_number, n.notice_name, COALESCE(NULLIF(n.bid_close, ''), NULLIF(n.open_date, '')) AS deadline
    FROM notices n JOIN candidates c ON c.notice_id = n.id
   WHERE n.site_key = 'g2b-bid' AND COALESCE(n.hidden, 0) = 0
     AND c.doc_match_status IN ('eligible', 'partial', 'review')
     AND (n.status IS NULL OR n.status NOT LIKE '%취소%')
   ORDER BY CAST(COALESCE(n.notice_ord, '0') AS INTEGER) DESC
`).all();
for (const row of naraRows) {
  const end = String(row.deadline || '').match(/(\d{4}-\d{2}-\d{2})(?:\s+(\d{2}:\d{2}))?/);
  if (numbers.has(row.notice_number)) continue;
  numbers.add(row.notice_number); // 최신 차수만 남긴다.
  if (!end) continue;
  const apple = APPLE_NAME.test(row.notice_name || '');
  if (apple) countApple(end[1], row.notice_number);
  if (end[1] < from || end[1] > to) continue;
  const title = maskTitle(row.notice_name);
  if (title) items.push({ date: end[1], time: end[2] || '', title, site: '나라장터(입찰공고)', ...(apple && { apple }) });
}
nara.close();
if (items.length === 0) throw new Error('공개할 공고가 0건이라 저장하지 않습니다.');
items.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
fs.writeFileSync(path.join(root, 'src/data/calendar.json'), JSON.stringify(items, null, 1) + '\n');
const monthly = [...appleByMonth].sort(([a], [b]) => a.localeCompare(b)).map(([month, set]) => ({ month, count: set.size }));
fs.writeFileSync(path.join(root, 'src/data/apple-monthly.json'), JSON.stringify(monthly, null, 1) + '\n');
console.log(`입찰 공고 ${items.length}건 (${from} ~ ${to}), 애플 ${items.filter((i) => i.apple).length}건`);
