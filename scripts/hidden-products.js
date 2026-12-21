'use strict';
// 9) скрытые товары (content/products/*.json с "hidden": true): вместо карточки — страница
//    «Товар временно недоступен» со ссылкой на каталог, чтобы старые адреса не вели на 404.
//    Из списков, поиска, sitemap и фида такие товары уже исключены scripts/sync-content.js.
//    Вернуть товар: убрать "hidden": true из его JSON и пересобрать сайт.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'content', 'products');
const LANGS = ['en', 'hy', 'ka', 'kk', 'ky', 'uz'];
const T = {
  ru: { h: 'Товар временно недоступен', p: 'Этот товар сейчас не продаётся. Посмотрите другие товары в каталоге.', b: 'Перейти в каталог', home: 'Главная', cat: 'Товары', site: 'ЧПУ-склад' },
  en: { h: 'Product temporarily unavailable', p: 'This product is currently not for sale. Please see other products in the catalog.', b: 'Go to catalog', home: 'Home', cat: 'Products', site: 'CNC-Sklad' },
};
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function page(lang, prefix, d) {
  const t = T[lang] || T.en;
  const title = d.title ? `${d.title} — ${t.h} | ${t.site}` : `${t.h} | ${t.site}`;
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <!-- Скрытый товар (hidden: true в content/products). Заглушка scripts/hidden-products.js -->
    <title>${esc(title)}</title>
    <meta name="robots" content="noindex, follow">
    <link rel="stylesheet" href="${prefix}style.css">
    <style>
        .breadcrumbs { font-size: 0.85rem; color: #666; margin: 10px 0 16px; }
        .breadcrumbs a { color: #0d6efd; text-decoration: none; }
        .unavailable { background: white; border-radius: 12px; padding: 36px 24px; margin: 24px 0; box-shadow: 0 2px 12px rgba(0,0,0,0.06); text-align: center; }
        .unavailable h1 { margin: 0 0 12px; font-size: 1.6rem; }
        .unavailable p { color: #555; margin: 0 0 20px; }
        .unavailable .btn { display: inline-block; padding: 10px 18px; border-radius: 8px; background: #0d6efd; color: white; text-decoration: none; }
    </style>
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-F6BS8XZ8VR"></script>
<script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    if (!window.__ga4Init) {
        window.__ga4Init = true;
        gtag('js', new Date());
        gtag('config', 'G-F6BS8XZ8VR');
    }
</script>
</head>
<body>
<header>
    <div class="nav-container">
        <div class="logo">
            <a href="${prefix}" style="display:flex;align-items:center;gap:10px;color:inherit;text-decoration:none;"><img src="${prefix}logo.jpg" alt="${esc(t.site)}"> ${esc(t.site)}</a>
        </div>
        <nav>
            <ul>
                <li><a href="${prefix}">${esc(t.home)}</a></li>
                <li><a href="${prefix}marketplace.html" class="nav-catalog">${esc(t.cat)}</a></li>
            </ul>
        </nav>
    </div>
</header>
<main style="max-width:1100px;margin:20px auto;padding:0 16px;">
    <nav class="breadcrumbs" aria-label="Навигация"><a href="${prefix}">${esc(t.home)}</a> › <a href="${prefix}marketplace.html">${esc(t.cat)}</a></nav>
    <div class="unavailable">
        <h1>${esc(t.h)}</h1>
        ${d.title ? `<p>${esc(d.title)}${d.sku ? ` (арт. ${esc(d.sku)})` : ''}</p>` : ''}
        <p>${esc(t.p)}</p>
        <a class="btn" href="${prefix}marketplace.html">${esc(t.b)}</a>
    </div>
</main>
<footer>
    <p>© 2026 ${esc(t.site)}</p>
</footer>
</body>
</html>
`;
}

let n = 0;
for (const f of fs.readdirSync(DIR)) {
  if (!f.endsWith('.json')) continue;
  const d = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
  if (d.hidden !== true || d.archived === true || !d.slug) continue;
  fs.writeFileSync(path.join(ROOT, 'products', d.slug + '.html'), page('ru', '../', d));
  if (d.ruOnly !== true) {
    for (const L of LANGS) {
      const dir = path.join(ROOT, L, 'products');
      if (fs.existsSync(dir)) fs.writeFileSync(path.join(dir, d.slug + '.html'), page(L, '../../', d));
    }
  }
  n++;
}
console.log(`Скрытые товары: ${n} страниц-заглушек «Товар временно недоступен»`);
