#!/usr/bin/env node
/*
 * Генератор раздела «Шпиндели» из data/spindles.js.
 * Запуск из корня репозитория:  node scripts/build-spindles.js
 * Делает:
 *   1) spindles/<slug>.html — отдельная SEO-страница каждого шпинделя;
 *   1б) machines/<slug>.html — простые карточки станков из data/catalog.js → MACHINES;
 *   1в) products/<slug>.html — карточки товаров из data/products.js → PRODUCTS (лазеры, частотники, приводы и т.д.);
 *   1д) equipment/zakupka-do-300-tys-pp-1875.html — памятка о закупке оборудования до 300 000 ₽;
 *   2) список всех шпинделей на spindle-changsheng.html (между маркерами SPINDLES:START/END);
 *   3) записи spindle-changsheng.html и spindles/*.html в sitemap.xml (между маркерами spindles:start/end);
 *   4) docs/articles.csv — таблица артикулов всех товаров (data/spindles.js + data/catalog.js).
 *   5) метки ?v=<хэш> у подключений data/spindles.js, data/catalog.js и style.css во всех страницах сайта.
 * Перед сборкой scripts/sync-content.js переносит карточки из content/ (админка robo-sklad/sklad-admin) в data/*.js
 * и новым карточкам сам ставит артикул (2xxxx — шпиндели, 3xxxx — товары).
 * Удаляет из spindles/ страницы моделей, которых больше нет в данных; для выбывших (SPINDLES_RETIRED)
 * пишет страницы-переадресации на модель-замену.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SITE = 'https://чпу-склад.рф';
// --- карточки из админки: content/*/*.json → data/spindles.js, data/products.js, data/catalog.js (артикулы новым карточкам ставит сам) ---
require('./sync-content.js');

const { SPINDLES, SPINDLES_RETIRED = [], SPINDLE_SPEC_LABELS, spindleTitle, spindlePhotos, spindleMainPhoto } = require(path.join(ROOT, 'data', 'spindles.js'));
const { MACHINES, CATALOG } = require(path.join(ROOT, 'data', 'catalog.js'));
const FK = require('./feed-keywords.js');
const SI = require('./site-info.js');
const { PRODUCTS, PRODUCT_CATS } = require(path.join(ROOT, 'data', 'products.js'));
const today = new Date().toISOString().slice(0, 10);

const esc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const isTbd = v => /уточн/i.test(String(v || ''));
const fmtVal = (key, v) => {
  if (v == null || v === '') return null;
  if (String(v).trim().toLowerCase() === 'уточнить') return '<span class="tbd">уточняется</span>';
  let s = esc(v).replace(/\(уточнить\)/g, '<span class="tbd">(уточняется)</span>');
  if (key === 'rpm' && /^\d+$/.test(String(v))) s = Number(v).toLocaleString('ru-RU').replace(/\u00a0/g, ' ') + ' об/мин';
  return s;
};
const priceText = s => s.price
  ? s.price.toLocaleString('ru-RU').replace(/\u00a0/g, ' ') + ' ₽'
  : 'Цена по запросу';

const photoSrc = (p, prefix) => !p ? '' : (/^https?:/.test(p) ? p : prefix + p);
const photoAbs = p => !p ? '' : (/^https?:/.test(p) ? p : `${SITE}/${p}`);

// --- проверки данных ---
const HAN = /[\u3400-\u9fff\uf900-\ufaff]/;
const ids = new Set(), slugs = new Set();
for (const s of SPINDLES) {
  if (!s.id || !s.slug) throw new Error('Нет id/slug: ' + JSON.stringify(s));
  if (!/^[a-z0-9-]+$/.test(s.slug)) throw new Error('Плохой slug: ' + s.slug);
  if (ids.has(s.id)) throw new Error('Дубль id: ' + s.id);
  if (slugs.has(s.slug)) throw new Error('Дубль slug: ' + s.slug);
  ids.add(s.id); slugs.add(s.slug);
  if (HAN.test(JSON.stringify(s))) throw new Error('Иероглифы в данных: ' + s.id);
  const rawPhotos = Array.isArray(s.photos) ? s.photos.filter(Boolean) : [];
  const seenPhotos = new Set();
  for (const p of rawPhotos) {
    if (seenPhotos.has(p)) throw new Error('Дубль фото у ' + s.id + ': ' + p);
    seenPhotos.add(p);
    if (!/^https?:/.test(p) && !fs.existsSync(path.join(ROOT, p))) throw new Error('Нет файла фото: ' + p + ' (' + s.id + ')');
  }
  if (s.img && !rawPhotos.includes(s.img) && !/^https?:/.test(s.img) && !fs.existsSync(path.join(ROOT, s.img))) {
    throw new Error('Нет файла фото: ' + s.img + ' (' + s.id + ')');
  }
}

// --- проверки артикулов (уникальны по всему сайту, 5 цифр, группа по типу товара) ---
const skus = new Map();
const checkSku = (sku, who, group) => {
  if (!/^\d{5}$/.test(String(sku || ''))) throw new Error('Нет/плохой артикул (5 цифр): ' + who);
  if (group && sku[0] !== group) throw new Error(`Артикул ${sku} у ${who} должен начинаться с ${group}`);
  if (skus.has(sku)) throw new Error(`Дубль артикула ${sku}: ${skus.get(sku)} и ${who}`);
  skus.set(sku, who);
};
for (const m of MACHINES) checkSku(m.sku, m.id, '1');
for (const m of MACHINES) {
  if (!m.id || !m.slug) throw new Error('Нет id/slug станка: ' + JSON.stringify(m));
  if (!/^[a-z0-9-]+$/.test(m.slug)) throw new Error('Плохой slug станка: ' + m.slug);
  if (HAN.test(JSON.stringify(m))) throw new Error('Иероглифы в данных станка: ' + m.id);
  if (m.img && !/^https?:/.test(m.img) && !fs.existsSync(path.join(ROOT, m.img))) throw new Error('Нет файла фото станка: ' + m.img + ' (' + m.id + ')');
  if (!m.price && !m.priceOnRequest) throw new Error('Нет цены у станка: ' + m.id);
}
for (const s of SPINDLES) checkSku(s.sku, s.id, '2');
for (const c of CATALOG) checkSku(c.sku, c.id, '3');
for (const p of PRODUCTS) checkSku(p.sku, p.id, '3');
// товары data/products.js: уникальные id/slug, есть цена (или priceOnRequest: true — «цена по запросу»), категория, нет иероглифов и слов о криптовалюте
{
  const pIds = new Set([...CATALOG.map(c => c.id), ...MACHINES.map(m => m.id), ...SPINDLES.map(s => s.id)]), pSlugs = new Set();
  for (const p of PRODUCTS) {
    if (!p.id || !p.slug || !p.title) throw new Error('Нет id/slug/title товара: ' + JSON.stringify(p));
    if (!/^[a-z0-9-]+$/.test(p.slug)) throw new Error('Плохой slug товара: ' + p.slug);
    if (pIds.has(p.id)) throw new Error('Дубль id товара: ' + p.id);
    if (pSlugs.has(p.slug)) throw new Error('Дубль slug товара: ' + p.slug);
    pIds.add(p.id); pSlugs.add(p.slug);
    if (!PRODUCT_CATS[p.cat]) throw new Error('Неизвестная категория товара ' + p.id + ': ' + p.cat);
    if (p.priceOnRequest) {
      if (p.price) throw new Error('У товара «по запросу» не должно быть цены: ' + p.id);
      if (Array.isArray(p.variants) && p.variants.length) throw new Error('Товар «по запросу» с вариантами: ' + p.id);
    } else if (!(p.price > 0)) throw new Error('Нет цены у товара: ' + p.id);
    const json = JSON.stringify(p);
    if (HAN.test(json)) throw new Error('Иероглифы в данных товара: ' + p.id);
    if (/крипт|crypto|usdt|биткоин|bitcoin|redotpay/i.test(json)) throw new Error('Упоминание криптовалюты в товаре: ' + p.id);
    if (p.img && !/^https?:/.test(p.img) && !fs.existsSync(path.join(ROOT, p.img))) throw new Error('Нет файла фото товара: ' + p.img + ' (' + p.id + ')');
    for (const ph of (p.photos || [])) if (!/^https?:/.test(ph) && !fs.existsSync(path.join(ROOT, ph))) throw new Error('Нет файла фото товара: ' + ph + ' (' + p.id + ')');
    if (Array.isArray(p.variants) && p.variants.length) {
      const seenV = new Set();
      for (const v of p.variants) {
        if (!v || !v.id || !/^[a-z0-9-]+$/.test(v.id) || !v.title || !(v.price > 0)) {
          throw new Error('Плохой вариант у товара ' + p.id + ': ' + JSON.stringify(v));
        }
        if (pIds.has(v.id) || seenV.has(v.id)) throw new Error('Дубль id варианта: ' + v.id);
        seenV.add(v.id); pIds.add(v.id);
      }
    }
  }
}
// выбывшие артикулы занимают номер навсегда; переадресация должна вести на существующую модель
for (const r of SPINDLES_RETIRED) {
  checkSku(r.sku, r.id + ' (выбыл)', '2');
  if (ids.has(r.id) || slugs.has(r.slug)) throw new Error('Выбывший товар снова есть в SPINDLES: ' + r.id);
  if (!SPINDLES.some(s => s.id === r.to)) throw new Error(`Выбывший ${r.id}: нет модели-замены ${r.to}`);
}

// Строка «Артикул: 20001 [Копировать]»
// Блок «Оплата и счёт» (assets/pay/pay.js): в разметке только скрытая заглушка с данными товара.
// Показывается в браузере, когда в data/requisites.json заполнены обязательные реквизиты продавца.
const payBlock = (sku, title, price) => price > 0
  ? `    <section class="section pay-block" id="oplata" data-pay data-sku="${esc(sku)}" data-title="${esc(title)}" data-price="${esc(price)}" hidden></section>\n`
  : '';
const PAY_SCRIPT = '<script src="../assets/pay/pay.js" defer></script>\n';
const skuLine = sku => `<div class="sku-line">Артикул: <span class="sku-code">${esc(sku)}</span> <button type="button" class="sku-copy" onclick="copySku('${esc(sku)}', this)" title="Скопировать артикул">Копировать</button></div>`;

const METRIKA = `<!-- Yandex.Metrika counter -->
<script type="text/javascript">
    (function(m,e,t,r,i,k,a){
        m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
        m[i].l=1*new Date();
        for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
        k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)
    })(window, document,'script','https://mc.yandex.ru/metrika/tag.js?id=114351392', 'ym');

    ym(114351392, 'init', {ssr:true, webvisor:true, clickmap:true, ecommerce:"dataLayer", referrer: document.referrer, url: location.href, accurateTrackBounce:true, trackLinks:true});
</script>
<noscript><div><img src="https://mc.yandex.ru/watch/114351392" style="position:absolute; left:-9999px;" alt="" /></div></noscript>
<!-- /Yandex.Metrika counter -->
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
</script>`;

function redirectPage(r) {
  const to = SPINDLES.find(s => s.id === r.to);
  const href = `${to.slug}.html`;
  const abs = `${SITE}/spindles/${to.slug}.html`;
  return `<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <!-- Сгенерировано scripts/build-spindles.js: товар арт. ${esc(r.sku)} выбыл, переадресация на арт. ${esc(to.sku)} -->
    <title>${esc(r.title)} — перенесено: ${esc(spindleTitle(to))} | ЧПУ-склад</title>
    <meta name="description" content="Карточка «${esc(r.title)}» (арт. ${esc(r.sku)}) объединена с моделью ${esc(to.model)} (арт. ${esc(to.sku)}).">
    <meta name="robots" content="noindex, follow">
    <link rel="canonical" href="${abs}">
    <meta http-equiv="refresh" content="0; url=${href}">
    <script>location.replace('${href}' + location.search + location.hash);</script>
${METRIKA}
</head>
<body>
    <p>Карточка «${esc(r.title)}» (арт. ${esc(r.sku)}) объединена с моделью <a href="${href}">${esc(spindleTitle(to))}</a> (арт. ${esc(to.sku)}).</p>
</body>
</html>
`;
}

function specsRows(s, withBrand) {
  const rows = [];
  if (withBrand) rows.push(`<tr><th>Производитель</th><td>${esc(s.brand)}</td></tr>`);
  rows.push(`<tr><th>Артикул</th><td>${esc(s.sku)}</td></tr>`);
  rows.push(`<tr><th>Модель</th><td>${esc(s.model)}</td></tr>`);
  if (SI.originRowHtml(s)) rows.push(SI.originRowHtml(s).trim());
  for (const [key, label] of SPINDLE_SPEC_LABELS) {
    if (s.hideUnknownSpecs && s.specs[key] === 'уточнить') continue;
    const v = fmtVal(key, s.specs[key]);
    if (v != null) rows.push(`<tr><th>${label}</th><td>${v}</td></tr>`);
  }
  for (const [k, v] of (s.extraSpecs || [])) rows.push(`<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`);
  return rows.join('\n            ');
}

