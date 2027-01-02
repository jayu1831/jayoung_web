// 사업계획서를 비밀번호로 암호화해 public/business-plan.enc.json 을 만든다.
// 저장소가 공개이므로 원문과 비밀번호는 저장소 밖(기본 C:/BID/business-plan)에만 둔다.
//   node scripts/encrypt-business-plan.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const dir = process.env.BUSINESS_PLAN_DIR || 'C:/BID/business-plan';
const passwordFile = path.join(dir, 'password.txt');

if (!fs.existsSync(passwordFile)) {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const group = () => Array.from({ length: 4 }, () => chars[crypto.randomInt(chars.length)]).join('');
  fs.writeFileSync(passwordFile, [group(), group(), group(), group()].join('-') + '\n');
}
const password = fs.readFileSync(passwordFile, 'utf8').trim();
if (password.length < 12) throw new Error('비밀번호는 12자 이상이어야 합니다 (암호문이 공개되므로).');

const html = fs.readFileSync(path.join(dir, 'content.html'), 'utf8').replace(/\{\{img:([^}]+)\}\}/g,
  (_, name) => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(dir, name)).toString('base64'));

const iterations = 600000;
const salt = crypto.randomBytes(16);
const iv = crypto.randomBytes(12);
const key = crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256');
const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
const data = Buffer.concat([cipher.update(html, 'utf8'), cipher.final(), cipher.getAuthTag()]);
const out = { iterations, salt: salt.toString('base64'), iv: iv.toString('base64'), data: data.toString('base64') };
fs.writeFileSync('public/business-plan.enc.json', JSON.stringify(out));
console.log('public/business-plan.enc.json', Math.round(fs.statSync('public/business-plan.enc.json').size / 1024), 'KB');
