// 사용: node scripts/validate.mjs   (data/*.json 점검 — 오류가 있으면 종료 코드 1, 배포 중단)
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const companies = read('data/companies.json'), cats = read('data/categories.json'), site = read('data/site.json');
const errors = [], warns = [];
const err = (m) => errors.push('❌ ' + m), warn = (m) => warns.push('⚠️  ' + m);

const BANNED = ['즉시출고', '할인재고', '무조건', '보장', 'KIAMAN', '누적 출고', '누적출고', '바보', '안 사면', '은퇴', '두번째 인생', '⚠️', 'TubeAlfred'];
const REQUIRED = ['id', 'name', 'region_sido', 'region_detail', 'categories', 'work', 'price_public', 'price_note', 'tel', 'links', 'photo', 'photo_credit', 'official_partner', 'updated'];
const catIds = new Set(cats.map((c) => c.id));
const ids = new Set();
const PHONE = /(?:0\d{1,2}-\d{3,4}-\d{4}|1\d{3}-\d{4})/;

const scan = (label, text) => { for (const w of BANNED) if (String(text).includes(w)) err(`${label}: 금지어/내부표기 "${w}" 포함`); };

companies.forEach((c, i) => {
  const L = `companies[${i}] ${c.name ?? '?'}`;
  for (const k of REQUIRED) if (!(k in c)) err(`${L}: 필수 항목 "${k}" 없음`);
  if (ids.has(c.id)) err(`${L}: id 중복 ${c.id}`); ids.add(c.id);
  if (!Array.isArray(c.categories) || !c.categories.length) err(`${L}: categories 비어 있음`);
  (c.categories || []).forEach((id) => { if (!catIds.has(id)) err(`${L}: 알 수 없는 종류 "${id}"`); });
  if (!site.sidos.includes(c.region_sido)) err(`${L}: region_sido "${c.region_sido}" 가 data/site.json sidos 에 없음`);
  (c.sido_also || []).forEach((s) => { if (!site.sidos.includes(s)) err(`${L}: sido_also "${s}" 가 sidos 에 없음`); });
  if (!Array.isArray(c.tel)) err(`${L}: tel 은 배열이어야 함`);
  else {
    c.tel.forEach((t) => { if (!PHONE.test(t)) err(`${L}: 전화번호 형식 오류 "${t}" (예: 031-123-4567, 1833-8336)`); });
    if (!c.tel.length && !c.contact_note && !(c.links || []).length) err(`${L}: 연락 수단(tel/contact_note/links)이 하나도 없음`);
  }
  (c.links || []).forEach((l) => { if (!/^https?:\/\//.test(l.href || '')) err(`${L}: 링크 주소 오류 "${l.href}"`); if (!l.label) err(`${L}: 링크 label 없음`); });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.updated || '')) err(`${L}: updated 는 YYYY-MM-DD`);
  if (c.photo) {
    if (!fs.existsSync(path.join(root, c.photo))) err(`${L}: 사진 파일 없음 → ${c.photo}`);
    if (!c.photo_credit) err(`${L}: 사진에는 photo_credit(출처) 필요`);
  } else if (c.photo_credit) warn(`${L}: photo 없이 photo_credit 만 있음`);
  if (c.price_public && !c.price_note && !/원|만/.test(c.price_public)) warn(`${L}: price_public 형식 확인`);
  for (const k of ['name', 'region_detail', 'work', 'price_public', 'price_note', 'contact_note']) if (c[k]) scan(`${L}.${k}`, c[k]);
});
cats.forEach((c) => { for (const k of ['name', 'desc']) scan(`category ${c.id}.${k}`, c[k] || ''); });
scan('site.json', JSON.stringify(site));
if ((site.title || '').includes('부천')) err('site.title 에 "부천" 포함 금지');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
if (/<title>[^<]*부천/.test(html)) err('index.html <title> 에 "부천" 포함 금지');
scan('index.html', html);
for (const m of Object.values(site.models)) {
  const files = m.img ? [m.img] : [];
  if (m.frames) { const f = m.frames; for (let n = f.range[0]; n <= f.range[1]; n++) files.push(f.dir + String(n).padStart(2, '0') + f.ext); }
  for (const f of files) if (!fs.existsSync(path.join(root, f))) err(`site.json: 이미지 없음 ${f}`);
}
for (const it of site.interior) if (!fs.existsSync(path.join(root, it.img))) err(`site.json: 이미지 없음 ${it.img}`);
// 사용하지 않는 업체 사진 안내
const dir = path.join(root, 'images/companies');
if (fs.existsSync(dir)) { const used = new Set(companies.map((c) => c.photo)); fs.readdirSync(dir).forEach((f) => { if (!used.has('images/companies/' + f)) warn(`사용하지 않는 사진: images/companies/${f}`); }); }

warns.forEach((w) => console.log(w));
errors.forEach((e) => console.log(e));
console.log(`\n업체 ${companies.length}곳 · 종류 ${cats.length}개 · 오류 ${errors.length} · 경고 ${warns.length}`);
process.exit(errors.length ? 1 : 0);