// Дополнительные разделы карточки шпинделя (поле sections): абзацы, список, таблица (с шапкой head), чертежи
function spindleSectionsHtml(s) {
  const out = [];
  for (const sec of (s.sections || [])) {
    const parts = ['<h2>' + esc(sec.title) + '</h2>'];
    for (const t of (sec.paragraphs || [])) parts.push('<p>' + esc(t) + '</p>');
    if (sec.items && sec.items.length) {
      parts.push('<ul>\n' + sec.items.map(it => '            <li>' + esc(it) + '</li>').join('\n') + '\n        </ul>');
    }
    if (sec.table && sec.table.length) {
      const grid = !!(sec.head && sec.head.length);
      const head = grid ? '<tr>' + sec.head.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr>\n            ' : '';
      const body = sec.table.map(r => !grid && r.length === 2
        ? '<tr><th>' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>'
        : '<tr>' + r.map(c => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('\n            ');
      parts.push('<div style="overflow-x:auto"><table class="specs' + (grid ? ' specs-grid' : '') + '">\n            ' + head + body + '\n        </table></div>');
    }
    for (const im of (sec.images || [])) {
      parts.push('<figure class="sec-img"><img src="' + esc(photoSrc(im.src, '../')) + '" alt="' + esc(im.alt || sec.title) + '" loading="lazy"></figure>');
    }
    out.push('    <section class="section"' + (sec.id ? ' id="' + esc(sec.id) + '"' : '') + '>\n        ' + parts.join('\n        ') + '\n    </section>');
  }
  return out.length ? '\n' + out.join('\n') : '';
}


function metaDescription(s) {
  // ключевые слова (электрошпиндель, мощность, охлаждение) берутся из данных карточки, см. scripts/feed-keywords.js
  const pr = FK.spindleParts(s);
  const lead = `${/квадрат/i.test(s.model) ? 'Квадратный электрошпиндель' : 'Электрошпиндель'} для ЧПУ${pr.kw ? ' ' + pr.kw : ''} ${s.model.replace(/^Шпиндель\s+/i, '')}`.replace(/\s+/g, ' ').trim();
  return `${lead} (арт. ${s.sku}): ${s.short}. ${s.price ? 'Цена ' + priceText(s) + '.' : 'Цена по запросу.'} Характеристики, фото, применение — ЧПУ-склад.`;
}

const NAV = p => `<header>
    <div class="nav-container">
        <div class="logo">
            <a href="${p}index.html" style="display:flex;align-items:center;gap:10px;color:inherit;text-decoration:none;"><img src="${p}logo.jpg" alt="ЧПУ-склад"> ЧПУ-склад</a>
        </div>
        <nav>
            <ul>
                <li><a href="${p}index.html">Главная</a></li>
                <li><a href="${p}marketplace.html" class="nav-catalog active">Товары</a></li>
                <li><a href="${p}calculator.html">Калькулятор</a></li>
                <li><a href="${p}program.html">Программы</a></li>
                <li><a href="${p}cart.html">Корзина <span id="headerCartCount" style="background:#dc3545;color:white;border-radius:10px;padding:1px 6px;font-size:0.75rem;">0</span></a></li>
                <li><a href="${p}obuchenie/">Обучение</a></li>
            </ul>
        </nav>
    </div>
</header>`;

const CART_JS = `function addToCart(id) {
  var cart = JSON.parse(localStorage.getItem('cncCart') || '{}');
  cart[id] = (cart[id] || 0) + 1;
  localStorage.setItem('cncCart', JSON.stringify(cart));
  updateCartBadge();
  alert('Добавлено в корзину');
}
function updateCartBadge() {
  var cart = JSON.parse(localStorage.getItem('cncCart') || '{}');
  var n = Object.values(cart).reduce(function (a, b) { return a + b; }, 0);
  var el = document.getElementById('headerCartCount');
  if (el) el.textContent = n;
}
updateCartBadge();
function copySku(sku, btn) {
  function done() { if (!btn) return; var old = btn.getAttribute('data-label') || btn.textContent; btn.setAttribute('data-label', old); btn.textContent = 'Скопировано'; setTimeout(function () { btn.textContent = old; }, 1500); }
  function fallback() { var t = document.createElement('textarea'); t.value = sku; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e) {} document.body.removeChild(t); done(); }
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(sku).then(done, fallback); else fallback();
}`;

const fmtRubNb = n => Number(n).toLocaleString('ru-RU').replace(/[ \u00a0]/g, '\u00a0') + '\u00a0₽';
const fmtRub = n => Number(n).toLocaleString('ru-RU').replace(/\u00a0/g, ' ') + ' ₽';
const defaultVariant = variants => {
  if (!Array.isArray(variants) || !variants.length) return null;
  const score = v => (v.wh === 'none' ? 0 : 2) + (v.tf === 'none' ? 0 : 2) + (v.len === 'long' ? 1 : 0);
  return [...variants].sort((a, b) => score(a) - score(b) || a.price - b.price)[0];
};
const VARIANT_CSS = `
        .variant-picker { margin: 12px 0; padding: 12px; background: #f8f9fa; border-radius: 10px; }
        .variant-picker label { display: block; font-size: 0.85rem; color: #555; margin: 8px 0 4px; }
        .variant-picker select { width: 100%; max-width: 420px; padding: 8px 10px; border: 1px solid #ced4da; border-radius: 8px; font: inherit; background: #fff; }
        .price-range { font-size: 0.9rem; color: #555; margin: 0 0 8px; }
        .related-products { margin: 16px 0 8px; }
        .related-products ul { margin: 8px 0 0; padding-left: 20px; }
        .related-products a { color: #0d6efd; }
`;
const VARIANT_JS = `function cncInitVariants() {
  var root = document.querySelector('[data-variant-picker]');
  if (!root) return;
  var variants = JSON.parse(root.getAttribute('data-variants') || '[]');
  var parentTitle = root.getAttribute('data-parent-title') || '';
  var sku = root.getAttribute('data-sku') || '';
  function val(name) {
    var el = root.querySelector('[name="' + name + '"]');
    return el ? el.value : '';
  }
  function find() {
    var wh = val('v-wh'), tf = val('v-tf'), len = val('v-len');
    var hit = variants.filter(function (v) {
      if (v.wh && v.wh !== wh) return false;
      if (v.tf && v.tf !== tf) return false;
      if (v.len && v.len !== len) return false;
      return true;
    })[0];
    return hit || variants[0];
  }
  function fmt(n) { return Number(n).toLocaleString('ru-RU').replace(/\u00a0/g, ' ') + ' ₽'; }
  function apply() {
    var v = find();
    if (!v) return;
    var priceEl = document.querySelector('[data-variant-price]');
    if (priceEl) priceEl.textContent = fmt(v.price);
    var btn = document.querySelector('[data-add-variant]');
    if (btn) btn.setAttribute('data-id', v.id);
    var pay = document.querySelector('section[data-pay]:not([data-pay="cart"])');
    if (pay) {
      pay.setAttribute('data-title', parentTitle + ': ' + v.title);
      pay.setAttribute('data-price', String(v.price));
      pay.setAttribute('data-sku', sku);
      if (window.CncPay && typeof CncPay.refresh === 'function') CncPay.refresh(pay);
    }
  }
  root.addEventListener('change', apply);
  apply();
  var addBtn = document.querySelector('[data-add-variant]');
  if (addBtn) addBtn.addEventListener('click', function () { addToCart(addBtn.getAttribute('data-id')); });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', cncInitVariants);
else cncInitVariants();
`;

const GALLERY_CSS = `
        .spindle-photo.gallery { flex-direction: column; background: transparent; min-height: 0; align-items: stretch; }
        .gallery-main { position: relative; background: #f8f9fa; border-radius: 12px; width: 100%; display: flex; align-items: center; justify-content: center; }
        .gallery-main-img { width: 100%; max-height: 460px; object-fit: contain; border-radius: 12px; cursor: zoom-in; }
        .gallery-nav { position: absolute; top: 50%; transform: translateY(-50%); background: rgba(255,255,255,0.92); border: none; border-radius: 50%; width: 36px; height: 36px; font-size: 1.5rem; line-height: 1; cursor: pointer; box-shadow: 0 1px 6px rgba(0,0,0,0.15); z-index: 1; color: #222; }
        .gallery-nav:hover { background: #fff; }
        .gallery-prev { left: 8px; }
        .gallery-next { right: 8px; }
        .gallery-counter { position: absolute; right: 10px; bottom: 10px; background: rgba(0,0,0,0.6); color: #fff; padding: 2px 8px; border-radius: 10px; font-size: 0.85rem; }
        .gallery-thumbs { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; width: 100%; }
        .gallery-thumb { border: 2px solid transparent; border-radius: 8px; padding: 0; background: #f8f9fa; cursor: pointer; width: 72px; height: 72px; overflow: hidden; }
        .gallery-thumb.is-active { border-color: #0d6efd; }
        .gallery-thumb img { width: 100%; height: 100%; object-fit: contain; display: block; }
        .gallery-lightbox { position: fixed; inset: 0; background: rgba(0,0,0,0.85); z-index: 9999; display: flex; align-items: center; justify-content: center; }
        .gallery-lightbox[hidden] { display: none; }
        .gallery-lightbox-img { max-width: 92vw; max-height: 88vh; object-fit: contain; }
        .gallery-lightbox-close { position: absolute; top: 16px; right: 16px; background: rgba(255,255,255,0.92); border: none; border-radius: 50%; width: 40px; height: 40px; font-size: 1.6rem; line-height: 1; cursor: pointer; z-index: 2; }
        .gallery-lightbox .gallery-nav { background: rgba(255,255,255,0.92); }
        .gallery-lightbox .gallery-counter { right: 16px; bottom: 16px; }
`;

const GALLERY_JS = `function initSpindleGallery() {
  var root = document.querySelector('[data-spindle-gallery]');
  if (!root) return;
  var srcs = JSON.parse(root.getAttribute('data-photos'));
  var model = root.getAttribute('data-model') || '';
  var i = 0;
  var mainImg = root.querySelector('.gallery-main-img');
  var mainCounter = root.querySelector('.gallery-counter');
  var thumbs = root.querySelectorAll('.gallery-thumb');
  var lb = document.querySelector('[data-gallery-lightbox]');
  var lbImg = lb && lb.querySelector('.gallery-lightbox-img');
  var lbCounter = lb && lb.querySelector('.gallery-counter');
  var lbOpen = false;

  function alt(k) {
    return (root.hasAttribute('data-plain-alt') ? model : 'Шпиндель ' + model) + ' — фото ' + (k + 1) + ' из ' + srcs.length;
  }
  function show(n) {
    i = (n + srcs.length) % srcs.length;
    mainImg.src = srcs[i];
    mainImg.alt = alt(i);
    mainCounter.textContent = (i + 1) + ' / ' + srcs.length;
    for (var t = 0; t < thumbs.length; t++) {
      thumbs[t].classList.toggle('is-active', t === i);
      thumbs[t].setAttribute('aria-current', t === i ? 'true' : 'false');
    }
    if (lbImg) {
      lbImg.src = srcs[i];
      lbImg.alt = alt(i);
    }
    if (lbCounter) lbCounter.textContent = (i + 1) + ' / ' + srcs.length;
  }
  function prev() { show(i - 1); }
  function next() { show(i + 1); }
  function openLb() {
    if (!lb) return;
    lb.hidden = false;
    lbOpen = true;
    show(i);
    var closeBtn = lb.querySelector('.gallery-lightbox-close');
    if (closeBtn) closeBtn.focus();
  }
  function closeLb() {
    if (!lb) return;
    lb.hidden = true;
    lbOpen = false;
  }

  root.querySelector('.gallery-prev').addEventListener('click', prev);
  root.querySelector('.gallery-next').addEventListener('click', next);
  mainImg.addEventListener('click', openLb);
  for (var t = 0; t < thumbs.length; t++) {
    (function (k) {
      thumbs[k].addEventListener('click', function () { show(k); });
    })(t);
  }
  if (lb) {
    lb.querySelector('.gallery-prev').addEventListener('click', prev);
    lb.querySelector('.gallery-next').addEventListener('click', next);
    lb.querySelector('.gallery-lightbox-close').addEventListener('click', closeLb);
    lb.addEventListener('click', function (e) {
      if (e.target === lb) closeLb();
    });
  }
  document.addEventListener('keydown', function (e) {
    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === 'ArrowLeft') prev();
    else if (e.key === 'ArrowRight') next();
    else if (e.key === 'Escape' && lbOpen) closeLb();
  });

  var startX = null;
  function onStart(e) {
    startX = (e.touches ? e.touches[0].clientX : e.clientX);
  }
  function onEnd(e) {
    if (startX == null) return;
    var x = (e.changedTouches ? e.changedTouches[0].clientX : e.clientX);
    var dx = x - startX;
    startX = null;
    if (Math.abs(dx) < 40) return;
    if (dx < 0) next(); else prev();
  }
  var swipeEl = root.querySelector('.gallery-main');
  swipeEl.addEventListener('touchstart', onStart, { passive: true });
  swipeEl.addEventListener('touchend', onEnd);
  if (lb) {
    lb.addEventListener('touchstart', onStart, { passive: true });
    lb.addEventListener('touchend', onEnd);
  }
}
initSpindleGallery();`;

function photoAlts(s, photos) {
  return photos.map((_, i) => photos.length > 1
    ? `Шпиндель ${s.model} — фото ${i + 1} из ${photos.length}`
    : `Шпиндель ${s.model}`);
}

function photoBlock(s) {
  const photos = spindlePhotos(s);
  if (!photos.length) return `<div class="spindle-photo">Фото уточняется</div>`;
  const srcs = photos.map(p => photoSrc(p, '../'));
  const alts = photoAlts(s, photos);
  if (photos.length === 1) {
    return `<div class="spindle-photo"><img src="${esc(srcs[0])}" alt="${esc(alts[0])}"></div>`;
  }
  const thumbs = srcs.map((src, i) =>
    `<button type="button" class="gallery-thumb${i === 0 ? ' is-active' : ''}" data-i="${i}" aria-label="${esc(alts[i])}" aria-current="${i === 0 ? 'true' : 'false'}"><img src="${esc(src)}" alt="${esc(alts[i])}"></button>`
  ).join('\n        ');
  return `<div class="spindle-photo gallery" data-spindle-gallery data-model="${esc(s.model)}" data-photos="${esc(JSON.stringify(srcs))}">
        <div class="gallery-main">
            <button type="button" class="gallery-nav gallery-prev" aria-label="Предыдущее фото">‹</button>
            <img class="gallery-main-img" src="${esc(srcs[0])}" alt="${esc(alts[0])}">
            <button type="button" class="gallery-nav gallery-next" aria-label="Следующее фото">›</button>
            <span class="gallery-counter" aria-live="polite">1 / ${photos.length}</span>
        </div>
        <div class="gallery-thumbs">${thumbs}</div>
    </div>`;
}

function lightboxHtml(s) {
  const photos = spindlePhotos(s);
  if (photos.length < 2) return '';
  const srcs = photos.map(p => photoSrc(p, '../'));
  const alts = photoAlts(s, photos);
  return `<div class="gallery-lightbox" hidden data-gallery-lightbox>
    <button type="button" class="gallery-lightbox-close" aria-label="Закрыть">×</button>
    <button type="button" class="gallery-nav gallery-prev" aria-label="Предыдущее фото">‹</button>
    <img class="gallery-lightbox-img" src="${esc(srcs[0])}" alt="${esc(alts[0])}">
    <button type="button" class="gallery-nav gallery-next" aria-label="Следующее фото">›</button>
    <span class="gallery-counter" aria-live="polite">1 / ${photos.length}</span>
</div>`;
}


// --- выбор исполнения шпинделя (choices): кнопки «Мощность / Напряжение / Максимальные обороты» ---
const choicesOf = s => (s.choices && Array.isArray(s.choices.groups) && s.choices.groups.length && s.choices.items ? s.choices : null);
const CHOICES_CSS = `
        .sp-choices { margin: 10px 0 6px; padding: 10px 12px; background: #f8f9fa; border-radius: 10px; }
        .sp-choice-group { display: grid; grid-template-columns: 150px 1fr; gap: 6px 12px; margin: 6px 0; align-items: start; }
        .sp-choice-name { color: #555; font-size: 0.92rem; padding-top: 7px; }
        .sp-choice-values { display: flex; flex-wrap: wrap; gap: 8px; }
        .sp-chip { border: 1px solid #cfd6df; background: #fff; border-radius: 6px; padding: 6px 14px; font: inherit; font-size: 0.92rem; cursor: pointer; color: #222; }
        .sp-chip:hover { border-color: #0d6efd; }
        .sp-chip.is-active { border-color: #0d6efd; color: #0d6efd; box-shadow: inset 0 0 0 1px #0d6efd; background: #f3f8ff; }
        .sp-chip.is-off { opacity: .45; cursor: not-allowed; text-decoration: line-through; }
        .sp-selected { margin-top: 8px; font-size: 0.95rem; color: #222; }
        @media (max-width: 820px) { .sp-choice-group { grid-template-columns: 1fr; gap: 4px; } .sp-choice-name { padding-top: 0; } }
`;
function choicesBlockHtml(s, t) {
  const c = choicesOf(s);
  if (!c) return '';
  const groups = c.groups.map(g => '<div class="sp-choice-group" data-sp-group="' + esc(g.key) + '" role="group" aria-label="' + esc(t(g.name)) + '">'
    + '<div class="sp-choice-name">' + esc(t(g.name)) + '</div>'
    + '<div class="sp-choice-values">' + g.values.map(v => '<button type="button" class="sp-chip" data-sp-value="' + esc(v.id) + '" aria-pressed="false">' + esc(t(v.label)) + '</button>').join('') + '</div></div>').join('\n            ');
  const data = { groups: c.groups.map(g => ({ key: g.key, name: t(g.name), values: g.values.map(v => ({ id: v.id, label: t(v.label) })) })), items: c.items };
  return '<div class="sp-choices" data-sp-choices data-base-id="' + esc(s.id) + '" data-onreq="' + (s.priceOnRequest || !s.price ? '1' : '') + '" data-base-price="' + esc(s.price || '') + '" data-choices="' + esc(JSON.stringify(data)) + '" data-t-selected="' + esc(t('Выбрано')) + '" data-t-code="' + esc(t('исполнение')) + '">\n            '
    + groups + '\n            <div class="sp-selected" data-sp-selected aria-live="polite"></div>\n        </div>';
}
const CHOICES_JS = `function cncInitChoices() {
  var root = document.querySelector('[data-sp-choices]');
  if (!root) return;
  var data = JSON.parse(root.getAttribute('data-choices') || '{}');
  var groups = data.groups || [], items = data.items || {};
  var baseId = root.getAttribute('data-base-id');
  var onReq = root.getAttribute('data-onreq') === '1';
  var sel = {};
  var keys = Object.keys(items);
  var first = keys[0] ? keys[0].split('-') : [];
  groups.forEach(function (g, i) { sel[g.key] = first[i]; });
  function key() { return groups.map(function (g) { return sel[g.key]; }).join('-'); }
  function possible(gi, vid) {
    return keys.some(function (k) {
      var ids = k.split('-');
      if (ids[gi] !== vid) return false;
      for (var j = 0; j < groups.length; j++) if (j !== gi && ids[j] !== sel[groups[j].key]) return false;
      return true;
    });
  }
  function fmt(n) { return Number(n).toLocaleString('ru-RU').replace(/[ \u00a0]/g, '\u00a0') + '\u00a0\u20bd'; }
  function render() {
    root.querySelectorAll('[data-sp-group]').forEach(function (grp) {
      var gi = -1;
      groups.forEach(function (g, i) { if (g.key === grp.getAttribute('data-sp-group')) gi = i; });
      grp.querySelectorAll('.sp-chip').forEach(function (c) {
        var vid = c.getAttribute('data-sp-value');
        var active = sel[groups[gi].key] === vid;
        var ok = active || possible(gi, vid);
        c.classList.toggle('is-active', active);
        c.setAttribute('aria-pressed', active ? 'true' : 'false');
        c.classList.toggle('is-off', !ok);
        c.disabled = !ok;
      });
    });
    var k = key(), it = items[k] || {};
    var parts = groups.map(function (g) {
      var v = g.values.filter(function (x) { return x.id === sel[g.key]; })[0];
      return v ? v.label : '';
    }).filter(Boolean);
    var priceEl = document.querySelector('.spindle-price, .card-price');
    if (priceEl && !onReq && it.price > 0) priceEl.textContent = fmt(it.price);
    var out = root.querySelector('[data-sp-selected]');
    var txt = root.getAttribute('data-t-selected') + ': ' + parts.join(', ') + (it.code ? ' (' + root.getAttribute('data-t-code') + ' ' + it.code + ')' : '');
    if (!onReq && it.price > 0) txt += ' \u2014 ' + fmt(it.price);
    out.textContent = txt;
    var btn = document.querySelector('[data-sp-cart]');
    if (btn) btn.setAttribute('data-id', baseId + '--' + k);
  }
  root.addEventListener('click', function (e) {
    var b = e.target.closest('.sp-chip');
    if (!b || b.disabled) return;
    var grp = b.closest('[data-sp-group]');
    var key0 = grp.getAttribute('data-sp-group');
    sel[key0] = b.getAttribute('data-sp-value');
    if (!items[key()]) {
      var gi = groups.map(function (g) { return g.key; }).indexOf(key0);
      var hit = keys.filter(function (k) { return k.split('-')[gi] === sel[key0]; })[0];
      if (hit) hit.split('-').forEach(function (id, i) { sel[groups[i].key] = id; });
    }
    render();
  });
  render();
}
function addChoiceToCart(btn) { addToCart(btn.getAttribute('data-id') || btn.getAttribute('data-base-id')); }
document.addEventListener('DOMContentLoaded', cncInitChoices);
if (document.readyState !== 'loading') cncInitChoices();`;

function detailPage(s) {
  const url = `${SITE}/spindles/${s.slug}.html`;
  const title = `${FK.spindleTitle(s)} — цена и характеристики | ЧПУ-склад`;
  const desc = metaDescription(s);
  const photos = spindlePhotos(s);
  const imgAbsList = photos.map(photoAbs);
  const imgAbs = imgAbsList[0] || '';
  const ld = SI.decorateProduct({
    '@context': 'https://schema.org', '@type': 'Product', name: s.model, description: s.short,
    brand: /другие/i.test(s.brand) ? undefined : { '@type': 'Brand', name: s.brand.replace(/\s*\(.*\)$/, '') },
    image: imgAbsList.length > 1 ? imgAbsList : (imgAbs || undefined), sku: s.sku, productID: s.id, url,
    offers: productOfferLd(s, url)
  }, s);
  const crumbs = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Главная', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'Товары', item: `${SITE}/marketplace.html` },
      { '@type': 'ListItem', position: 3, name: 'Шпиндели', item: `${SITE}/spindle-changsheng.html` },
      { '@type': 'ListItem', position: 4, name: s.model, item: url }
    ]
  };
  const description = (s.description && s.description.length ? s.description : [`${s.name}. ${s.short}.`])
    .map(p => `<p>${esc(p)}</p>`).join('\n        ');
  const apps = s.applications && s.applications.length
    ? s.applications : ['Фрезерно-гравировальные станки ЧПУ по дереву, пластику, композитам и цветным металлам — подбор под мощность и цангу уточняйте у менеджера.'];
  const notes = (s.notes || []).map(n => `<li>${n.date ? `<span class="note-date">${esc(n.date)}</span> ` : ''}${esc(n.text)}</li>`).join('\n          ');
  const clarify = (s.clarify || []).map(c => esc(c)).join(', ');
  const mailSubj = encodeURIComponent(`Вопрос по артикулу ${s.sku} — шпиндель ${s.model}`);
  const others = SPINDLES.filter(o => o.slug !== s.slug && o.brand === s.brand)
    .map(o => `<li><a href="${o.slug}.html">${esc(o.model)}</a> — ${esc(o.specs.power)}, ${priceText(o)}</li>`).join('\n          ');
  const hasGallery = photos.length > 1;

  return `<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <!-- Сгенерировано scripts/build-spindles.js из data/spindles.js — правьте данные, а не этот файл -->
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(desc)}">
    <meta name="robots" content="index, follow">
    <link rel="canonical" href="${url}">
    <meta property="og:type" content="product">
    <meta property="og:url" content="${url}">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(desc)}">
    <meta property="og:locale" content="ru_RU">
    <meta property="og:site_name" content="ЧПУ-склад">${imgAbs ? `\n    <meta property="og:image" content="${esc(imgAbs)}">` : ''}
    <link rel="stylesheet" href="../style.css">
    <style>
        .breadcrumbs { font-size: 0.85rem; color: #666; margin: 10px 0 16px; }
        .breadcrumbs a { color: #0d6efd; text-decoration: none; }
        .spindle-top { display: flex; gap: 24px; flex-wrap: wrap; }
        .spindle-photo { flex: 1 1 380px; background: #f8f9fa; border-radius: 12px; min-height: 260px; display: flex; align-items: center; justify-content: center; color: #999; }
        .spindle-photo img { width: 100%; max-height: 460px; object-fit: contain; border-radius: 12px; }
        .spindle-buy { flex: 1 1 320px; }
        .spindle-price { font-size: 1.8rem; font-weight: bold; color: #0d6efd; margin: 8px 0; }
        .price-usd { font-size: 1rem; color: #666; font-weight: normal; }
        .spindle-actions { display: flex; gap: 10px; flex-wrap: wrap; margin: 12px 0; }
        .spindle-actions .btn { padding: 10px 18px; border: none; border-radius: 8px; cursor: pointer; font-size: 0.95rem; text-decoration: none; display: inline-block; }
        .btn-primary { background: #0d6efd; color: white; }
        .btn-secondary { background: #f0f2f5; color: #333; }
        .specs { width: 100%; border-collapse: collapse; margin: 10px 0 20px; background: white; }
        .specs th, .specs td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #eee; vertical-align: top; }
        .specs th { width: 40%; color: #555; font-weight: 500; }
        .tbd { color: #b26a00; }
        .section { background: white; border-radius: 12px; padding: 16px 20px; margin: 16px 0; box-shadow: 0 2px 12px rgba(0,0,0,0.06); }
        .note-date { color: #888; font-size: 0.85rem; }
        .sku-line { margin: 4px 0 8px; color: #444; font-size: 0.95rem; }
        .sku-code { font-family: monospace; font-size: 1.05rem; font-weight: bold; background: #f0f2f5; padding: 1px 6px; border-radius: 4px; user-select: all; }
        .sku-copy { border: 1px solid #ccd; background: #fff; border-radius: 6px; padding: 2px 8px; font-size: 0.8rem; cursor: pointer; }
${choicesOf(s) ? CHOICES_CSS : ''}${hasGallery ? GALLERY_CSS : ''}${(s.sections || []).length ? '        .specs-grid th, .specs-grid td { width: auto; white-space: nowrap; }\n        .sec-img { margin: 12px 0; text-align: center; }\n        .sec-img img { max-width: 100%; height: auto; border: 1px solid #eee; border-radius: 8px; }\n' : ''}    </style>
    <script type="application/ld+json">${JSON.stringify(ld)}</script>
    <script type="application/ld+json">${JSON.stringify(crumbs)}</script>
<!-- Yandex.Metrika counter -->
<script type="text/javascript">
    (function(m,e,t,r,i,k,a){
        m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
        m[i].l=1*new Date();
        for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
        k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)
    })(window, document,'script','https://mc.yandex.ru/metrika/tag.js?id=114351392', 'ym');

    ym(114351392, 'init', {ssr:true, webvisor:true, clickmap:true, ecommerce:"dataLayer", referrer: document.referrer, url: location.href, accurateTrackBounce:true, trackLinks:true});
</script>
<noscript><div><img src="https://mc.yandex.ru/watch/114351392" style="position:absolute; left:-9999px;" alt="" /></div></noscript>
<!-- /Yandex.Metrika counter -->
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
${NAV('../')}
<main style="max-width:1100px;margin:20px auto;padding:0 16px;">
    <nav class="breadcrumbs" aria-label="Навигация"><a href="../index.html">Главная</a> › <a href="../marketplace.html">Товары</a> › <a href="../spindle-changsheng.html">Шпиндели</a> › ${esc(s.model)}</nav>
    <h1>${esc(spindleTitle(s))}</h1>
    <div class="spindle-top">
        ${photoBlock(s)}
        <div class="spindle-buy">
            ${skuLine(s.sku)}
            <p>${esc(s.name)}</p>
            <div class="spindle-price">${priceText(s)}${s.price && s.priceUsd ? ` <span class="price-usd">/ ${s.priceUsd} $</span>` : ''}</div>
            <p>${esc(s.short)}</p>
            ${choicesOf(s) ? choicesBlockHtml(s, x => x) + '\n            ' : ''}<div class="spindle-actions">
                <button class="btn btn-primary"${choicesOf(s) ? ` data-sp-cart data-base-id="${esc(s.id)}" data-id="${esc(s.id)}" onclick="addChoiceToCart(this)"` : ` onclick="addToCart('${esc(s.id)}')"`}>${s.price ? 'В корзину' : 'Запросить цену (в корзину)'}</button>
                <a class="btn btn-secondary" href="mailto:stepmotoren@yandex.ru?subject=${mailSubj}">Задать вопрос</a>
                <a class="btn btn-secondary" href="../calculator.html?sku=${encodeURIComponent(s.sku)}#sovmestimost" title="Подобрать частотник к этому шпинделю">Проверить совместимость</a>
            </div>
            <p style="font-size:0.85rem;color:#666;">Цены и наличие уточняйте у менеджера: stepmotoren@yandex.ru</p>
        </div>
    </div>

${payBlock(s.sku, spindleTitle(s), s.price)}    <section class="section">
        <h2>Характеристики</h2>
        <table class="specs">
            ${specsRows(s, true)}
        </table>
    </section>

    <section class="section" id="opisanie">
        <h2>Описание</h2>
        ${description}
    </section>

    <section class="section" id="primenenie">
        <h2>Применение</h2>
        <ul>
          ${apps.map(a => `<li>${esc(a)}</li>`).join('\n          ')}
        </ul>
    </section>
${notes ? `
    <section class="section" id="dopolnitelno">
        <h2>Дополнительная информация</h2>
        <ul>
          ${notes}
        </ul>
    </section>
` : ''}${clarify ? `
    <section class="section" id="utochnyaetsya">
        <h2>Уточняется</h2>
        <p class="tbd">${clarify}. Напишите нам — сообщим актуальные данные.</p>
    </section>
` : ''}${spindleSectionsHtml(s)}${others ? `
    <section class="section">
        <h2>Другие шпиндели${/другие/i.test(s.brand) ? "" : ": " + esc(s.brand)}</h2>
        <ul>
          ${others}
        </ul>
    </section>
` : ''}
    <p><a href="../spindle-changsheng.html">← Все шпиндели</a> · <a href="../marketplace.html">Товары</a></p>
</main>
<footer>
    <p>© 2026 ЧПУ-склад • Все права защищены</p>
    <p>Поддержка: <a href="tel:+79619910176">+7 961 991 01 76</a> (WhatsApp) | <a href="mailto:stepmotoren@yandex.ru">stepmotoren@yandex.ru</a></p>
    <p><a href="../payment-nonresident.html">Оплата и доставка для нерезидентов</a></p>
    <p><a href="../vozvrat.html">Возврат</a></p>
    <p><a href="../obuchenie/">Обучение операторов ЧПУ</a></p>
</footer>
${hasGallery ? lightboxHtml(s) + '\n' : ''}${s.price > 0 ? PAY_SCRIPT : ''}<script>
${CART_JS}${choicesOf(s) ? '\n' + CHOICES_JS : ''}${hasGallery ? '\n' + GALLERY_JS : ''}
</script>
</body>
</html>
`;
}

