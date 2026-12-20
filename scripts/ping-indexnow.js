#!/usr/bin/env node
/*
 * IndexNow для Яндекса и Bing.
 * Читает 32-символьный hex-ключ из файла <key>.txt в корне сайта и отправляет URL
 * в https://yandex.com/indexnow и https://api.indexnow.org/indexnow.
 *
 * Запуск из корня репозитория:
 *   node scripts/ping-indexnow.js
 *   node scripts/ping-indexnow.js --recent 50
 *   node scripts/ping-indexnow.js --all
 *   node scripts/ping-indexnow.js --dry-run
 *   node scripts/ping-indexnow.js https://xn----8sbmwfvpo8a.xn--p1ai/calculator.html
 *
 * Без аргументов отправляются все URL из sitemap.xml (пакетами до 10 000).
 */
'use strict';

const fs = require('fs');
const path = require('path');
const https = require('https');

const ROOT = path.resolve(__dirname, '..');
const HOST = 'xn----8sbmwfvpo8a.xn--p1ai';
const SITE_HOSTS = new Set([HOST, 'чпу-склад.рф', 'xn----8sbmwfvpo8a.xn--p1ai']);
const ENDPOINTS = [
  'https://yandex.com/indexnow',
  'https://api.indexnow.org/indexnow'
];
const BATCH = 10000;

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

function readKey() {
  const files = fs.readdirSync(ROOT).filter(f => /^[a-f0-9]{32}\.txt$/i.test(f));
  if (files.length !== 1) fail('В корне сайта должен быть ровно один файл ключа IndexNow вида <32 hex>.txt');
  const file = files[0];
  const key = fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/^\uFEFF/, '').trim();
  if (!/^[a-f0-9]{32}$/i.test(key)) fail('Файл ключа должен содержать только 32-символьный hex-ключ');
  if (key.toLowerCase() !== file.replace(/\.txt$/i, '').toLowerCase()) {
    fail('Имя файла ключа должно совпадать с содержимым: ' + file);
  }
  return key.toLowerCase();
}

function sitemapUrls() {
  const xml = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  const urls = [];
  const seen = new Set();
  for (const m of xml.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/g)) {
    const loc = m[1].trim();
    if (!loc || seen.has(loc)) continue;
    seen.add(loc);
    urls.push(normalizeUrl(loc));
  }
  if (!urls.length) fail('В sitemap.xml нет адресов <loc>');
  return urls;
}

function normalizeUrl(raw) {
  let u;
  try { u = new URL(raw); } catch (e) { fail('Некорректный URL: ' + raw); }
  if (u.protocol !== 'https:') fail('IndexNow принимает только https URL: ' + raw);
  const host = u.hostname.toLowerCase();
  if (!SITE_HOSTS.has(host) && host !== HOST) fail('URL должен принадлежать сайту ' + HOST + ': ' + raw);
  u.hostname = HOST;
  u.hash = '';
  return u.toString();
}

function parseArgs(argv) {
  const out = { dryRun: false, recent: 0, all: false, urls: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') out.dryRun = true;
    else if (a === '--all') out.all = true;
    else if (a === '--recent') {
      const n = Number(argv[++i]);
      if (!Number.isInteger(n) || n < 1) fail('--recent ожидает целое число больше нуля');
      out.recent = n;
    } else if (a === '--help' || a === '-h') {
      console.log('node scripts/ping-indexnow.js [--all] [--recent N] [--dry-run] [url ...]');
      process.exit(0);
    } else if (a.startsWith('-')) fail('Неизвестный аргумент: ' + a);
    else out.urls.push(a);
  }
  return out;
}

function postJson(endpoint, payload) {
  const body = JSON.stringify(payload);
  const u = new URL(endpoint);
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: u.hostname,
      path: u.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(body)
      }
    }, res => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const key = readKey();
  const keyLocation = 'https://' + HOST + '/' + key + '.txt';
  let urls;
  if (args.urls.length) urls = args.urls.map(normalizeUrl);
  else {
    urls = sitemapUrls();
    if (args.recent) urls = urls.slice(-args.recent);
  }
  urls = [...new Set(urls)];
  console.log('Ключ: ' + key);
  console.log('keyLocation: ' + keyLocation);
  console.log('URL: ' + urls.length);

  if (args.dryRun) {
    urls.slice(0, 10).forEach(u => console.log('  ' + u));
    if (urls.length > 10) console.log('  … ещё ' + (urls.length - 10));
    console.log('dry-run: запросы не отправлялись');
    return;
  }

  let failed = 0;
  for (let i = 0; i < urls.length; i += BATCH) {
    const urlList = urls.slice(i, i + BATCH);
    const payload = { host: HOST, key, keyLocation, urlList };
    for (const endpoint of ENDPOINTS) {
      try {
        const res = await postJson(endpoint, payload);
        const ok = res.status >= 200 && res.status < 300;
        console.log(endpoint + ' → HTTP ' + res.status + (res.body ? ' ' + res.body.slice(0, 200) : ''));
        if (!ok) failed++;
      } catch (e) {
        failed++;
        console.error(endpoint + ' → ' + e.message);
      }
    }
  }
  if (failed) process.exit(1);
}

main();
