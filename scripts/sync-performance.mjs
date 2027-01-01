// CORE DB(읽기 전용) → src/data/performance.json(계약, 계약일 기준)
//                     src/data/invoices.json(실적, 세금계산서 작성일 기준)
// 실행: npm run sync:performance
// 공개 항목: 연월·프로젝트명·대표품명·발주처·계약금액. 담당자·실수요자는 읽지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { makerShares, byKeyword, splitAmount, OTHER } from './maker.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const coreDir = process.env.BID_CORE_DIR || path.resolve(root, '../BID/core');
const dbPath = process.env.BID_DB || 'C:/BID/shared.db';
const Database = createRequire(path.join(coreDir, 'package.json'))('better-sqlite3');

const readJson = (file, fallback) =>
  fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;

// { "계약ID": false }  → 숨김
// { "계약ID": { "title": "...", "product": "...", "org": "..." } } → 직접 고쳐서 공개
const overrides = readJson(path.join(root, 'src/data/performance.overrides.json'), {});

function cleanTitle(raw) {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\((당초|변경|재공고|재공고입찰|입찰|\d차견적|취합|분할 \d)\)/g, ' ')
    .replace(/^\s*(재공고입찰|\d-\d{8}-\d+)\s*/g, '')
    // 교수 이름은 **** 로 가린다. '신임교수정착'처럼 교수 뒤에 말이 이어지면 이름이 아니다.
    .replace(/(?<![가-힣*])[가-힣]{2,4}(?=\s?교수(님)?(?![가-힣]))/g, '****')
    // 가린 이름 앞뒤의 구분 기호는 공백으로 바꾼다.
    .replace(/_\s*(?=\*\*\*\*\s?교수)/g, ' ')
    .replace(/(\*\*\*\*\s?교수(님)?)\s*[_\/]/g, '$1 ')
    .replace(/\s*\((조달요구번호\s*)?[\d-]{8,}(,\s*[가-힣]{2,4})?\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// 발주처·거래처가 개인 이름(성+두 글자)이면 가린다.
const maskPerson = (org) =>
  /^[김이박최정강조윤장임한오서신권황안송류유전홍][가-힣]{2}$/.test(org) && !/[청원단소회대]$/.test(org) ? '****' : org;

// 화면에 보일 발주처 이름을 바꾼다. 계약과 실적에 함께 적용한다.
const ORG_NAMES = { '(주)이노가드': '이노가드(연세대학교산학협력단)' };
const displayOrg = (org) => ORG_NAMES[org] ?? maskPerson(org);

// 사람 이름이 남았을 수 있는 제목은 자동 공개하지 않는다.
const ITEM_WORDS = /\((노트북|모니터|컴퓨터|프린터|맥미니|아이맥|태블릿|재공고)\)/g;
const needsReview = (title, org) => {
  const rest = title.replace(ITEM_WORDS, '').replace(/\*\*\*\*\s?교수/g, '');
  return !title || !org ||
    /교수님|[가-힣]교수\/|교원|연구원\/|포닥|_|\/|\d{4}-\d{3,}|\([가-힣]{3}\)/.test(rest) ||
    /교수|자유로운영혼/.test(org);
};

const db = new Database(dbPath, { readonly: true, fileMustExist: true });
const rows = db.prepare(`
  SELECT id, notice_number, site, contract_date, notice_name, org_name,
         contract_amount, statement, itemization FROM contracts
   WHERE cancelled = 0 AND (contract_date <> '' OR coalesce(contract_amount, 0) = 0)
   ORDER BY contract_date DESC, id DESC
`).all();

// 낙찰 기준: 계약금액·계약일이 아직 없는 낙찰 건은 투찰금액(부가세 포함)과 투찰 마감일로 집계한다.
// CORE 에 계약금액·계약일을 입력하면 그 값이 우선한다.
const awardDrafts = ['estimate_drafts', 'bm_drafts'].map((table) =>
  db.prepare(`SELECT items FROM ${table} WHERE notice_number = ? ORDER BY id DESC LIMIT 1`));
const awardResult = db.prepare('SELECT bid_amount FROM bid_results WHERE notice_number = ?');
const deadlineOf = db.prepare('SELECT deadline FROM bidding_notices WHERE notice_number = ? LIMIT 1');
for (const row of rows) {
  if (row.contract_date) continue;
  let amount = awardResult.get(row.notice_number)?.bid_amount || 0;
  for (const query of awardDrafts) {
    if (amount) break;
    let list = [];
    try { list = JSON.parse(query.get(row.notice_number)?.items) || []; } catch { /* 작성 내역 없음 */ }
    amount = Math.round(list.reduce((sum, x) => sum + (Number(x.total) || (Number(x.price) || 0) * (Number(x.qty) || 1) * 1.1), 0));
  }
  const day = String(deadlineOf.get(row.notice_number)?.deadline || '').match(/20\d\d-\d\d-\d\d/g)?.at(-1);
  if (!amount || !day) continue;
  row.contract_amount = amount;
  row.contract_date = day;
}

// 대표품명: 금액이 가장 큰 품목 하나 + "외 N건".
// 거래명세서 → 내역서 → 견적 초안 → 매출 장부 순으로 품목이 있는 첫 자료를 쓴다.
const draftQueries = ['estimate_drafts', 'bm_drafts'].map((table) =>
  db.prepare(`SELECT items FROM ${table} WHERE notice_number = ? ORDER BY id DESC LIMIT 1`));
const ledgerQuery = db.prepare(
  "SELECT item FROM doc_ledger WHERE contract_id = ? AND kind = 'sales' AND item <> '' ORDER BY amount DESC LIMIT 1");

const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };
const toNumber = (value) => Number(String(value ?? '').replace(/[^\d.]/g, '')) || 0;
const lineAmount = (item) => toNumber(item.supply) || toNumber(item.unitPrice ?? item.price) * (toNumber(item.qty) || 1);

function mainItem(row) {
  const sources = [
    () => parse(row.statement)?.items,
    () => parse(row.itemization)?.items,
    ...draftQueries.map((query) => () => parse(query.get(row.notice_number)?.items)),
  ];
  for (const source of sources) {
    const list = source();
    if (!Array.isArray(list)) continue;
    const named = list
      .map((item) => ({ name: String(item.name || item.spec || item.model || '').replace(/\s+/g, ' ').trim(), amount: lineAmount(item) }))
      .filter((item) => item.name);
    if (named.length === 0) continue;
    const top = named.reduce((best, item) => (item.amount > best.amount ? item : best));
    return shorten(top.name) + (named.length > 1 ? ` 외 ${named.length - 1}건` : '');
  }
  return shorten(String(ledgerQuery.get(row.id)?.item || '').replace(/\s+/g, ' ').trim());
}

function shorten(name) {
  name = name.replace(/^(.{3,30}?) \1(?= )/, '$1').replace(/[\s,]+(?=$| 외 )/g, '');
  if (/교수|010-\d{3,4}/.test(name)) return '';
  return name.length > 60 ? name.slice(0, 60) + '…' : name;
}

const items = [];
const held = [];
const seen = new Map();
const groups = [];
const billedIds = new Set(db.prepare("SELECT DISTINCT contract_id FROM doc_ledger WHERE kind = 'sales' AND amount > 0").all()
  .map((row) => row.contract_id));

for (const row of rows) {
  if (!row.contract_date) continue;
  const override = overrides[row.id];
  if (override === false) continue;

  const title = override?.title ?? cleanTitle(row.notice_name || '');
  const org = override?.org ?? (row.org_name || '').replace('ETRI(견적요청)', '한국전자통신연구원').trim();
  if (!override && needsReview(title, org)) {
    held.push({ id: row.id, date: row.contract_date, title: row.notice_name, org: row.org_name });
    continue;
  }

  // 같은 계약이 (당초)/변경 두 줄로 들어온 경우를 합친다.
  const date = row.contract_date.slice(0, 7);
  const amount = row.contract_amount > 0 ? row.contract_amount : null;
  const key = [date, org, title, amount].join('|').replace(/\s/g, '');
  // 두 줄 모두 계산서가 있으면 별개의 분할 계약이다.
  const billed = billedIds.has(row.id);
  const same = seen.get(key);
  if (same && !(billed && same.billed)) {
    same.ids.push(row.id);
    same.billed ||= billed;
    continue;
  }
  const item = { date, title, product: override?.product ?? mainItem(row), org: displayOrg(org), amount, site: row.site || '' };
  // 면세 계산서로 끝난 계약 — 세금계산서 장부에 없으므로 수주잔액에서 뺀다.
  if (override?.settled) item.settled = true;
  const group = { item, ids: [row.id], billed };
  seen.set(key, group);
  groups.push(group);
  items.push(item);
}

// DB 경로가 틀리거나 비어 있을 때 기존 실적이 통째로 지워지지 않게 막는다.
if (items.length === 0) throw new Error('공개할 실적이 0건이라 저장하지 않습니다.');

// ── 실적: 매출 세금계산서 ──────────────────────────────
const contractById = db.prepare('SELECT id, notice_number, notice_name, org_name, statement, itemization FROM contracts WHERE id = ?');
const ledger = db.prepare(`
  SELECT id, contract_id, doc_date, amount, party, item FROM doc_ledger
   WHERE kind = 'sales' ORDER BY doc_date DESC, id DESC
`).all();

// 국세청 매출자료와 대조해 CORE 장부에 빠진 계산서(수정·면세)를 채운다.
// count 는 국세청의 같은 날짜·금액 건수이고, 장부에 이미 있는 만큼은 더하지 않는다.
for (const fix of readJson(path.join(root, 'src/data/invoice-fixes.json'), [])) {
  const have = ledger.filter((row) => row.doc_date === fix.date && row.amount === fix.amount).length;
  for (let i = have; i < fix.count; i++) {
    ledger.push({ contract_id: 0, doc_date: fix.date, amount: fix.amount, party: fix.party, item: '' });
  }
}
ledger.sort((a, b) => b.doc_date.localeCompare(a.doc_date));

// 같은 분기에 같은 거래처·계약·금액으로 취소(-)된 계산서는 원본과 함께 뺀다. 합계는 달라지지 않는다.
const quarterOf = (date) => date.slice(0, 4) + Math.ceil(Number(date.slice(5, 7)) / 3);
const sameParty = (a, b) => a.replace(/\s/g, '') === b.replace(/\s/g, '');
const cancelled = new Set();
for (const minus of ledger.filter((row) => row.amount < 0)) {
  const pair = ledger.find((row) => !cancelled.has(row) && row.amount === -minus.amount &&
    (!minus.contract_id || row.contract_id === minus.contract_id) && sameParty(row.party, minus.party) &&
    quarterOf(row.doc_date) === quarterOf(minus.doc_date));
  if (pair) cancelled.add(pair).add(minus);
}

// 제조사별 금액. 계약의 품목(거래명세서 → 내역서 → 견적 초안)을 우선하고, 없으면 품명·사업명으로 가린다.
// maker-overrides.json 은 거래명세서·견적서를 확인해 직접 지정한 값이다. { "계약ID": "제조사" | { "제조사": 금액비중 } }
const makerOverrides = readJson(path.join(root, 'src/data/maker-overrides.json'), {});
const fixedShares = (value) => {
  if (typeof value === 'string') return { [value]: 1 };
  const total = Object.values(value).reduce((sum, weight) => sum + weight, 0);
  return Object.fromEntries(Object.entries(value).map(([maker, weight]) => [maker, weight / total]));
};
const contractShares = (row, contract) => makerShares(
  contract ? [
    parse(contract.statement)?.items,
    parse(contract.itemization)?.items,
    ...draftQueries.map((query) => parse(query.get(contract.notice_number)?.items)),
  ] : [],
  [row.item, contract?.notice_name, contract && mainItem(contract)],
);
// 계산서가 여러 장으로 나뉜 계약은 계산서의 품명이 가장 정확하다('외 N건'은 여러 품목이라 제외).
const sharesOf = (row, contract) => {
  if (contract && makerOverrides[contract.id]) return fixedShares(makerOverrides[contract.id]);
  const shares = contractShares(row, contract);
  const own = !/외\s?\d/.test(row.item || '') && byKeyword(row.item);
  const split = contract && ledger.filter((other) => other.contract_id === contract.id && other.amount > 0).length > 1;
  return own && (split || shares[OTHER] > 0.5) ? { [own]: 1 } : shares;
};
// 장부에 빠져 보정한 (-)계산서는 같은 거래처·금액의 원본 제조사를 따른다.
const originalOf = (row) => ledger.find((other) => other !== row && other.contract_id &&
  Math.abs(other.amount) === Math.abs(row.amount) && sameParty(other.party, row.party));

const invoices = ledger.filter((row) => !cancelled.has(row)).map((row) => {
  const contract = row.contract_id ? contractById.get(row.contract_id) : undefined;
  const override = (contract && overrides[contract.id]) || undefined;
  const org = (override?.org || contract?.org_name || row.party).replace('ETRI(견적요청)', '한국전자통신연구원').trim();
  let title = override?.title ?? cleanTitle(contract?.notice_name || '');
  if (!override && needsReview(title, org)) title = '';
  const rawItem = String(row.item || '').replace(/\s+/g, ' ').trim();
  const product = /교수|010-\d{3,4}/.test(rawItem) ? '' : shorten(rawItem) || (contract ? mainItem(contract) : '');
  const source = !row.contract_id && originalOf(row);
  const shares = source ? sharesOf(source, contractById.get(source.contract_id)) : sharesOf(row, contract);
  return { date: row.doc_date.slice(0, 7), title: title || product || '납품', product, org: displayOrg(org), amount: row.amount, makers: splitAmount(row.amount, shares) };
});
// ── 계약 − 실적 = 수주잔액이 되도록, 계약으로 잡히지 않은 매출을 계약에 더한다 ──
const billedSum = new Map();
for (const row of ledger.filter((entry) => !cancelled.has(entry))) {
  billedSum.set(row.contract_id || 0, (billedSum.get(row.contract_id || 0) || 0) + row.amount);
}
const listed = new Set();
for (const { item, ids } of groups) {
  ids.forEach((id) => listed.add(id));
  // 계약금액보다 많이 발행한 계약(증액 등)은 발행액을 계약금액으로 본다.
  const total = ids.reduce((sum, id) => sum + (billedSum.get(id) || 0), 0);
  if (total > (item.amount || 0)) item.amount = total;
}
// 계약서 없이 발행한 계산서(온라인 주문 등)
ledger.filter((row) => !cancelled.has(row)).forEach((row, i) => {
  if (listed.has(row.contract_id)) return;
  const { date, title, product, org, amount } = invoices[i];
  items.push({ date, title, product, org, amount, site: 'online' });
});
// 세금계산서가 없는 온라인 매출과 면세 계산서(국세청 자료, 수동 갱신). 계약에만 더한다.
// 세금계산서로 이미 잡힌 카드 결제는 online-sales.json 에 넣지 않는다.
for (const sale of readJson(path.join(root, 'src/data/online-sales.json'), [])) {
  items.push({ date: sale.date, title: sale.title, product: '', org: '온라인·기타', amount: sale.amount, site: 'online', settled: true });
}
items.sort((a, b) => b.date.localeCompare(a.date));
db.close();
const unknown = invoices.reduce((sum, row) => sum + (row.makers[OTHER] || 0), 0);
if (invoices.length === 0) throw new Error('세금계산서가 0건이라 저장하지 않습니다.');

fs.writeFileSync(path.join(root, 'src/data/invoices.json'), JSON.stringify(invoices, null, 2) + '\n');
fs.writeFileSync(path.join(root, 'src/data/performance.json'), JSON.stringify(items, null, 2) + '\n');
// 보류 목록에는 원문 사업명이 있으므로 git 에 올리지 않는다.
fs.writeFileSync(path.join(root, 'performance.held.json'), JSON.stringify(held, null, 2) + '\n');
console.log(`세금계산서 ${invoices.length}건, 계약 ${items.length}건 / 보류 ${held.length}건 (performance.held.json) / 제조사 미분류 ${unknown.toLocaleString()}원`);
