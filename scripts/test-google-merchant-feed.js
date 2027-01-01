#!/usr/bin/env node
/*
 * Регрессия фида Google Merchant: ни один <title> товара не должен быть пустым
 * или содержать «undefined» / «null».
 * Запуск из корня репозитория:  node scripts/test-google-merchant-feed.js
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FEED = path.join(ROOT, 'feeds', 'google-merchant.xml');

const xml = fs.readFileSync(FEED, 'utf8');
const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => m[1]);
if (!items.length) {
  console.error('Фид пустой: нет ни одного <item> в', path.relative(ROOT, FEED));
  process.exit(1);
}

const bad = [];
for (const body of items) {
  const id = ((body.match(/<g:id>([^<]*)<\/g:id>/) || [])[1] || '').trim();
  const raw = (body.match(/<title>([\s\S]*?)<\/title>/) || [])[1];
  const title = raw == null ? '' : String(raw).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').trim();
  if (!title || /undefined/i.test(title) || /null/i.test(title)) {
    bad.push({ id: id || '—', title: raw == null ? '(нет <title>)' : title || '(пусто)' });
  }
}

if (bad.length) {
  console.error(`Битые заголовки в фиде: ${bad.length} из ${items.length}`);
  for (const row of bad) console.error(`  ${row.id}: ${row.title}`);
  process.exit(1);
}

console.log(`OK: ${items.length} заголовков фида без пустых значений, «undefined» и «null»`);