function listCard(s) {
  const main = spindleMainPhoto(s);
  const img = main
    ? `<img src="${esc(main)}" alt="Шпиндель ${esc(s.model)}" loading="lazy">`
    : `<div class="no-photo">Фото уточняется</div>`;
  return `<div class="variant-card" id="${esc(s.id)}">
          <a href="spindles/${s.slug}.html">${img}</a>
          <div class="variant-title"><a href="spindles/${s.slug}.html">${esc(s.name)}</a></div>
          ${skuLine(s.sku)}
          <div class="variant-price">${priceText(s)}${s.price && s.priceUsd ? ` <span class="price-usd">/ ${s.priceUsd} $</span>` : ''}</div>
          <table class="specs-table">
            ${specsRows(s, false)}
          </table>
          <div class="variant-actions">
            <a class="btn btn-secondary" href="spindles/${s.slug}.html">Подробнее</a>
            <button class="btn btn-primary" onclick="addToCart('${esc(s.id)}')">${s.price ? 'В корзину' : 'Запросить цену'}</button>
          </div>
        </div>`;
}

// Разметка schema.org для списков: ItemList + BreadcrumbList
const ldScript = o => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
const crumbsLd = items => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) });
const itemListLd = (name, items) => ({ '@context': 'https://schema.org', '@type': 'ItemList', name, numberOfItems: items.length,
  itemListElement: items.map(([nm, url], i) => ({ '@type': 'ListItem', position: i + 1, name: nm, url })) });
