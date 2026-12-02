/*
 * Последний шаг сборки: в sitemap.xml у страниц, которые сборка не изменила, возвращает прежнюю дату <lastmod>.
 * Без этого каждая сборка ставила сегодняшнюю дату всем ~400 адресам, хотя менялись единицы (поисковикам нужна честная дата).
 * Сравнение — с последним коммитом (git). Нет git или нет прежнего sitemap — ничего не делает.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const run = cmd => cp.execSync(cmd, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }).toString();
try {
  const old = run('git show HEAD:sitemap.xml');
  const changed = new Set(run('git status --porcelain -z --untracked-files=all').split('\0')
    .filter(Boolean).map(l => l.slice(3)));
  const oldMap = {};
  for (const m of old.matchAll(/<url>[\s\S]*?<\/url>/g)) {
    const loc = (m[0].match(/<loc>(.*?)<\/loc>/) || [])[1];
    const lm = (m[0].match(/<lastmod>(.*?)<\/lastmod>/) || [])[1];
    if (loc && lm) oldMap[loc] = lm;
  }
  const file = path.join(ROOT, 'sitemap.xml');
  let kept = 0;
  const cur = fs.readFileSync(file, 'utf8');
  const out = cur.replace(/<url>[\s\S]*?<\/url>/g, blk => {
    const loc = (blk.match(/<loc>(.*?)<\/loc>/) || [])[1];
    if (!loc || !oldMap[loc]) return blk;
    let p = decodeURIComponent(loc.replace(/^https?:\/\/[^/]+\/?/, ''));
    if (p === '' || p.endsWith('/')) p += 'index.html';
    if (changed.has(p) || changed.has('data/' + p)) return blk;
    kept++;
    return blk.replace(/<lastmod>.*?<\/lastmod>/, `<lastmod>${oldMap[loc]}</lastmod>`);
  });
  if (out !== cur) fs.writeFileSync(file, out);
  console.log(`sitemap: дата lastmod сохранена у ${kept} неизменённых страниц`);
} catch (e) {
  console.log('sitemap: сохранение дат lastmod пропущено (' + String(e.message).split('\n')[0] + ')');
}
