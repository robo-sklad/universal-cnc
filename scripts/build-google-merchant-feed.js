#!/usr/bin/env node
/*
 * Генератор одного фида Google Merchant Center из реального каталога сайта.
 * Запуск из корня репозитория:  node scripts/build-google-merchant-feed.js
 * Также вызывается в конце scripts/build-spindles.js, чтобы фид обновлялся вместе с сайтом.
 *
 * Берёт только товары с отдельной страницей-карточкой, ценой > 0 и настоящим фото товара
 * (не логотип сайта). Результат: feeds/google-merchant.xml
 * Публичный адрес после выкладки: https://чпу-склад.рф/feeds/google-merchant.xml
 *
 * Соответствие g:id уже загруженным 03.12.2026 фидам OpenHands (чтобы Google обновил
 * те же товары, а не создал дубли):
 *   PRODUCTS  — поле id (например laser-atomstack-a10-pro-v2);
 *   SPINDLES  — артикул sku (20001…);
 *   MACHINES  — поле id (cnc-3040), в старых фидах их не было.
 *
 * Ссылку пишет на реальную карточку:
 *   /products/<slug>.html, /spindles/<slug>.html, /machines/<slug>.html
 * (старые фиды для 26 товаров указывали несуществующий /product.html?id=… — отсюда 404).
 *
 * Доставку и возвраты в фид не ставит: тариф зависит от веса и габаритов упаковки,
 * их нужно задать в Merchant Center для страны RU. Валюта только RUB.
 *
 * Позиции без карточки (CATALOG 30001–30014, витрина marketplace.html) и без фото
 * в фид не попадают — печатается отчёт, почему исключены.
 *
 * availability=in stock: товар выложен на сайте с ценой; отдельного склада в данных нет.
 * identifier_exists=no ставится, когда нет пары бренд + MPN. MPN = модель производителя из названия (GDZ-80-2.2B, HY01D523B…),
 * артикул магазина (20001…) в MPN не ставится. Заголовки и описания с ключевыми словами собирает scripts/feed-keywords.js.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SITE = 'https://чпу-склад.рф';
const OUT = path.join(ROOT, 'feeds', 'google-merchant.xml');

const { SPINDLES, spindleTitle, spindlePhotos, spindleMainPhoto } = require(path.join(ROOT, 'data', 'spindles.js'));
const { MACHINES, CATALOG } = require(path.join(ROOT, 'data', 'catalog.js'));
const { PRODUCTS, PRODUCT_CATS } = require(path.join(ROOT, 'data', 'products.js'));
const K = require('./feed-keywords.js');

const esc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const absUrl = rel => {
  if (!rel) return '';
  if (/^https?:/i.test(rel)) return rel;
  return SITE + '/' + String(rel).replace(/^\//, '');
};

const fileExists = rel => {
  if (!rel) return false;
  if (/^https?:/i.test(rel)) return true;
  return fs.existsSync(path.join(ROOT, rel));
};

const firstPhoto = (img, photos) => {
  const list = [];
  if (img) list.push(img);
  if (Array.isArray(photos)) list.push(...photos.filter(Boolean));
  const seen = new Set();
  const out = [];
  for (const p of list) {
    if (!p || seen.has(p)) continue;
    if (/logo\.jpg$/i.test(p)) continue;
    if (!fileExists(p)) continue;
    seen.add(p);
    out.push(p);
  }
  return out;
};

const descText = (item, fallback) => {
  const d = item.description;
  let text = '';
  if (Array.isArray(d)) text = d.filter(Boolean).join(' ');
  else if (typeof d === 'string') text = d;
  if (!text) text = item.short || item.desc || fallback || '';
  text = String(text).replace(/\s+/g, ' ').trim();
  if (text.length > 5000) text = text.slice(0, 4999).trim();
  return text;
};

// Ключевая фраза с синонимами в начале описания, затем текст карточки (лимит Google: 5000 знаков)
const leadJoin = (lead, text) => {
  const r = [lead, text].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  return r.length > 5000 ? r.slice(0, 4999).trim() : r;
};

const skipped = [];
const items = [];

function consider(row) {
  if (!row.price || Number(row.price) <= 0) {
    skipped.push({ id: row.gid, reason: 'нет цены или цена 0', title: row.title });
    return;
  }
  if (!row.pageRel || !fileExists(row.pageRel)) {
    skipped.push({ id: row.gid, reason: 'нет страницы-карточки ' + (row.pageRel || '—'), title: row.title });
    return;
  }
  if (!row.photos.length) {
    skipped.push({ id: row.gid, reason: 'нет фото товара (логотип сайта не используем)', title: row.title });
    return;
  }
  items.push(row);
}

for (const p of PRODUCTS) {
  consider({
    gid: p.id,
    sku: p.sku,
    title: K.productTitle(p),
    description: leadJoin((K.CAT_LEAD[p.cat] || (() => ''))(p), descText(p)),
    pageRel: p.slug ? 'products/' + p.slug + '.html' : '',
    photos: firstPhoto(p.img, p.photos),
    brand: p.brand || K.productBrand(p),
    mpn: K.productMpn(p),
    details: K.productDetails(p),
    productType: 'Станки и комплектующие ЧПУ > ' + ((PRODUCT_CATS && p.cat && PRODUCT_CATS[p.cat]) || p.cat || 'Товары'),
    price: p.price,
    source: 'PRODUCTS'
  });
}

for (const s of SPINDLES) {
  const title = (typeof spindleTitle === 'function' ? spindleTitle(s) : null) || s.name || s.model || s.title;
  const main = (typeof spindleMainPhoto === 'function' ? spindleMainPhoto(s) : s.img) || s.img;
  const extra = (typeof spindlePhotos === 'function' ? spindlePhotos(s) : s.photos) || s.photos;
  consider({
    gid: String(s.sku),
    sku: s.sku,
    title: K.spindleTitle(s),
    description: leadJoin(K.spindleLead(s), descText(s, s.short)),
    pageRel: s.slug ? 'spindles/' + s.slug + '.html' : '',
    photos: firstPhoto(main, extra),
    brand: K.spindleParts(s).brand,
    mpn: K.spindleMpn(s.model),
    details: K.spindleDetails(s),
    productType: K.spindleType(s),
    price: s.price,
    source: 'SPINDLES'
  });
}

for (const m of MACHINES) {
  const keep = m.id === 'cnc-3040'; // 3040 не трогаем: заголовок, описание и поля как были
  consider({
    gid: m.id,
    sku: m.sku,
    title: keep ? m.title : K.machineTitle(m),
    description: keep ? descText(m, m.short) : leadJoin(K.machineLead(), descText(m, m.short)),
    details: keep ? [] : K.machineDetails(m),
    pageRel: m.link || (m.slug ? 'machines/' + m.slug + '.html' : ''),
    photos: firstPhoto(m.img, m.photos),
    brand: m.brand || '',
    productType: keep ? 'Станки ЧПУ' : 'Станки и комплектующие ЧПУ > Станки ЧПУ',
    price: m.price,
    source: 'MACHINES'
  });
}

for (const c of (CATALOG || [])) {
  skipped.push({
    id: c.id,
    reason: 'нет отдельной карточки, только витрина marketplace.html',
    title: c.title
  });
}

items.sort((a, b) => String(a.sku || a.gid).localeCompare(String(b.sku || b.gid), 'en'));

const seenIds = new Set();
for (const it of items) {
  if (seenIds.has(it.gid)) throw new Error('Дубль g:id в фиде: ' + it.gid);
  seenIds.add(it.gid);
}

const body = items.map(it => {
  const lines = [
    '    <item>',
    `      <g:id>${esc(it.gid)}</g:id>`,
    `      <title>${esc(it.title)}</title>`,
    `      <description>${esc(it.description)}</description>`,
    `      <link>${esc(absUrl(it.pageRel))}</link>`,
    `      <g:image_link>${esc(absUrl(it.photos[0]))}</g:image_link>`
  ];
  for (const p of it.photos.slice(1, 11)) {
    lines.push(`      <g:additional_image_link>${esc(absUrl(p))}</g:additional_image_link>`);
  }
  lines.push('      <g:availability>in stock</g:availability>');
  lines.push('      <g:condition>new</g:condition>');
  lines.push(`      <g:price>${Number(it.price)} RUB</g:price>`);
  if (it.brand) lines.push(`      <g:brand>${esc(it.brand)}</g:brand>`);
  if (it.mpn) lines.push(`      <g:mpn>${esc(it.mpn)}</g:mpn>`);
  if (it.productType) lines.push(`      <g:product_type>${esc(it.productType)}</g:product_type>`);
  for (const [sec, name, val] of (it.details || []).slice(0, 40)) {
    lines.push('      <g:product_detail>');
    lines.push(`        <g:section_name>${esc(sec)}</g:section_name>`);
    lines.push(`        <g:attribute_name>${esc(name)}</g:attribute_name>`);
    lines.push(`        <g:attribute_value>${esc(val)}</g:attribute_value>`);
    lines.push('      </g:product_detail>');
  }
  // GTIN у товаров нет; при наличии бренда и MPN Google признаёт идентификатор, иначе ставим no
  if (!(it.brand && it.mpn)) lines.push('      <g:identifier_exists>no</g:identifier_exists>');
  lines.push('    </item>');
  return lines.join('\n');
}).join('\n');

const xml = [
  "<?xml version='1.0' encoding='utf-8'?>",
  '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
  '  <channel>',
  '    <title>ЧПУ-склад — Товары</title>',
  `    <link>${esc(SITE)}/</link>`,
  '    <description>Станки ЧПУ, шпиндели и комплектующие. Фид собран из каталога сайта, только товары с карточкой, ценой и фото.</description>',
  body,
  '  </channel>',
  '</rss>',
  ''
].join('\n');

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, xml);

const bySrc = {};
for (const it of items) bySrc[it.source] = (bySrc[it.source] || 0) + 1;
const skipBy = {};
for (const s of skipped) skipBy[s.reason] = (skipBy[s.reason] || 0) + 1;

console.log(`Фид Google Merchant: ${items.length} товаров → ${path.relative(ROOT, OUT)}`);
console.log('  включено: ' + Object.entries(bySrc).map(([k, v]) => `${k} ${v}`).join(', '));
console.log('  исключено: ' + skipped.length + (skipped.length ? ' (' + Object.entries(skipBy).map(([k, v]) => `${v} — ${k}`).join('; ') + ')' : ''));
for (const s of skipped) {
  if (/нет фото/.test(s.reason)) console.log(`    — ${s.id} (${s.title}): ${s.reason}`);
}

if (xml.includes('product.html?id=')) throw new Error('В фиде снова появился несуществующий product.html');
if (items.length === 0) throw new Error('Фид пустой');

const badTitles = items.filter(it => {
  const t = String(it.title == null ? '' : it.title).trim();
  return !t || /undefined/i.test(t) || /null/i.test(t);
});
if (badTitles.length) {
  throw new Error('В фиде пустой или битый заголовок: ' + badTitles.map(it => `${it.gid} «${it.title}»`).join('; '));
}

module.exports = { OUT, items, skipped };