const spindleItems = () => SPINDLES.map(s => [`${spindleTitle(s)} (арт. ${s.sku})`, `${SITE}/spindles/${s.slug}.html`]);

function listHtml() {
  const brands = [...new Set(SPINDLES.map(s => s.brand))];
  return ldScript(itemListLd('Шпиндели для ЧПУ', spindleItems())) + '\n    ' +
    ldScript(crumbsLd([['Главная', `${SITE}/`], ['Товары', `${SITE}/marketplace.html`], ['Шпиндели', `${SITE}/spindle-changsheng.html`]])) + '\n    ' +
    brands.map(b => `<h2 class="brand-title">${esc(b)}</h2>
    <div class="variant-list">
        ${SPINDLES.filter(s => s.brand === b).map(listCard).join('\n        ')}
    </div>`).join('\n    ');
}

function replaceBetween(text, start, end, inner, file) {
  const i = text.indexOf(start), j = text.indexOf(end);
  if (i < 0 || j < 0 || j < i) throw new Error(`Нет маркеров ${start} / ${end} в ${file}`);
  return text.slice(0, i + start.length) + '\n' + inner + '\n' + text.slice(j);
}


const MACHINE_SPEC_LABELS = [
  ['tableSize', 'Размер стола'],
  ['tableTravel', 'Перемещение стола (X/Y)'],
  ['tableTravelZ', 'Перемещение по оси Z'],
  ['spindleStroke', 'Ход шпинделя'],
  ['headTilt', 'Поворот шпиндельной головы'],
  ['maxSpindleToColumn', 'Макс. вылет шпинделя от колонны'],
  ['maxSpindleToTable', 'Макс. расстояние шпиндель — стол'],
  ['faceMilling', 'Фрезерование торцевой фрезой'],
  ['endMilling', 'Фрезерование концевой фрезой'],
  ['drillingCapacity', 'Макс. диаметр сверления'],
  ['tappingCapacity', 'Нарезание резьбы'],
  ['tSlots', 'Паз стола (T-образный)'],
  ['xTravel', 'Перемещение по оси X'],
  ['yTravel', 'Перемещение по оси Y'],
  ['zTravel', 'Перемещение по оси Z'],
  ['positioning', 'Точность позиционирования'],
  ['repeatability', 'Повторяемость'],
  ['maxLoad', 'Макс. нагрузка на стол'],
  ['capacity', 'Сечение заготовки'],
  ['throatDepth', 'Вылет (глубина пропила)'],
  ['bladeSize', 'Размер полотна'],
  ['bladeSpeed', 'Скорость полотна'],
  ['worktable', 'Рабочий стол'],
  ['tiltAngle', 'Угол наклона стола'],
  ['wheelSize', 'Размер шлифовального круга'],
  ['wheelSpeed', 'Скорость круга'],
  ['beltSize', 'Размер ленты'],
  ['beltSpeed', 'Скорость ленты'],
  ['maxGrinding', 'Макс. размер обработки'],
  ['maxGrindingLength', 'Макс. длина обработки'],
  ['columnDiameter', 'Диаметр колонны'],
  ['swingOverCrossSlide', 'Наибольший диаметр обработки над суппортом'],
  ['centerHeight', 'Высота центров'],
  ['topSlideTravel', 'Ход верхних салазок'],
  ['crossSlideTravel', 'Поперечный ход суппорта'],
  ['tailstockTaper', 'Конус пиноли задней бабки'],
  ['tailstockTravel', 'Ход пиноли задней бабки'],
  ['threadsMetric', 'Метрическая резьба'],
  ['threadsInch', 'Дюймовая резьба'],
  ['feedLongitudinal', 'Продольная подача'],
  ['feedCross', 'Поперечная подача'],
  ['bedWidth', 'Ширина станины'],
  ['weightNet', 'Масса нетто'],
  ['weightGross', 'Масса брутто'],
  ['workArea', 'Рабочее поле (XYZ)'],
  ['swingOverBed', 'Наибольший диаметр обработки над станиной'],
  ['centerDistance', 'Расстояние между центрами'],
  ['spindleBore', 'Диаметр отверстия шпинделя'],
  ['spindleTaper', 'Конус шпинделя'],
  ['spindlePower', 'Мощность шпинделя'],
  ['spindleSpeeds', 'Частота вращения шпинделя'],
  ['rpm', 'Максимальные обороты'],
  ['precision', 'Точность'],
  ['feedRate', 'Скорость перемещения'],
  ['cooling', 'Охлаждение шпинделя'],
  ['drive', 'Привод осей'],
  ['rails', 'Направляющие'],
  ['control', 'Управление'],
  ['software', 'Программное обеспечение'],
  ['materials', 'Обрабатываемые материалы'],
  ['power', 'Питание'],
  ['machineDims', 'Габариты станка (Д×Ш×В)'],
  ['weightPacked', 'Вес с упаковкой'],
  ['packageDims', 'Габариты упаковки (Д×Ш×В)']
];

function machineDetailPage(m) {
  const html = baseMachineDetailPage(m);
  const seo = require('./desktop-cnc-seo.js');
  return seo.is4060(m) ? seo.apply4060(html, m) : html;
}

function baseMachineDetailPage(m) {
  return cardPage(m, {
    dir: 'machines', srcNote: 'data/catalog.js → MACHINES',
    specRows: MACHINE_SPEC_LABELS
      .map(([key, label]) => m.specs && m.specs[key] ? `<tr><th>${label}</th><td>${esc(m.specs[key])}</td></tr>` : '')
      .filter(Boolean).join('\n            ')
  });
}

// SEO-поля простой позиции живут в content/catalog/*.json и не копируются в data/catalog.js,
// чтобы правка двух карточек не меняла хэш catalog.js и метки ?v= на остальных страницах.
let CATALOG_CONTENT = null;
function catalogContent(sku) {
  if (!CATALOG_CONTENT) {
    CATALOG_CONTENT = new Map();
    const dir = path.join(ROOT, 'content', 'catalog');
    if (fs.existsSync(dir)) {
      for (const f of fs.readdirSync(dir)) {
        if (!f.endsWith('.json')) continue;
        try {
          const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
          if (d && d.sku) CATALOG_CONTENT.set(String(d.sku), d);
        } catch (e) { /* битый файл отсеет sync-content.js */ }
      }
    }
  }
  return CATALOG_CONTENT.get(String(sku)) || null;
}
function withCatalogSeo(c) {
  const src = catalogContent(c.sku);
  const item = Object.assign({}, c, { short: c.desc || c.title });
  if (!src) return item;
  if (src.seoTitle) item.seoTitle = String(src.seoTitle).trim();
  if (src.seoDescription) item.seoDescription = String(src.seoDescription).trim();
  if (src.h1) item.h1 = String(src.h1).trim();
  if (Array.isArray(src.description) && src.description.length) item.description = src.description.map(String);
  if (Array.isArray(src.specList) && src.specList.length) item.specList = src.specList.map(String);
  if (Array.isArray(src.relatedLinks) && src.relatedLinks.length) item.relatedLinks = src.relatedLinks;
  return item;
}

function catalogDetailPage(c) {
  const catName = PRODUCT_CATS[c.cat] || c.cat;
  return cardPage(withCatalogSeo(c), {
    dir: 'catalog', srcNote: 'data/catalog.js → CATALOG',
    catName, catHref: `../marketplace.html?cat=${c.cat}`,
    specRows: [['Артикул', c.sku], ['Категория', catName]]
      .filter(r => r[1]).map(([l, v]) => `<tr><th>${esc(l)}</th><td>${esc(v)}</td></tr>`).join('\n            ')
  });
}

function productDetailPage(p) {
  return cardPage(Object.assign({}, p, { link: `products/${p.slug}.html` }), {
    dir: 'products', srcNote: 'data/products.js → PRODUCTS',
    catName: PRODUCT_CATS[p.cat], catHref: `../marketplace.html?cat=${p.cat}`,
    specRows: [['Артикул', p.sku], ...(p.specs || [])]
      .map(([label, v]) => `<tr><th>${esc(label)}</th><td>${esc(v)}</td></tr>`).join('\n            ')
  });
}

const gPhotosFirst = m => (Array.isArray(m.photos) && m.photos[0]) || '';

function variantPickerHtml(m, variants, defVar) {
  const hasLen = variants.some(v => v.len);
  const WH = [['wired', 'Проводной маховик'], ['wireless', 'Беспроводной маховик'], ['none', 'Без маховика']];
  const TF = [['tf32', 'Карта памяти TF 32 ГБ'], ['none', 'Без карты TF']];
  const LEN = [['short', 'Короткий контроллер'], ['long', 'Длинный контроллер']];
  const used = (key, options) => options.filter(([val]) => variants.some(v => v[key] === val));
  const sel = (name, label, options, current) => {
    const opts = options.map(([val, lab]) => `<option value="${esc(val)}"${val === current ? ' selected' : ''}>${esc(lab)}</option>`).join('');
    return `<label for="${esc(name)}">${esc(label)}</label><select id="${esc(name)}" name="${esc(name)}">${opts}</select>`;
  };
  const cur = defVar || variants[0];
  const parts = [
    sel('v-wh', 'Маховик', used('wh', WH), cur.wh),
    sel('v-tf', 'Карта памяти', used('tf', TF), cur.tf)
  ];
  if (hasLen) {
    parts.push(sel('v-len', 'Длина контроллера', used('len', LEN), cur.len));
    parts.push('<p class="price-range">Длинный контроллер нужен, если требуются раздельные сигналы «дом» по осям, управление магазином инструментов без IO-модуля или подключение пульта одним кабелем.</p>');
  }
  return `<div class="variant-picker" data-variant-picker data-sku="${esc(m.sku)}" data-parent-title="${esc(m.title)}" data-parent-id="${esc(m.id)}" data-variants="${esc(JSON.stringify(variants))}">${parts.join('')}</div>`;
}

function relatedProductsHtml(m) {
  if (!/ps070z301/i.test(m.id) && !/ps070z301/i.test(m.slug || '')) return '';
  const others = PRODUCTS.filter(p => p.id !== m.id && (/ps070z301/i.test(p.id) || /ps070z301/i.test(p.slug || '')));
  if (!others.length) return '';
  const items = others.map(p => {
    const prices = Array.isArray(p.variants) && p.variants.length ? p.variants.map(v => v.price) : [p.price];
    const min = Math.min(...prices), max = Math.max(...prices);
    const price = min !== max ? `от ${fmtRub(min).replace(' ₽', '')} до ${fmtRub(max)}` : fmtRub(p.price);
    return `<li><a href="${esc(p.slug)}.html">${esc(p.title)}</a>, ${price}</li>`;
  }).join('');
  return `<div class="section related-products"><h2>${/rtcp|aktivacii-rtcp/i.test(m.id) ? "Контроллеры PS070Z301" : "Другие экраны этой модели и активация RTCP"}</h2><ul>${items}</ul></div>\n    `;
}

