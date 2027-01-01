// 매일 실행: 실적을 다시 만들고, 바뀌었을 때만 실적 데이터 파일만 커밋·push 한다.
// 기록: logs/auto-sync.log
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = ['src/data/performance.json', 'src/data/invoices.json'];
const CALENDAR = ['src/data/calendar.json', 'src/data/apple-monthly.json'];
const MESSAGE = 'chore: 실적 자동 갱신';

const run = (cmd, args) =>
  execFileSync(cmd, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 180_000 }).trim();
const git = (...args) => run('git', args);

function log(text) {
  // 원격 주소에 토큰이 들어 있어도 기록에 남지 않게 가린다.
  const line = `${new Date().toLocaleString('sv-SE')} ${text.replace(/\/\/[^/@\s]+@/g, '//***@')}\n`;
  fs.mkdirSync(path.join(root, 'logs'), { recursive: true });
  fs.appendFileSync(path.join(root, 'logs/auto-sync.log'), line);
  process.stdout.write(line);
}

try {
  if (git('branch', '--show-current') !== 'main') throw new Error('main 브랜치가 아니라서 중단');

  git('fetch', 'origin', 'main');
  // 사람이 만든 미push 커밋은 대신 올리지 않는다. (지난번에 push만 실패한 자동 커밋은 다시 올린다)
  const pending = git('log', '--format=%s', 'origin/main..HEAD').split('\n').filter(Boolean);
  if (pending.some((subject) => subject !== MESSAGE)) throw new Error('push 안 된 커밋이 있어서 중단');
  if (git('rev-list', '--count', 'HEAD..origin/main') !== '0') git('pull', '--rebase', '--autostash', 'origin', 'main');

  const before = DATA.map((file) => JSON.parse(git('show', `HEAD:${file}`)).length);
  log(run(process.execPath, ['scripts/sync-performance.mjs']));
  const after = DATA.map((file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')).length);
  // DB 이상으로 실적이 크게 줄면 공개하지 않는다.
  if (after.some((count, i) => count < before[i] * 0.9)) {
    git('checkout', '--', ...DATA);
    throw new Error(`건수가 ${before} → ${after} 로 줄어서 중단`);
  }

  // 캘린더는 공고 수가 날마다 달라 건수 검사를 하지 않고, 실패해도 실적 갱신은 계속한다.
  try {
    log(run(process.execPath, ['scripts/sync-calendar.mjs']));
  } catch (error) {
    log(`캘린더 갱신 실패: ${(error.stderr || error.message).toString().trim()}`);
  }
  const files = [...DATA, ...CALENDAR];
  if (git('status', '--porcelain', '--', ...files)) git('commit', '-m', MESSAGE, '--', ...files);
  if (git('rev-list', '--count', 'origin/main..HEAD') === '0') {
    log('변경 없음');
  } else {
    git('push', 'origin', 'main');
    log(`push 완료 (계약 ${after[0]}건, 세금계산서 ${after[1]}건)`);
  }
} catch (error) {
  log(`실패: ${(error.stderr || error.message).toString().trim()}`);
  process.exitCode = 1;
}
