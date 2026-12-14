#!/usr/bin/env node
/*
 * Сведения о продавце для сайта: реквизиты, адрес, телефоны, разметка schema.org и «Страна производства».
 * Один файл, откуда берут данные build-spindles.js и build-i18n.js (разметка и подвал на всех страницах).
 *
 * Запуск отдельно не нужен: scripts/build-spindles.js вызывает applySiteInfo() в конце сборки.
 *
 * Источники:
 *   - название ИП, ИНН, ОГРНИП — data/requisites.json (его заполняют в админке, кнопка «Реквизиты»; здесь он только читается);
 *   - публичный адрес и телефоны — константы ниже. Адрес регистрации (он есть в requisites.json) на сайт НЕ выводится:
 *     там указан публичный адрес — проспект Комсомольский, 80, Барнаул.
 *
 * Что ещё НЕ подтверждено и потому не выводится: условия и сроки доставки по России (shippingDetails),
 * видимый текст «Страна производства» (переключатель SHOW_ORIGIN_TEXT ниже), код подтверждения Яндекс.Вебмастера.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SITE = 'https://чпу-склад.рф';

// --- реквизиты из data/requisites.json (читаем, не меняем) ---
let REQ = {};
try { REQ = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'requisites.json'), 'utf8')); } catch (e) { REQ = {}; }

const BRAND = 'ЧПУ-склад';
const LEGAL_NAME = REQ.name || 'Индивидуальный предприниматель Рудаков Александр Александрович';
const SHORT_NAME = LEGAL_NAME.replace(/^Индивидуальный предприниматель/i, 'ИП');
const INN = REQ.inn || '222211348021';
const OGRNIP = REQ.ogrn || '317222500084360';
const EMAIL = REQ.email || 'stepmotoren@yandex.ru';
// Публичный адрес («ЧПУ склад»). Не путать с адресом регистрации ИП из requisites.json — его на сайт не выводим.
const ADDRESS = { street: 'проспект Комсомольский, 80', locality: 'Барнаул', region: 'Алтайский край', country: 'RU' };
const PHONES = [{ tel: '+79635377977', pretty: '+7 963 537-79-77' }, { tel: '+79619910176', pretty: '+7 961 991-01-76' }];

// --- страна производства ---
// В разметке Product (countryOfOrigin) — Китай для всей номенклатуры, кроме категорий из NO_ORIGIN_CATS
// (ПО — не импортный товар; роботизированные ячейки и решения — состав и страна не подтверждены).
// У отдельной карточки можно задать поле country (код ISO, например "CN") или noCountry: true.
const ORIGIN_DEFAULT = { code: 'CN', ru: 'Китай' };
const NO_ORIGIN_CATS = new Set(['software', 'robocells']);
// Видимый текст «Страна производства» в таблице характеристик. Пока владелец не утвердил формулировку — выключено.
// Включить: поставить true и выполнить node scripts/build-spindles.js (строка появится в таблице у каждой карточки с разметкой страны).
const SHOW_ORIGIN_TEXT = false;

const COUNTRY_RU = { CN: 'Китай', RU: 'Россия' };
function countryOf(item) {
  if (!item || item.noCountry || NO_ORIGIN_CATS.has(item.cat)) return null;
  const code = String(item.country || ORIGIN_DEFAULT.code).toUpperCase();
  return { code, ru: COUNTRY_RU[code] || code };
}
const countryLd = c => ({ '@type': 'Country', name: c.ru, alternateName: c.code });
// Строка таблицы характеристик «Страна производства» (пустая, пока SHOW_ORIGIN_TEXT = false)
function originRowHtml(item) {
  const c = SHOW_ORIGIN_TEXT ? countryOf(item) : null;
  return c ? '\n            <tr><th>Страна производства</th><td>' + c.ru + '</td></tr>' : '';
}

// --- разметка schema.org ---
const ORG_ID = SITE + '/#organization';
const postalAddress = () => ({ '@type': 'PostalAddress', streetAddress: ADDRESS.street, addressLocality: ADDRESS.locality,
  addressRegion: ADDRESS.region, addressCountry: ADDRESS.country });

function organizationLd(overrides) {
  return Object.assign({
    '@context': 'https://schema.org', '@type': 'Organization', '@id': ORG_ID,
    name: BRAND, legalName: LEGAL_NAME, url: SITE + '/', logo: SITE + '/logo.jpg',
    description: 'Поставка фрезерно-гравировальных станков ЧПУ, шпинделей, комплектующих и программного обеспечения для управления станками',
    taxID: INN,
    identifier: [{ '@type': 'PropertyValue', propertyID: 'ОГРНИП', value: OGRNIP }, { '@type': 'PropertyValue', propertyID: 'ИНН', value: INN }],
    email: EMAIL, telephone: PHONES.map(p => p.tel), address: postalAddress(), areaServed: 'RU',
    contactPoint: { '@type': 'ContactPoint', contactType: 'sales', telephone: PHONES[1].tel, email: EMAIL, areaServed: 'RU', availableLanguage: 'ru' }
  }, overrides || {});
}
// Короткая ссылка на продавца внутри Offer
const sellerLd = () => ({ '@type': 'Organization', '@id': ORG_ID, name: BRAND, legalName: LEGAL_NAME, taxID: INN, url: SITE + '/' });
// Условия возврата — ровно то, что написано на странице vozvrat.html (7 дней, обратная доставка за счёт покупателя)
const returnPolicyLd = () => ({ '@type': 'MerchantReturnPolicy', applicableCountry: 'RU',
  returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow', merchantReturnDays: 7,
  returnFees: 'https://schema.org/ReturnShippingFees', merchantReturnLink: SITE + '/vozvrat.html' });
// TODO(shippingDetails): условия и сроки доставки по России на сайте не описаны — разметку shippingDetails не добавляем, пока их нет.

// Дополняет разметку Product: продавец и возврат в offers, страна производства. Карточку 3040 не трогаем (правило сайта).
function decorateProduct(ld, item) {
  if (!ld || ld['@type'] !== 'Product') return ld;
  if (item && (item.id === 'cnc-3040' || item.slug === 'cnc-3040')) return ld;
  if (ld.offers) ld.offers = Object.assign({}, ld.offers, { seller: sellerLd(), hasMerchantReturnPolicy: returnPolicyLd() });
  const c = countryOf(item);
  if (c) ld.countryOfOrigin = countryLd(c);
  return ld;
}

// --- подвал с реквизитами на всех страницах ---
const MARK_A = '<!-- REQUISITES:START (генерируется scripts/site-info.js) -->';
const MARK_B = '<!-- REQUISITES:END -->';
function footerBlock(rel, lang) {
  const tel = PHONES.map(p => '<a href="tel:' + p.tel + '">' + p.pretty + '</a>').join(', ');
  if (lang === 'ru') {
    const depth = rel.split('/').length - 1;
    const about = '../'.repeat(depth) + 'o-kompanii.html';
    return MARK_A + '\n    <p>' + SHORT_NAME + ' • ИНН ' + INN + ' • ОГРНИП ' + OGRNIP + '</p>\n' +
      '    <p>' + ADDRESS.region + ', г. ' + ADDRESS.locality + ', ' + ADDRESS.street + ' • Тел.: ' + tel + '</p>\n' +
      '    <p><a href="' + about + '">О компании и реквизиты</a></p>\n    ' + MARK_B;
  }
  return MARK_A + '\n    <p>Sole proprietor Aleksandr A. Rudakov (' + SHORT_NAME + ') • INN ' + INN + ' • OGRNIP ' + OGRNIP + '</p>\n' +
    '    <p>80 Komsomolsky Prospekt, Barnaul, Altai Krai, Russia • Tel.: ' + tel + '</p>\n    ' + MARK_B;
}

const SKIP_DIRS = new Set(['.git', 'node_modules', 'docs', 'api', 'scripts', 'mistral-advanced-bot', '_site', 'tools', 'content']);
function htmlFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => {
    const full = path.join(dir, d.name);
    if (d.isDirectory()) return SKIP_DIRS.has(d.name) ? [] : htmlFiles(full);
    return d.name.endsWith('.html') ? [full] : [];
  });
}
const LANGS = new Set(['en', 'kk', 'uz', 'hy', 'ka', 'ky']);

// Страницы, на которые ставится полный блок Organization (между маркерами ORG-LD)
const ORG_PAGES = new Set(['index.html', 'marketplace.html', 'o-kompanii.html', 'equipment/goszakupki.html', 'equipment/uchebnyj-stanok-trud-tochka-rosta.html',
  'obuchenie/dlya-goszakazchikov.html', 'obuchenie/stanok-i-kurs.html', 'vozvrat.html']);
const ORG_A = '<!-- ORG-LD:START (генерируется scripts/site-info.js) -->';
const ORG_B = '<!-- ORG-LD:END -->';

function applySiteInfo() {
  let footers = 0, orgs = 0;
  for (const file of htmlFiles(ROOT)) {
    const rel = path.relative(ROOT, file).split(path.sep).join('/');
    let text = fs.readFileSync(file, 'utf8');
    let out = text;
    // 1) подвал
    if (out.includes('</footer>')) {
      const lang = LANGS.has(rel.split('/')[0]) ? rel.split('/')[0] : 'ru';
      const block = footerBlock(rel, lang === 'ru' ? 'ru' : 'en');
      const re = new RegExp(MARK_A.replace(/[()]/g, '\\$&') + '[\\s\\S]*?' + MARK_B);
      if (re.test(out)) out = out.replace(re, () => block);
      else { const i = out.lastIndexOf('</footer>'); out = out.slice(0, i) + '    ' + block + '\n' + out.slice(i); }
      footers++;
    }
    // 2) Organization на ключевых страницах (русские)
    if (ORG_PAGES.has(rel)) {
      const blk = ORG_A + '\n    <script type="application/ld+json">' + JSON.stringify(organizationLd()) + '<\/script>\n    ' + ORG_B;
      const re = new RegExp(ORG_A.replace(/[()]/g, '\\$&') + '[\\s\\S]*?' + ORG_B);
      if (re.test(out)) out = out.replace(re, () => blk);
      else if (out.includes('</head>')) out = out.replace('</head>', () => '    ' + blk + '\n</head>');
      orgs++;
    }
    if (out !== text) fs.writeFileSync(file, out);
  }
  console.log('Реквизиты: подвалов обновлено ' + footers + ', страниц с Organization ' + orgs);
}

module.exports = { SITE, BRAND, LEGAL_NAME, SHORT_NAME, INN, OGRNIP, EMAIL, ADDRESS, PHONES, organizationLd, sellerLd, returnPolicyLd,
  decorateProduct, countryOf, originRowHtml, SHOW_ORIGIN_TEXT, applySiteInfo };