// Дополнительные разделы карточки товара (поля sections, faq, family, seeAlso в content/products/*.json):
// описание применения, комплектация, безопасность и т.п. Для обычных карточек (без этих полей) ничего не добавляется.
const CARD_EXTRA_CSS = `        .req-note { font-size: 0.9rem; color: #475569; margin: 4px 0 10px; }
        .section h2 { margin-top: 0; }
        .section ul, .section ol { padding-left: 22px; }
        .section li { margin: 6px 0; }
        .faq details { border: 1px solid #dde; border-radius: 8px; margin: 8px 0; padding: 10px 14px; background: #fff; }
        .faq summary { font-weight: 600; cursor: pointer; }
        .faq details p { margin: 10px 0 4px; }
`;
const CARD_VIDEO_CSS = `        .card-video video { width: 100%; max-width: 880px; display: block; border-radius: 10px; background: #000; }
        .card-video .video-note { font-size: 0.9rem; color: #475569; margin: 8px 0 0; }
`;
function cardVideoHtml(m) {
  if (!m.video) return '';
  const src = photoSrc(m.video, '../');
  const poster = m.videoPoster ? ` poster="${esc(photoSrc(m.videoPoster, '../'))}"` : '';
  return `<div class="section card-video">
        <h2>Видео работы</h2>
        <video controls preload="none" playsinline${poster}>
            <source src="${esc(src)}" type="video/mp4">
            <a href="${esc(src)}">Скачать видео (MP4)</a>
        </video>
        ${m.videoNote ? `<p class="video-note">${esc(m.videoNote)}</p>` : ''}
    </div>`;
}
function cardExtraHtml(m) {
  const out = [];
  for (const sec of (m.sections || [])) {
    const parts = [`<h2>${esc(sec.title)}</h2>`];
    for (const t of (sec.paragraphs || [])) parts.push(`<p>${esc(t)}</p>`);
    if (sec.items && sec.items.length) {
      parts.push('<ul>\n' + sec.items.map(it => `            <li>${it.lead ? `<strong>${esc(it.lead)}</strong> ` : ''}${esc(it.text)}</li>`).join('\n') + '\n        </ul>');
    }
    if (sec.table && sec.table.length) {
      parts.push('<table class="specs">\n            ' + sec.table.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('\n            ') + '\n        </table>');
    }
    out.push(`<div class="section"${sec.id ? ` id="${esc(sec.id)}"` : ''}>\n        ${parts.join('\n        ')}\n    </div>`);
  }
  if (Array.isArray(m.faq) && m.faq.length) {
    out.push(`<div class="section" id="voprosy">\n        <h2>Частые вопросы</h2>\n        <div class="faq">\n${m.faq.map(([q, a]) => `            <details>\n                <summary>${esc(q)}</summary>\n                <p>${esc(a)}</p>\n            </details>`).join('\n')}\n        </div>\n    </div>`);
  }
  if (m.family) {
    const others = PRODUCTS.filter(p => p.id !== m.id && p.family === m.family);
    if (others.length) out.push(`<div class="section" id="drugie-modeli">\n        <h2>${esc(m.familyTitle || 'Другие модели серии')}</h2>\n        <ul>\n${others.map(p => `            <li><a href="${esc(p.slug)}.html">${esc(p.title)}</a> — ${esc(p.short)}</li>`).join('\n')}\n        </ul>\n    </div>`);
  }
  if (Array.isArray(m.seeAlso) && m.seeAlso.length) {
    // Ссылки из products/ на внутренние страницы идут через ../, внешние (https://…) — как есть.
    const seeAlsoHref = h => /^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|#)/i.test(h) ? h : `../${h}`;
    out.push(`<div class="section" id="sm-takzhe">\n        <h2>Читайте также</h2>\n        <ul>\n${m.seeAlso.map(l => `            <li><a href="${esc(seeAlsoHref(l.href))}">${esc(l.title)}</a></li>`).join('\n')}\n        </ul>\n    </div>`);
  }
  return out.length ? out.join('\n    ') + '\n    ' : '';
}

// --- модификации без своей цены (пилот 30103): кнопки-опции, количество, избранное ---
const optionsOf = m => (m.options && Array.isArray(m.options.groups) && m.options.groups.length ? m.options : null);
// все существующие модификации товара: комбинации групп (ключ есть в options.prices) + подмножества дополнений
const optPrices = m => optionCombos(m).map(c => c.price);
function optionCombos(m) {
  const o = optionsOf(m);
  if (!o) return [];
  let combos = [{ ids: [], labels: [], first: null }];
  for (const g of o.groups) {
    const next = [];
    for (const c of combos) for (const v of g.values) next.push({ ids: [...c.ids, v.id], labels: [...c.labels, v.summary || (g.name.toLowerCase() + ' ' + v.label.toLowerCase())], first: c.first || v.id });
    combos = next;
  }
  const prices = o.prices || {};
  const extras = Array.isArray(o.extras) ? o.extras : [];
  const out = [];
  for (const c of combos) {
    const key = c.ids.join('-');
    if (o.prices && !(prices[key] > 0)) continue;
    const base = o.prices ? prices[key] : m.price;
    const avail = extras.filter(x => !Array.isArray(x.only) || x.only.includes(c.first));
    const n = avail.length;
    for (let mask = 0; mask < (1 << n); mask++) {
      const ids = [...c.ids], labels = [...c.labels];
      let price = base;
      avail.forEach((x, i) => { if (mask & (1 << i)) { ids.push(x.id); labels.push(x.summary || ('+ ' + x.label.toLowerCase())); price += x.price || 0; } });
      out.push({ id: `${m.id}--${ids.join('-')}`, title: `${m.title}: ${labels.join(', ')}`, price });
    }
  }
  return out;
}
const OPTIONS_CSS = `
        .tb-layout .machine-top { display: grid; grid-template-columns: minmax(0, 460px) minmax(0, 1fr); gap: 28px; align-items: start; background: #fff; border-radius: 16px; padding: 20px; box-shadow: 0 2px 12px rgba(0,0,0,0.06); }
        .tb-layout .machine-photo { flex: none; background: #f8f9fa; }
        .tb-gallery { display: flex; flex-direction: column; gap: 10px; }
        .tb-gallery .tb-thumbs { display: flex; gap: 8px; flex-wrap: wrap; }
        .tb-gallery .tb-thumb { width: 64px; height: 64px; padding: 2px; border: 2px solid #e5e7eb; border-radius: 8px; background: #fff; cursor: pointer; }
        .tb-gallery .tb-thumb.is-active { border-color: #ff6a00; }
        .tb-gallery .tb-thumb img { width: 100%; height: 100%; object-fit: contain; }
        .tb-title { font-size: 1.45rem; line-height: 1.3; margin: 0 0 8px; }
        .tb-short { color: #555; margin: 0 0 10px; font-size: 0.95rem; }
        .tb-pricebox { background: #fff7f0; border-radius: 10px; padding: 10px 14px; margin: 8px 0 14px; }
        .tb-pricebox .machine-price { color: #e65100; margin: 0; }
        .tb-price-note { font-size: 0.85rem; color: #666; margin-top: 2px; }
        .tb-selected { margin-top: 6px; font-size: 0.95rem; color: #222; }
        .tb-selected b { font-weight: 600; }
        .opt-group { display: grid; grid-template-columns: 130px 1fr; gap: 8px 12px; margin: 10px 0; align-items: start; }
        .opt-name { color: #666; font-size: 0.92rem; padding-top: 8px; }
        .opt-values { display: flex; flex-wrap: wrap; gap: 8px; }
        .opt-chip { border: 1px solid #d0d5dd; background: #fff; border-radius: 6px; padding: 7px 14px; font: inherit; font-size: 0.92rem; cursor: pointer; color: #222; transition: border-color .15s, color .15s; }
        .opt-chip:hover { border-color: #ff6a00; }
        .opt-chip.is-off { opacity: .45; cursor: not-allowed; text-decoration: line-through; }
        .opt-chip.is-off:hover { border-color: #d0d5dd; }
        .opt-alone { color: #999; font-size: .78rem; white-space: nowrap; }
        .opt-extra-note { grid-column: 2; margin: 6px 0 0; font-size: .82rem; color: #777; line-height: 1.35; }
        @media (max-width: 820px) { .opt-extra-note { grid-column: 1; } }
        .opt-plus { color: #888; font-size: .82rem; margin-left: 4px; }
        .opt-chip.is-active .opt-plus { color: #e65100; }
        .opt-chip.is-active { border-color: #ff6a00; color: #e65100; box-shadow: inset 0 0 0 1px #ff6a00; background: #fffaf5; }
        .opt-chip img { width: 28px; height: 28px; object-fit: contain; vertical-align: middle; margin-right: 6px; }
        .opt-group.needs .opt-chip { border-color: #dc3545; }
        .qty-row { display: grid; grid-template-columns: 130px 1fr; gap: 8px 12px; align-items: center; margin: 12px 0; }
        .qty-stepper { display: inline-flex; border: 1px solid #d0d5dd; border-radius: 6px; overflow: hidden; width: max-content; }
        .qty-stepper button { width: 36px; height: 36px; border: none; background: #f6f7f9; font-size: 1.1rem; cursor: pointer; }
        .qty-stepper input { width: 52px; height: 36px; border: none; border-left: 1px solid #d0d5dd; border-right: 1px solid #d0d5dd; text-align: center; font: inherit; }
        .tb-actions { display: flex; gap: 10px; flex-wrap: wrap; margin: 14px 0 6px; }
        .tb-actions .btn { padding: 12px 22px; border-radius: 8px; font-size: 1rem; cursor: pointer; border: none; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; }
        .tb-buy { background: linear-gradient(90deg, #ff9000, #ff5000); color: #fff; font-weight: 600; }
        .tb-cart { background: #fff1e6; color: #e65100; border: 1px solid #ffb37a !important; font-weight: 600; }
        .tb-fav { background: #fff; color: #444; border: 1px solid #d0d5dd !important; }
        .tb-fav.is-active { color: #e11d48; border-color: #fda4af !important; }
        .tb-fav .heart { font-size: 1.1rem; line-height: 1; }
        .tb-favlink { align-self: center; font-size: 0.88rem; color: #666; text-decoration: none; margin-left: 4px; }
        .tb-hint { min-height: 1.2em; color: #dc3545; font-size: 0.92rem; margin: 4px 0 8px; }
        .tb-ok { color: #15803d; }
        @media (max-width: 820px) {
          .tb-layout .machine-top { grid-template-columns: 1fr; padding: 14px; gap: 16px; }
          .opt-group, .qty-row { grid-template-columns: 1fr; gap: 6px; }
          .opt-name { padding-top: 0; }
          .tb-actions .btn { flex: 1 1 140px; justify-content: center; }
        }
`;
function optionsBlockHtml(m) {
  const o = optionsOf(m);
  const groups = o.groups.map(g => `<div class="opt-group" data-opt-group="${esc(g.key)}" role="group" aria-label="${esc(g.name)}">
                <div class="opt-name">${esc(g.name)}</div>
                <div class="opt-values">${g.values.map(v => `<button type="button" class="opt-chip" data-opt-value="${esc(v.id)}" aria-pressed="false">${v.img ? `<img src="${esc(v.img)}" alt="${esc(v.label)}">` : ''}${esc(v.label)}</button>`).join('')}</div>
            </div>`).join('\n            ');
  const extras = (o.extras || []).length ? `<div class="opt-group" data-opt-extras>
                <div class="opt-name">Дополнительно</div>
                <div class="opt-values">${o.extras.map(x => `<button type="button" class="opt-chip" data-opt-extra="${esc(x.id)}" aria-pressed="false">+ ${esc(x.label)}${x.price ? ` <span class="opt-plus">+${fmtRubNb(x.price)}${x.priceAlone && x.priceAlone > x.price ? ` <span class="opt-alone">(отдельно ${fmtRubNb(x.priceAlone)})</span>` : ''}</span>` : ''}</button>`).join('')}</div>
                <p class="opt-extra-note">Цена дополнений — при заказе вместе с товаром. При заказе отдельно — дороже.</p>
            </div>` : '';
  return `<div class="tb-options" data-options data-base-id="${esc(m.id)}" data-sku="${esc(m.sku)}" data-title="${esc(m.title)}" data-price="${esc(m.price)}" data-img="${esc(m.img || '')}" data-url="products/${esc(m.slug)}.html" data-groups="${esc(JSON.stringify(o.groups.map(g => ({ key: g.key, name: g.name, values: g.values }))))}" data-extras="${esc(JSON.stringify(o.extras || []))}" data-prices="${esc(JSON.stringify(o.prices || null))}">
            ${groups}
            ${extras}
            <div class="qty-row"><div class="opt-name">Количество</div>
                <div class="qty-stepper"><button type="button" data-qty-minus aria-label="Меньше">−</button><input type="number" min="1" max="999" value="1" inputmode="numeric" data-qty aria-label="Количество"><button type="button" data-qty-plus aria-label="Больше">+</button></div>
            </div>
        </div>`;
}
const OPTIONS_JS = `function cncInitOptions() {
  var root = document.querySelector('[data-options]');
  if (!root) return;
  var groups = JSON.parse(root.getAttribute('data-groups') || '[]');
  var extras = JSON.parse(root.getAttribute('data-extras') || '[]');
  var baseId = root.getAttribute('data-base-id'), title = root.getAttribute('data-title'), sku = root.getAttribute('data-sku');
  var price = parseFloat(root.getAttribute('data-price'));
  var prices = JSON.parse(root.getAttribute('data-prices') || 'null');
  var priceEl = document.querySelector('[data-opt-price]');
  function fmtP(n) { return Number(n).toLocaleString('ru-RU').replace(/[ \u00a0]/g, '\u00a0') + '\u00a0₽'; }
  function comboKey() { return groups.map(function (g) { return sel[g.key] ? sel[g.key].id : null; }); }
  // есть ли модификация, где группа gi имеет значение vid, совместимая с уже выбранными в других группах
  function possible(gi, vid) {
    if (!prices) return true;
    return Object.keys(prices).some(function (k) {
      var ids = k.split('-');
      if (ids[gi] !== vid) return false;
      for (var j = 0; j < groups.length; j++) if (j !== gi && sel[groups[j].key] && ids[j] !== sel[groups[j].key].id) return false;
      return true;
    });
  }
  function extraAllowed(x) { return !x.only || !sel[groups[0].key] || x.only.indexOf(sel[groups[0].key].id) >= 0; }
  function curPrice() {
    if (!prices || missing().length) return null;
    var k = comboKey().join('-');
    if (!(prices[k] > 0)) return null;
    var p = prices[k];
    extras.forEach(function (x) { if (extra[x.id] && extraAllowed(x)) p += x.price || 0; });
    return p;
  }
  function refreshChips() {
    root.querySelectorAll('[data-opt-group]').forEach(function (grp) {
      var key = grp.getAttribute('data-opt-group'), gi = -1;
      groups.forEach(function (g, i) { if (g.key === key) gi = i; });
      grp.querySelectorAll('.opt-chip').forEach(function (c) {
        var ok = possible(gi, c.getAttribute('data-opt-value'));
        c.classList.toggle('is-off', !ok);
        c.disabled = !ok;
      });
    });
    extras.forEach(function (x) {
      var c = root.querySelector('[data-opt-extra="' + x.id + '"]');
      if (!c) return;
      var ok = extraAllowed(x);
      if (!ok && extra[x.id]) { extra[x.id] = false; c.classList.remove('is-active'); c.setAttribute('aria-pressed', 'false'); }
      c.hidden = !ok;
    });
    var ex = root.querySelector('[data-opt-extras]');
    if (ex) ex.hidden = !extras.some(function (x) { return extraAllowed(x); });
  }
  var sel = {}, extra = {};
  var selEl = document.querySelector('[data-selected]');
  var hint = document.querySelector('[data-opt-hint]');
  var qtyEl = root.querySelector('[data-qty]');
  function qty() { var q = parseInt(qtyEl.value, 10); if (!(q >= 1)) q = 1; if (q > 999) q = 999; qtyEl.value = q; return q; }
  function missing() { return groups.filter(function (g) { return !sel[g.key]; }); }
  function summary() {
    var parts = [];
    groups.forEach(function (g) { if (sel[g.key]) parts.push(sel[g.key].summary || (g.name.toLowerCase() + ' ' + sel[g.key].label.toLowerCase())); });
    extras.forEach(function (x) { if (extra[x.id]) parts.push(x.summary || ('+ ' + x.label.toLowerCase())); });
    return parts;
  }
  function cartId() {
    var ids = groups.map(function (g) { return sel[g.key].id; });
    extras.forEach(function (x) { if (extra[x.id]) ids.push(x.id); });
    return baseId + '--' + ids.join('-');
  }
  function fullTitle() { var s = summary(); return s.length ? title + ': ' + s.join(', ') : title; }
  function render() {
    var parts = summary();
    refreshChips();
    var cp = curPrice();
    if (priceEl) priceEl.textContent = cp ? fmtP(cp) : priceEl.getAttribute('data-from');
    if (selEl) selEl.innerHTML = parts.length ? 'Выбрано: <b>' + parts.join(', ').replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</b>' + (cp ? ' — ' + fmtP(cp) : '') : 'Выберите модификацию';
    var pay = document.querySelector('section[data-pay]:not([data-pay="cart"])');
    if (pay && !missing().length) {
      pay.setAttribute('data-title', fullTitle());
      if (cp) pay.setAttribute('data-price', String(cp));
      if (window.CncPay && typeof CncPay.refresh === 'function') CncPay.refresh(pay);
      var q = pay.querySelector('#pay-qty'); if (q) { q.value = qty(); q.dispatchEvent(new Event('input')); }
    }
  }
  root.addEventListener('click', function (e) {
    var b = e.target.closest('.opt-chip');
    if (b) {
      var gx = b.getAttribute('data-opt-extra');
      if (gx) { extra[gx] = !extra[gx]; b.classList.toggle('is-active', !!extra[gx]); b.setAttribute('aria-pressed', extra[gx] ? 'true' : 'false'); }
      else {
        var grp = b.closest('[data-opt-group]'), key = grp.getAttribute('data-opt-group');
        var g = groups.filter(function (x) { return x.key === key; })[0];
        var v = g.values.filter(function (x) { return x.id === b.getAttribute('data-opt-value'); })[0];
        var off = sel[key] && sel[key].id === v.id;
        sel[key] = off ? null : v;
        grp.classList.remove('needs');
        grp.querySelectorAll('.opt-chip').forEach(function (c) { var on = !off && c === b; c.classList.toggle('is-active', on); c.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      }
      if (hint) { hint.textContent = ''; hint.className = 'tb-hint'; }
      render();
      return;
    }
    if (e.target.closest('[data-qty-minus]')) { qtyEl.value = Math.max(1, qty() - 1); render(); }
    if (e.target.closest('[data-qty-plus]')) { qtyEl.value = Math.min(999, qty() + 1); render(); }
  });
  qtyEl.addEventListener('change', function () { qty(); render(); });
  function check() {
    var miss = missing();
    root.querySelectorAll('[data-opt-group]').forEach(function (grp) { grp.classList.toggle('needs', miss.some(function (g) { return g.key === grp.getAttribute('data-opt-group'); })); });
    if (!miss.length && prices && !(prices[comboKey().join('-')] > 0)) {
      if (hint) { hint.className = 'tb-hint'; hint.textContent = 'Такой модификации нет — выберите другой вариант'; }
      return false;
    }
    if (miss.length) {
      if (hint) { hint.className = 'tb-hint'; hint.textContent = 'Выберите: ' + miss.map(function (g) { return g.name; }).join(', '); }
      var first = root.querySelector('[data-opt-group="' + miss[0].key + '"]'); if (first && first.scrollIntoView) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return false;
    }
    return true;
  }
  function add(n) {
    var cart = JSON.parse(localStorage.getItem('cncCart') || '{}');
    var id = cartId();
    cart[id] = (cart[id] || 0) + n;
    localStorage.setItem('cncCart', JSON.stringify(cart));
    if (typeof updateCartBadge === 'function') updateCartBadge();
  }
  var cartBtn = document.querySelector('[data-opt-cart]');
  if (cartBtn) cartBtn.addEventListener('click', function () {
    if (!check()) return;
    add(qty());
    if (hint) { hint.className = 'tb-hint tb-ok'; hint.innerHTML = 'Добавлено в корзину: ' + fullTitle().replace(/</g, '&lt;') + ', ' + qty() + ' шт. <a href="../cart.html">Перейти в корзину</a>'; }
  });
  var buyBtn = document.querySelector('[data-opt-buy]');
  if (buyBtn) buyBtn.addEventListener('click', function () {
    if (!check()) return;
    add(qty());
    location.href = '../cart.html#oplata';
  });
  var favBtn = document.querySelector('[data-opt-fav]');
  function favs() { try { return JSON.parse(localStorage.getItem('cncFav') || '[]'); } catch (e) { return []; } }
  function favKey() { return missing().length ? baseId : cartId(); }
  function favRender() {
    if (!favBtn) return;
    var k = favKey(), on = favs().some(function (f) { return f.key === k; });
    favBtn.classList.toggle('is-active', on);
    favBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    favBtn.querySelector('.fav-text').textContent = on ? 'В избранном' : 'В избранное';
    favBtn.querySelector('.heart').textContent = on ? '♥' : '♡';
  }
  if (favBtn) favBtn.addEventListener('click', function () {
    var list = favs(), k = favKey(), i = -1;
    list.forEach(function (f, j) { if (f.key === k) i = j; });
    if (i >= 0) list.splice(i, 1);
    else list.push({ key: k, id: baseId, sku: sku, title: missing().length ? title : fullTitle(), price: curPrice() || price, img: root.getAttribute('data-img'), url: root.getAttribute('data-url') });
    localStorage.setItem('cncFav', JSON.stringify(list));
    favRender();
  });
  root.addEventListener('click', function () { setTimeout(favRender, 0); });
  favRender();
  render();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', cncInitOptions);
else cncInitOptions();
`;

const isAubo = m => /AUBO/i.test(String((m && (m.brand || m.title || m.id)) || ''));
const isEduMachine = m => m && (m.id === 'cnc-3040' || m.id === 'cnc-4060' || m.slug === 'cnc-3040' || m.slug === 'cnc-4060');
const KP_SLUGS = new Set([
  'tokarno-vintorezniy-stanok-ctmach-ct2050',
  'tselnometallicheskiy-portalnyy-frezernyy-stanok-s-chpu-450-640-mm',
  'tselnometallicheskiy-portalnyy-frezernyy-stanok-s-chpu-1000-500-mm',
  'lazernyy-stanok-s-chpu-1200-900-mm-diod-40-vt'
]);

// Offer для Product JSON-LD.
// Google Rich Results требуют price у Offer; для merchant listing цена должна быть больше нуля.
// Если в каталоге есть реальная цена — ставим её. Если «цена по запросу» и числовой цены нет,
// свойство offers у Product не выводим: Offer без price Google считает ошибкой, 0 и выдуманную сумму не подставляем.
function productOfferLd(item, url, extra) {
  extra = extra || {};
  const onReq = !!item.priceOnRequest && !(item.price > 0);
  if (extra.type === 'AggregateOffer') {
    if (!(extra.lowPrice > 0)) return undefined;
    return {
      '@type': 'AggregateOffer',
      url,
      priceCurrency: 'RUB',
      availability: 'https://schema.org/InStock',
      lowPrice: extra.lowPrice,
      highPrice: extra.highPrice,
      offerCount: extra.offerCount
    };
  }
  const price = extra.price > 0 ? extra.price : item.price;
  if (onReq || !(price > 0)) return undefined;
  return {
    '@type': 'Offer',
    url,
    priceCurrency: 'RUB',
    availability: 'https://schema.org/InStock',
    price
  };
}

function cardSeo(m, opt, onReq, minPrice, maxPrice, variants) {
  if (m.seoTitle && m.seoDescription) return { title: m.seoTitle, desc: m.seoDescription };
  const priceNow = variants && minPrice !== maxPrice ? minPrice : (m.price || minPrice);
  const priceLabel = priceNow > 0 ? fmtRub(priceNow) : '';
  // Для станков сохраняем хвост в скобках: «(исполнение 2)», «(Siemens)», «(20″)» отличают карточки с иначе одинаковым title.
  const shortTitle = opt.dir === 'machines'
    ? String(m.title || '').trim()
    : String(m.title || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
  if (isAubo(m) || m.cat === 'robots' || m.cat === 'robocells') {
    return {
      title: `${shortTitle} — КП, 44-ФЗ | ЧПУ-склад`,
      desc: `${shortTitle} (арт. ${m.sku}). Цена по запросу, КП и счёт. Поставка по 44-ФЗ и 223-ФЗ, доставка по РФ.`
    };
  }
  if (isEduMachine(m)) {
    const under300 = priceNow > 0 && priceNow <= 300000;
    const b2gTitle = under300 ? ', закупка до 300 000 ₽ без ограничений ПП 1875' : ', 44-ФЗ';
    const b2gDesc = under300 ? ' Закупка до 300 000 ₽ без ограничений ПП 1875.' : '';
    return {
      title: `${m.title} — ${priceLabel}${b2gTitle} | ЧПУ-склад`,
      desc: `${m.title} (арт. ${m.sku}): ${m.short}. Цена ${priceLabel}.${b2gDesc} КП для школ и колледжей, доставка по РФ.`
    };
  }
  if (KP_SLUGS.has(m.slug)) {
    const kpTitle = {
      'tokarno-vintorezniy-stanok-ctmach-ct2050': 'CTMACH CT2050 — токарный станок',
      'tselnometallicheskiy-portalnyy-frezernyy-stanok-s-chpu-450-640-mm': 'Фрезер ЧПУ 450×640 мм',
      'tselnometallicheskiy-portalnyy-frezernyy-stanok-s-chpu-1000-500-mm': 'Фрезер ЧПУ 1000×500 мм',
      'lazernyy-stanok-s-chpu-1200-900-mm-diod-40-vt': 'Лазер ЧПУ 1200×900 мм, 40 Вт'
    }[m.slug] || shortTitle;
    return {
      title: onReq ? `${kpTitle} — КП | ЧПУ-склад` : `${kpTitle} — ${priceLabel}, КП | ЧПУ-склад`,
      desc: onReq
        ? `${m.title} (арт. ${m.sku}). Цена по запросу. Коммерческое предложение, 44-ФЗ и 223-ФЗ, доставка по РФ.`
        : `${m.title} (арт. ${m.sku}). Цена ${priceLabel}. Коммерческое предложение, 44-ФЗ и 223-ФЗ, доставка по РФ.`
    };
  }
  if (opt.dir === 'machines') {
    return {
      title: onReq ? `${shortTitle} — КП и счёт | ЧПУ-склад` : `${shortTitle} — цена ${priceLabel} | ЧПУ-склад`,
      desc: `${m.title} (арт. ${m.sku}): ${m.short}. ${onReq ? 'Цена по запросу, КП и счёт.' : 'Цена ' + priceLabel + '.'} Доставка по РФ — ЧПУ-склад.`
    };
  }
  const title = onReq ? `${m.title} — характеристики, комплектация, КП | ЧПУ-склад` : `${m.title} — характеристики и цена | ЧПУ-склад`;
  const pricePhrase = onReq ? 'Цена по запросу, коммерческое предложение и счёт в течение рабочего дня'
    : variants && minPrice !== maxPrice
    ? `Цена от ${fmtRub(minPrice).replace(' ₽', '')} до ${fmtRub(maxPrice)}`
    : `Цена ${fmtRub(m.price)}`;
  const desc = onReq
    ? `${m.title} (арт. ${m.sku}): ${m.short}. ${pricePhrase}. ЧПУ-склад.`
    : `${m.title} (арт. ${m.sku}): ${m.short}. ${pricePhrase}. Характеристики, фото — ЧПУ-склад.`;
  return { title, desc };
}

function b2gMachineNote(m, opt) {
  if (!opt || opt.dir !== 'machines') return '';
  const price = Number(m && m.price);
  if (!(price > 0 && price <= 300000)) return '';
  return `<p class="b2g-note">Для госзаказчиков (44-ФЗ / 223-ФЗ): стоимость до 300 000 ₽ соответствует условиям п. 5 ПП РФ № 1875 — <a href="../equipment/zakupka-do-300-tys-pp-1875.html">памятка по оформлению</a>.</p>`;
}

function cardRelatedHtml(m, opt) {
  if (Array.isArray(m.relatedLinks) && m.relatedLinks.length) {
    const href = h => /^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|#|\.\.\/)/i.test(h) ? h : `../${h}`;
    return `    <p class="card-related" style="margin:16px 0 0;">${m.relatedLinks.map(l => `<a href="${esc(href(l.href))}">${esc(l.text)}</a>`).join(' · ')}</p>\n`;
  }
  const links = [];
  if (opt.dir === 'machines' || isAubo(m) || m.cat === 'robots' || m.cat === 'robocells') {
    links.push('<a href="../equipment/goszakupki.html">Поставка по 44-ФЗ и 223-ФЗ</a>');
    links.push('<a href="../calculator.html">Калькуляторы ЧПУ</a>');
  }
  if (opt.dir === 'machines') links.push('<a href="../marketplace.html?cat=machines">Все станки</a>');
  if (isEduMachine(m)) links.push('<a href="../obuchenie/operator-frezernogo-stanka-mach3.html">Обучение работе на фрезерном станке с ЧПУ</a>');
  if (isAubo(m) || m.cat === 'robots') {
    links.push('<a href="../equipment/roboty-aubo.html">Роботы AUBO</a>');
    links.push('<a href="../marketplace.html?cat=robots">Категория роботов</a>');
  }
  if (m.cat === 'robocells') links.push('<a href="../marketplace.html?cat=robocells">Ячейки и решения</a>');
  if (!links.length) return '';
  return `    <p class="card-related" style="margin:16px 0 0;">${links.join(' · ')}</p>\n`;
}

function cardPage(m, opt) {
  const url = `${SITE}/${opt.dir}/${m.slug}.html`;
  const variants = Array.isArray(m.variants) && m.variants.length ? m.variants : null;
  const defVar = defaultVariant(variants);
  const minPrice = variants ? Math.min(...variants.map(v => v.price)) : m.price;
  const maxPrice = variants ? Math.max(...variants.map(v => v.price)) : m.price;
  const payTitle = defVar ? `${m.title}: ${defVar.title}` : m.title;
  const payPrice = defVar ? defVar.price : m.price;
  const addId = defVar ? defVar.id : m.id;
  // «Цена по запросу» (priceOnRequest): без цены, без блока оплаты; вместо корзины с ценой — запрос КП и счёта
  const onReq = !!m.priceOnRequest && !variants;
  const seo = cardSeo(m, opt, onReq, minPrice, maxPrice, variants);
  const title = seo.title;
  const desc = seo.desc;
  const imgRel = m.img || gPhotosFirst(m) || '';
  const imgAbs = imgRel ? photoAbs(imgRel) : '';
  const imgSrc = imgRel ? photoSrc(imgRel, '../') : '';
  // галерея: если у товара больше одного фото (поле photos) — стрелки, миниатюры, просмотр во весь экран, как у шпинделей
  const gPhotos = [];
  for (const p of (Array.isArray(m.photos) ? m.photos : [])) if (p && !gPhotos.includes(p)) gPhotos.push(p);
  const hasGallery = gPhotos.length > 1;
  const gSrcs = gPhotos.map(p => photoSrc(p, '../'));
  const gAlt = i => `${m.title} — фото ${i + 1} из ${gPhotos.length}`;
  const photoHtml = hasGallery
    ? `<div class="spindle-photo gallery" data-spindle-gallery data-plain-alt data-model="${esc(m.title)}" data-photos="${esc(JSON.stringify(gSrcs))}">
        <div class="gallery-main">
            <button type="button" class="gallery-nav gallery-prev" aria-label="Предыдущее фото">‹</button>
            <img class="gallery-main-img" src="${esc(gSrcs[0])}" alt="${esc(gAlt(0))}">
            <button type="button" class="gallery-nav gallery-next" aria-label="Следующее фото">›</button>
            <span class="gallery-counter" aria-live="polite">1 / ${gPhotos.length}</span>
        </div>
        <div class="gallery-thumbs">${gSrcs.map((src, i) => `<button type="button" class="gallery-thumb${i === 0 ? ' is-active' : ''}" data-i="${i}" aria-label="${esc(gAlt(i))}" aria-current="${i === 0 ? 'true' : 'false'}"><img src="${esc(src)}" alt="${esc(gAlt(i))}"></button>`).join('\n        ')}</div>
    </div>`
    : imgSrc
    ? `<img src="${esc(imgSrc)}" alt="${esc(m.title)}">`
    : '<div class="no-photo">Фото уточняется</div>';
  const lightbox = hasGallery
    ? `<div class="gallery-lightbox" hidden data-gallery-lightbox>
    <button type="button" class="gallery-lightbox-close" aria-label="Закрыть">×</button>
    <button type="button" class="gallery-nav gallery-prev" aria-label="Предыдущее фото">‹</button>
    <img class="gallery-lightbox-img" src="${esc(gSrcs[0])}" alt="${esc(gAlt(0))}">
    <button type="button" class="gallery-nav gallery-next" aria-label="Следующее фото">›</button>
    <span class="gallery-counter" aria-live="polite">1 / ${gPhotos.length}</span>
</div>\n`
    : '';
  const opts = opt.dir === 'products' ? optionsOf(m) : null;
  const specRows = opt.specRows + SI.originRowHtml(m);
  const description = (m.description && m.description.length ? m.description : [m.short])
    .map(p => `<p>${esc(p)}</p>`).join('\n        ')
    + (Array.isArray(m.specList) && m.specList.length
      ? `\n        <ul>\n${m.specList.map(s => `            <li>${esc(s)}</li>`).join('\n')}\n        </ul>`
      : '');
  const extraSections = cardVideoHtml(m) + cardExtraHtml(m);
  const reqMsg = `Здравствуйте. Прошу коммерческое предложение и счёт: ${m.title} (арт. ${m.sku}). Организация: ... Регион доставки: ... Количество: ...`;
  const reqWa = 'https://wa.me/79619910176?text=' + encodeURIComponent(reqMsg);
  const reqMail = 'mailto:stepmotoren@yandex.ru?subject=' + encodeURIComponent(`Запрос КП и счёта: ${m.title} (арт. ${m.sku})`) + '&body=' + encodeURIComponent(reqMsg.replace('. Организация', '.\n\nОрганизация').replace('. Регион', '\nРегион').replace('. Количество', '\nКоличество') + '\n');
  const tech = m.techLink
    ? `<p><a href="../${esc(m.techLink)}">Техническая информация, инструкции и файлы</a> · <a href="../marketplace.html">Товары</a></p>`
    : opt.catName ? `<p><a href="${esc(opt.catHref)}">← ${esc(opt.catName)}</a> · <a href="../marketplace.html">Все товары</a></p>`
    : `<p><a href="../marketplace.html">← К товарам</a></p>`;
  const ld = SI.decorateProduct({
    '@context': 'https://schema.org', '@type': 'Product', name: m.title, description: m.seoDescription || m.short,
    image: imgAbs || undefined, sku: m.sku, productID: m.id, url,
    brand: m.brand ? { '@type': 'Brand', name: m.brand } : undefined,
    offers: opts && opts.prices && optPrices(m).length
      ? productOfferLd(m, url, { type: 'AggregateOffer', lowPrice: Math.min(...optPrices(m)), highPrice: Math.max(...optPrices(m)), offerCount: optPrices(m).length })
      : variants && minPrice !== maxPrice
      ? productOfferLd(m, url, { type: 'AggregateOffer', lowPrice: minPrice, highPrice: maxPrice, offerCount: variants.length })
      : productOfferLd(m, url, { price: payPrice })
  }, m);
  const faqLd = Array.isArray(m.faq) && m.faq.length ? {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: m.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } }))
  } : null;
  const crumbs = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Главная', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'Товары', item: `${SITE}/marketplace.html` },
      ...(opt.catName ? [{ '@type': 'ListItem', position: 3, name: opt.catName, item: `${SITE}/marketplace.html?cat=${m.cat}` }] : []),
      { '@type': 'ListItem', position: opt.catName ? 4 : 3, name: m.title, item: url }
    ]
  };
  return `<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <!-- Сгенерировано scripts/build-spindles.js из ${opt.srcNote} — правьте данные, а не этот файл -->
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(desc)}">
    <meta name="robots" content="index, follow">
    <link rel="canonical" href="${url}">
    <meta property="og:type" content="product">
    <meta property="og:url" content="${url}">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(desc)}">
    <meta property="og:locale" content="ru_RU">
    <meta property="og:site_name" content="ЧПУ-склад">${imgAbs ? `\n    <meta property="og:image" content="${esc(imgAbs)}">` : ''}
    <link rel="stylesheet" href="../style.css">
    <style>
        .breadcrumbs { font-size: 0.85rem; color: #666; margin: 10px 0 16px; }
        .breadcrumbs a { color: #0d6efd; text-decoration: none; }
        .machine-top { display: flex; gap: 24px; flex-wrap: wrap; }
        .machine-photo { flex: 1 1 380px; background: #f8f9fa; border-radius: 12px; min-height: 260px; display: flex; align-items: center; justify-content: center; color: #999; }
        .machine-photo img { width: 100%; max-height: 460px; object-fit: contain; border-radius: 12px; }
        .machine-buy { flex: 1 1 320px; }
        .machine-price { font-size: 1.8rem; font-weight: bold; color: #0d6efd; margin: 8px 0; }
        .machine-actions { display: flex; gap: 10px; flex-wrap: wrap; margin: 12px 0; }
        .machine-actions .btn { padding: 10px 18px; border: none; border-radius: 8px; cursor: pointer; font-size: 0.95rem; text-decoration: none; display: inline-block; }
        .btn-primary { background: #0d6efd; color: white; }
        .btn-secondary { background: #f0f2f5; color: #333; }
        .specs { width: 100%; border-collapse: collapse; margin: 10px 0 20px; background: white; }
        .specs th, .specs td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #eee; vertical-align: top; }
        .specs th { width: 40%; color: #555; font-weight: 500; }
        .section { background: white; border-radius: 12px; padding: 16px 20px; margin: 16px 0; box-shadow: 0 2px 12px rgba(0,0,0,0.06); }
        .sku-line { margin: 4px 0 8px; color: #444; font-size: 0.95rem; }
        .sku-code { font-family: monospace; font-size: 1.05rem; font-weight: bold; background: #f0f2f5; padding: 1px 6px; border-radius: 4px; user-select: all; }
        .sku-copy { border: 1px solid #ccd; background: #fff; border-radius: 6px; padding: 2px 8px; font-size: 0.8rem; cursor: pointer; }
        .no-photo { padding: 40px 16px; color: #888; }
${extraSections || (m.specList && m.specList.length) ? CARD_EXTRA_CSS : ''}${m.video ? CARD_VIDEO_CSS : ''}${hasGallery ? GALLERY_CSS + '        .machine-photo .gallery { width: 100%; }\n' : ''}${variants ? VARIANT_CSS : ''}${opts ? OPTIONS_CSS : ''}    </style>
    <script type="application/ld+json">${JSON.stringify(ld)}</script>
    <script type="application/ld+json">${JSON.stringify(crumbs)}</script>${faqLd ? `\n    <script type="application/ld+json">${JSON.stringify(faqLd)}</script>` : ''}
${METRIKA}
</head>
<body>
${NAV('../')}
<main style="max-width:1100px;margin:20px auto;padding:0 16px;">
${opts ? `    <nav class="breadcrumbs" aria-label="Навигация"><a href="../index.html">Главная</a> › <a href="../marketplace.html">Товары</a> › ${opt.catName ? `<a href="${esc(opt.catHref)}">${esc(opt.catName)}</a> › ` : ''}${esc(m.title)}</nav>
    <div class="tb-layout">
    <div class="machine-top">
        <div class="machine-photo"><div class="tb-gallery">${photoHtml}${(gPhotos.length > 1 ? '' : (imgSrc ? `<div class="tb-thumbs"><button type="button" class="tb-thumb is-active" aria-label="Фото 1"><img src="${esc(imgSrc)}" alt="${esc(m.title)}"></button></div>` : ''))}</div></div>
        <div class="machine-buy">
            <h1 class="tb-title">${esc(m.title)}</h1>
            ${m.short && m.short !== m.title ? `<p class="tb-short">${esc(m.short)}</p>` : ''}
            ${skuLine(m.sku)}
                <div class="tb-pricebox">
                <div class="machine-price" data-opt-price data-from="от ${fmtRubNb(m.price)}">от ${fmtRubNb(m.price)}</div>
                <div class="tb-price-note" data-opt-pricenote>${opts.prices && Math.max(...optPrices(m)) !== m.price ? `Цена зависит от модификации: от ${fmtRubNb(m.price).replace('\u00a0₽', '')} до ${fmtRubNb(Math.max(...optPrices(m)))}.` : ''}</div>
                <div class="tb-selected" data-selected aria-live="polite">Выберите модификацию</div>
            </div>
            ${b2gMachineNote(m, opt)}
            ${optionsBlockHtml(m)}
            <div class="tb-actions">
                <button type="button" class="btn tb-buy" data-opt-buy>Купить сейчас</button>
                <button type="button" class="btn tb-cart" data-opt-cart>В корзину</button>
                <button type="button" class="btn tb-fav" data-opt-fav aria-pressed="false"><span class="heart" aria-hidden="true">♡</span><span class="fav-text">В избранное</span></button>
                <a class="tb-favlink" href="../favorites.html">Избранное →</a>
            </div>
            <div class="tb-hint" data-opt-hint role="status" aria-live="polite"></div>
            <table class="specs">
            ${specRows}
            </table>${SI.machineNoteHtml(m, 'ru')}
        </div>
    </div>
    </div>` : `    <nav class="breadcrumbs" aria-label="Навигация"><a href="../index.html">Главная</a> › <a href="../marketplace.html">Товары</a> › ${opt.catName ? `<a href="${esc(opt.catHref)}">${esc(opt.catName)}</a> › ` : ''}${esc(m.title)}</nav>
    <h1>${esc(m.h1 || m.title)}</h1>
    ${m.model ? `<h2 style="font-size:1.15rem;font-weight:500;color:#475569;margin:-6px 0 16px;">Фрезерно-гравировальный станок с ЧПУ ${esc(m.model)}</h2>` : ''}
    <div class="machine-top">
        <div class="machine-photo">${photoHtml}</div>
        <div class="machine-buy">
            ${skuLine(m.sku)}
            <div class="machine-price"${variants ? ' data-variant-price' : ''}>${onReq ? 'Цена по запросу' : fmtRub(payPrice)}</div>${onReq ? '\n            <p class="req-note">Коммерческое предложение и счёт готовим в течение рабочего дня. Цена зависит от комплектации и количества.</p>' : ''}
            ${b2gMachineNote(m, opt)}
            ${variants && minPrice !== maxPrice ? `<div class="price-range">В зависимости от комплектации: от ${fmtRub(minPrice).replace(' ₽', '')} до ${fmtRub(maxPrice)}</div>\n            ` : ''}${variants ? variantPickerHtml(m, variants, defVar) + '\n            ' : ''}<div class="machine-actions">
                <button type="button" class="btn btn-primary"${variants ? ` data-add-variant data-id="${esc(addId)}"` : ` onclick="addToCart('${esc(m.id)}')"`}>${onReq ? 'Запросить КП (в корзину)' : 'В корзину'}</button>${onReq ? `
                <a class="btn btn-secondary" href="${esc(reqWa)}">Запросить КП в WhatsApp</a>
                <a class="btn btn-secondary" href="${esc(reqMail)}">Запросить КП по почте</a>` : ''}
            </div>
            <table class="specs">
            ${specRows}
            </table>${SI.machineNoteHtml(m, 'ru')}
        </div>
    </div>`}
${payBlock(m.sku, payTitle, payPrice)}    <div class="section">
        ${description}${m.id === 'cnc-4060' ? `
        <p>Школам, колледжам, техникумам и вузам: поставка по прямому договору, коммерческое предложение и порядок по ПП 1875 на <a href="../equipment/goszakupki.html">странице для госзаказчиков</a>.</p>` : ''}
    </div>
    ${extraSections}${relatedProductsHtml(m)}${cardRelatedHtml(m, opt)}${tech}${m.id === 'cnc-6090fx' ? `
    <div class="section" style="text-align:center;">
        <p style="font-size:1.1em; margin-bottom:14px;"><strong>📄 Официальный паспорт станка (PDF, технические характеристики и комплектация)</strong></p>
        <a href="../equipment-data/cnc-6090fx/passport.pdf" download class="btn btn-primary" style="display:inline-block; background:#1e40af; color:#fff; text-decoration:none; padding:14px 28px; border-radius:8px; font-weight:600;">Скачать паспорт (PDF)</a>
        <p style="margin-top:12px; color:#64748b; font-size:0.95em;">На этой странице ниже — краткие характеристики. Полное описание и правила эксплуатации — в файле.</p>
    </div>` : ''}
</main>
<footer>
    <p>© 2026 ЧПУ-склад • Все права защищены</p>
    <p>Поддержка: <a href="tel:+79619910176">+7 961 991 01 76</a> (WhatsApp) | <a href="mailto:stepmotoren@yandex.ru">stepmotoren@yandex.ru</a></p>
    <p><a href="../payment-nonresident.html">Оплата и доставка для нерезидентов</a></p>
    <p><a href="../vozvrat.html">Возврат</a></p>
    <p><a href="../obuchenie/">Обучение операторов ЧПУ</a></p>
</footer>
${lightbox}${m.price > 0 ? PAY_SCRIPT : ''}<script>
${CART_JS}${hasGallery ? '\n' + GALLERY_JS : ''}${variants ? '\n' + VARIANT_JS : ''}${opts ? '\n' + OPTIONS_JS : ''}
</script>
</body>
</html>
`;
}

// 1) детальные страницы
const outDir = path.join(ROOT, 'spindles');
fs.mkdirSync(outDir, { recursive: true });
const wanted = new Set([...SPINDLES, ...SPINDLES_RETIRED].map(s => s.slug + '.html'));
for (const f of fs.readdirSync(outDir)) if (f.endsWith('.html') && !wanted.has(f)) fs.unlinkSync(path.join(outDir, f));
for (const s of SPINDLES) fs.writeFileSync(path.join(outDir, s.slug + '.html'), detailPage(s));
for (const r of SPINDLES_RETIRED) fs.writeFileSync(path.join(outDir, r.slug + '.html'), redirectPage(r));

// 1б) простые карточки станков
const machDir = path.join(ROOT, 'machines');
fs.mkdirSync(machDir, { recursive: true });
const wantedMachines = new Set(MACHINES.map(m => m.slug + '.html'));
wantedMachines.add('index.html'); // общий раздел настольных фрезерных станков (/machines/)
for (const f of fs.readdirSync(machDir)) if (f.endsWith('.html') && !wantedMachines.has(f)) fs.unlinkSync(path.join(machDir, f));
for (const m of MACHINES) fs.writeFileSync(path.join(machDir, m.slug + '.html'), machineDetailPage(m));

// 1в) карточки товаров data/products.js
const prodDir = path.join(ROOT, 'products');
fs.mkdirSync(prodDir, { recursive: true });
const wantedProducts = new Set(PRODUCTS.map(p => p.slug + '.html'));
for (const f of fs.readdirSync(prodDir)) if (f.endsWith('.html') && !wantedProducts.has(f)) fs.unlinkSync(path.join(prodDir, f));
for (const p of PRODUCTS) fs.writeFileSync(path.join(prodDir, p.slug + '.html'), productDetailPage(p));

// 1г) простые карточки простых позиций (data/catalog.js → CATALOG; у части есть внешняя ссылка — их не трогаем)
const catDir = path.join(ROOT, 'catalog');
fs.mkdirSync(catDir, { recursive: true });
const catalogPaged = CATALOG.filter(c => c.slug && (!c.link || c.link === `catalog/${c.slug}.html`));
const wantedCatalog = new Set(catalogPaged.map(c => c.slug + '.html'));
for (const f of fs.readdirSync(catDir)) if (f.endsWith('.html') && !wantedCatalog.has(f)) fs.unlinkSync(path.join(catDir, f));
for (const c of catalogPaged) fs.writeFileSync(path.join(catDir, c.slug + '.html'), catalogDetailPage(c));

// 2) список
const listFile = path.join(ROOT, 'spindle-changsheng.html');
fs.writeFileSync(listFile, replaceBetween(fs.readFileSync(listFile, 'utf8'),
  '<!-- SPINDLES:START (генерируется scripts/build-spindles.js) -->', '<!-- SPINDLES:END -->', '    ' + listHtml(), listFile));

// 2б) разметка ItemList/BreadcrumbList на marketplace.html (между маркерами ITEMLIST:START/END).
// Тело страницы в <main> не перезаписывать.
const mpFile = path.join(ROOT, 'marketplace.html');
const mpItems = [...MACHINES.map(m => [`${m.title} (арт. ${m.sku})`, `${SITE}/${m.link}`]), ...spindleItems(), ...PRODUCTS.map(p => [`${p.title} (арт. ${p.sku})`, `${SITE}/products/${p.slug}.html`]), ...CATALOG.map(c => [`${c.title} (арт. ${c.sku})`, c.link ? `${SITE}/${c.link}` : `${SITE}/marketplace.html?q=${c.sku}`])];
fs.writeFileSync(mpFile, replaceBetween(fs.readFileSync(mpFile, 'utf8'),
  '<!-- ITEMLIST:START (генерируется scripts/build-spindles.js) -->', '<!-- ITEMLIST:END -->',
  '    ' + ldScript(itemListLd('Товары ЧПУ-склад', mpItems)) + '\n    ' +
  ldScript(crumbsLd([['Главная', `${SITE}/`], ['Товары', `${SITE}/marketplace.html`]])) + '\n    ', mpFile));

// 3) sitemap
const smFile = path.join(ROOT, 'sitemap.xml');
const entry = (loc, prio) => `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>${prio}</priority>\n  </url>`;
const smMachines = MACHINES.map(m => entry(`${SITE}/machines/${m.slug}.html`, '0.8')).join('\n');
fs.writeFileSync(smFile, replaceBetween(fs.readFileSync(smFile, 'utf8'), '  <!-- machines:start -->', '  <!-- machines:end -->', smMachines, smFile));
const smProducts = PRODUCTS.map(p => entry(`${SITE}/products/${p.slug}.html`, '0.7')).join('\n');
fs.writeFileSync(smFile, replaceBetween(fs.readFileSync(smFile, 'utf8'), '  <!-- products:start -->', '  <!-- products:end -->', smProducts, smFile));
const smCatalog = catalogPaged.map(c => entry(`${SITE}/catalog/${c.slug}.html`, '0.6')).join('\n');
fs.writeFileSync(smFile, replaceBetween(fs.readFileSync(smFile, 'utf8'), '  <!-- catalog:start -->', '  <!-- catalog:end -->', smCatalog, smFile));
const sm = [entry(`${SITE}/spindle-changsheng.html`, '0.8'), ...SPINDLES.map(s => entry(`${SITE}/spindles/${s.slug}.html`, '0.7'))].join('\n');
fs.writeFileSync(smFile, replaceBetween(fs.readFileSync(smFile, 'utf8'), '  <!-- spindles:start -->', '  <!-- spindles:end -->', sm, smFile));

// 4) таблица артикулов docs/articles.csv (генерируется, руками не править)
const csvCell = v => /[",;\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
const csvRows = [
  ...MACHINES.map(m => [m.sku, 'Станок', m.title, m.id, `${SITE}/${m.link}`]),
  ...SPINDLES.map(s => [s.sku, 'Шпиндель', spindleTitle(s), s.id, `${SITE}/spindles/${s.slug}.html`]),
  ...PRODUCTS.map(p => [p.sku, 'Товары', p.title, p.id, `${SITE}/products/${p.slug}.html`]),
  ...CATALOG.map(c => [c.sku, 'Товары', c.title, c.id, c.link ? `${SITE}/${c.link}` : `${SITE}/marketplace.html?q=${c.sku}`]),
  ...SPINDLES_RETIRED.map(r => { const to = SPINDLES.find(s => s.id === r.to); return [r.sku, 'Выбыл (не использовать)', `${r.title} → арт. ${to.sku}`, r.id, `${SITE}/spindles/${to.slug}.html`]; })
].sort((a, b) => a[0].localeCompare(b[0]));
fs.mkdirSync(path.join(ROOT, 'docs'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'docs', 'articles.csv'),
  '\ufeff' + [['Артикул', 'Тип', 'Название', 'id (ключ корзины)', 'Ссылка'], ...csvRows].map(r => r.map(csvCell).join(';')).join('\r\n') + '\r\n');

require('./desktop-cnc-seo.js').buildHub();

// 1д) посадочная страница: станки до 300 000 ₽ и исключение ПП РФ № 1875
require('./build-b2g-300k.js').buildB2g300k();

// 4б) языковые версии /en/, /kk/, /uz/, /hy/, /ka/, /ky/ — до меток ?v=, чтобы метки получили и они
// заглушки скрытых товаров пишем до языковой сборки: иначе при ошибке перевода build-i18n.js удалит их языковые страницы
delete require.cache[require.resolve('./hidden-products.js')];
require('./hidden-products.js');
require('./build-i18n.js');

// 4в) реквизиты ИП в подвале всех страниц и Organization на ключевых страницах (scripts/site-info.js)
SI.applySiteInfo();

// 5) метки версии ?v=<хэш> у общих файлов с данными и стилями — чтобы после обновления цен
//    браузер не брал старую копию из кэша (GitHub Pages отдаёт их с max-age=600).
//    Хэш = первые 8 символов sha256 содержимого файла; меняется только когда меняется сам файл.
const crypto = require('crypto');
const VERSIONED = ['data/spindles.js', 'data/catalog.js', 'data/products.js', 'data/product-search.js', 'style.css', 'assets/pay/pay.js', 'assets/hover-zoom/hover-zoom.js'];
const versions = Object.fromEntries(VERSIONED.map(f =>
  [f, crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex').slice(0, 8)]));
const SKIP_DIRS = new Set(['.git', 'node_modules', 'docs', 'api', 'scripts', 'mistral-advanced-bot', '_site', 'tools', 'content']);
function htmlFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => {
    const full = path.join(dir, d.name);
    if (d.isDirectory()) return SKIP_DIRS.has(d.name) ? [] : htmlFiles(full);
    return d.name.endsWith('.html') ? [full] : [];
  });
}
let versionedFiles = 0;
// технический раздел 3040 (equipment/cnc-3040.html) сборка не трогает — как и build-i18n.js
const STAMP_SKIP_FILES = new Set(['equipment/cnc-3040.html']);
for (const file of htmlFiles(ROOT)) {
  if (STAMP_SKIP_FILES.has(path.relative(ROOT, file).split(path.sep).join('/'))) continue;
  const text = fs.readFileSync(file, 'utf8');
  const out = text.replace(/(\b(?:src|href)=")([^"?#]+\.(?:js|css))(?:\?v=[0-9a-f]*)?"/g, (m, attr, ref) => {
    if (/^[a-z]+:|^\/\//i.test(ref)) return m; // внешние адреса не трогаем
    const rel = path.relative(ROOT, path.resolve(path.dirname(file), ref)).split(path.sep).join('/');
    return versions[rel] ? `${attr}${ref}?v=${versions[rel]}"` : m;
  });
  if (out !== text) fs.writeFileSync(file, out);
  if (/\?v=[0-9a-f]{8}"/.test(out)) versionedFiles++;
}
console.log(`Версии файлов: ${VERSIONED.map(f => `${f}?v=${versions[f]}`).join(', ')} (страниц с метками: ${versionedFiles})`);

// 6) чистые адреса главных страниц разделов: ссылки вида "../index.html", "en/index.html" ведём на "../", "en/".
//    Канонический адрес главной — https://чпу-склад.рф/ (и /en/, /obuchenie/ ...), а ссылки на .../index.html
//    создавали второй адрес той же страницы: поисковики видели дубли title/description.
//    Пустую Mach3.html и технический раздел 3040 не трогаем (как и build-i18n.js).
const CLEAN_SKIP_FILES = new Set(['program/Mach3.html', 'equipment/cnc-3040.html']);
const CLEAN_SKIP_DIRS = new Set(['knowledge', 'equipment-data']);
let cleanFiles = 0;
for (const file of htmlFiles(ROOT)) {
  const rel = path.relative(ROOT, file).split(path.sep).join('/');
  if (CLEAN_SKIP_FILES.has(rel) || CLEAN_SKIP_DIRS.has(rel.split('/')[0])) continue;
  const text = fs.readFileSync(file, 'utf8');
  const out = text.replace(/\bhref="((?:\.\.\/)*(?:[a-z0-9_-]+\/)*)index\.html(#[^"]*)?"/gi, (m, dir, hash) => `href="${dir || './'}${hash || ''}"`)
    .replace(/\bhref="(https:\/\/чпу-склад\.рф\/(?:[a-z0-9_-]+\/)*)index\.html"/gi, 'href="$1"');
  if (out !== text) { fs.writeFileSync(file, out); cleanFiles++; }
}
console.log(`Чистые адреса главных (без index.html): обновлено страниц ${cleanFiles}`);

// 7) в sitemap.xml у неизменённых страниц остаётся прежняя дата lastmod
require('./keep-lastmod.js');

// 8) фид Google Merchant Center из того же каталога (только карточки с ценой и фото)
require('./build-google-merchant-feed.js');

console.log(`OK: ${SPINDLES.length} страниц в spindles/, ${MACHINES.length} карточек станков в machines/, ${PRODUCTS.length} карточек товаров в products/, ${catalogPaged.length} карточек простых позиций в catalog/, список и sitemap обновлены`);

// 9) страницы-заглушки скрытых товаров (hidden: true)
delete require.cache[require.resolve('./hidden-products.js')];
require('./hidden-products.js');
