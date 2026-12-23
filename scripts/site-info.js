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
const SHOW_ORIGIN_TEXT = true; // утверждено владельцем 14.12.2026

const COUNTRY_RU = { CN: 'Китай', RU: 'Россия' };
function countryOf(item) {
  if (!item || item.noCountry || NO_ORIGIN_CATS.has(item.cat)) return null;
  const code = String(item.country || ORIGIN_DEFAULT.code).toUpperCase();
  return { code, ru: COUNTRY_RU[code] || code };
}
const countryLd = c => ({ '@type': 'Country', name: c.ru, alternateName: c.code });
// Строка таблицы характеристик «Страна производства» (пустая, пока SHOW_ORIGIN_TEXT = false)
const isCnc3040 = item => !!item && (item.id === 'cnc-3040' || item.slug === 'cnc-3040');
function originRowHtml(item) {
  const c = SHOW_ORIGIN_TEXT && !isCnc3040(item) ? countryOf(item) : null;
  return c ? '\n            <tr><th>Страна производства</th><td>' + c.ru + '</td></tr>' : '';
}

// Страны, куда доставляем: Россия и страны СНГ (ISO-коды). TODO(shippingDetails): тарифы и сроки доставки не подтверждены — shippingDetails не добавляем.
const AREA_SERVED = ['RU', 'AM', 'AZ', 'BY', 'KZ', 'KG', 'MD', 'TJ', 'UZ'].map(c => ({ '@type': 'Country', name: c }));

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
    email: EMAIL, telephone: PHONES.map(p => p.tel), address: postalAddress(), areaServed: AREA_SERVED,
    contactPoint: { '@type': 'ContactPoint', contactType: 'sales', telephone: PHONES[1].tel, email: EMAIL, areaServed: 'RU', availableLanguage: 'ru' }
  }, overrides || {});
}
// Короткая ссылка на продавца внутри Offer
const sellerLd = () => ({ '@type': 'Organization', '@id': ORG_ID, name: BRAND, legalName: LEGAL_NAME, taxID: INN, url: SITE + '/' });
// Условия возврата — ровно то, что написано на странице vozvrat.html (7 дней, обратная доставка за счёт покупателя).
// ReturnFeesCustomerResponsibility не требует returnShippingFeesAmount (в отличие от ReturnShippingFees).
const returnPolicyLd = () => ({ '@type': 'MerchantReturnPolicy', applicableCountry: 'RU',
  returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow', merchantReturnDays: 7,
  returnMethod: 'https://schema.org/ReturnByMail',
  returnFees: 'https://schema.org/ReturnFeesCustomerResponsibility', merchantReturnLink: SITE + '/vozvrat.html' });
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
const ORG_PAGES = new Set(['index.html', 'marketplace.html', 'calculator.html', 'o-kompanii.html', 'equipment/goszakupki.html', 'equipment/uchebnyj-stanok-trud-tochka-rosta.html', 'equipment/zakupka-do-300-tys-pp-1875.html',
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
  applyOriginTexts();
  applyDelivery();
  console.log('Реквизиты: подвалов обновлено ' + footers + ', страниц с Organization ' + orgs);
}


// --- видимые тексты о стране производства (утверждены владельцем) ---
const T_MACHINE_RU = 'Станок поставляется в заводской комплектации. По запросу собираем в России версию под ваши задачи: с другим рабочим ходом, дополнительными опциями и доработкой под требования заказчика';
const T_MACHINE_EN = 'The machine is supplied in the factory configuration. On request, we assemble a version in Russia for your tasks: with a different working travel, additional options and customization to the customer' + "'" + 's requirements.';
const T_CAT_RU = 'Станки в каталоге произведены в Китае. Часть из них мы поставляем в сборе, часть приходит комплектами, а потом мы собираем и дооснащаем их в России под требования заказчика: под нестандартный рабочий ход, с дополнительными опциями, под особые условия работы.';
const T_CAT_EN = 'The machines in the catalog are manufactured in China. Some of them we supply assembled, some arrive as kits, and then we assemble and equip them in Russia to the customer' + "'" + 's requirements: for a non-standard working travel, with additional options, for special operating conditions.';
const ORIGIN_A = '<!-- ORIGIN:START (генерируется scripts/site-info.js) -->';
const ORIGIN_B = '<!-- ORIGIN:END -->';
const ORIGIN_RE = new RegExp('\\n?' + '\\s*' + ORIGIN_A.replace(/[()]/g, '\\$&') + '[\\s\\S]*?' + ORIGIN_B, 'g');

// Фраза о заводской комплектации и сборке в России — сразу под таблицей характеристик карточки станка (русские карточки)
function machineNoteHtml(m, lang) {
  if (!SHOW_ORIGIN_TEXT || !m || m.cat !== 'machines' || isCnc3040(m) || !countryOf(m)) return '';
  const t = lang === 'en' ? T_MACHINE_EN : T_MACHINE_RU;
  return '\n            ' + ORIGIN_A + '\n            <p class="origin-note">' + t + '</p>\n            ' + ORIGIN_B;
}

// Видимый текст о станках на странице каталога: показывается, когда выбрана категория «Станки».
// Блок и его скрипт ставятся в конце сборки на marketplace.html (ru) и en/marketplace.html (en). Остальные языки не трогаем.
const CAT_A = '<!-- ORIGIN-CAT:START (генерируется scripts/site-info.js) -->';
const CAT_B = '<!-- ORIGIN-CAT:END -->';
const CAT_NOTE_A = '<!-- ORIGIN-CAT-NOTE:START (генерируется scripts/site-info.js) -->';
const CAT_NOTE_B = '<!-- ORIGIN-CAT-NOTE:END -->';
const CAT_JS_A = '<!-- ORIGIN-CAT-JS:START (генерируется scripts/site-info.js) -->';
const CAT_JS_B = '<!-- ORIGIN-CAT-JS:END -->';
function catNoteHtml(lang) {
  const t = lang === 'en' ? T_CAT_EN : T_CAT_RU;
  return CAT_NOTE_A + '\n            <p id="machinesOriginNote" class="origin-note" hidden style="margin:0 0 14px;">' + t + '</p>\n            ' + CAT_NOTE_B;
}
function catNoteScript() {
  return CAT_JS_A + "\n<script>(function(){var n=document.getElementById('machinesOriginNote');if(!n)return;function u(){var b=document.querySelector('.categories button.active');n.hidden=!(b&&b.getAttribute('data-cat')==='machines');}document.addEventListener('click',function(){setTimeout(u,0);});window.addEventListener('popstate',u);u();})();<\/script>\n" + CAT_JS_B;
}
function upsertMarked(text, a, b, block, anchorRe, before) {
  const re = new RegExp('\\n?' + '\\s*' + a.replace(/[()]/g, '\\$&') + '[\\s\\S]*?' + b);
  if (re.test(text)) return text.replace(re, () => '\n            ' + block);
  const m = text.match(anchorRe);
  if (!m) return text;
  const i = before ? m.index : m.index + m[0].length;
  return text.slice(0, i) + '\n            ' + block + text.slice(i);
}

function applyOriginTexts() {
  if (!SHOW_ORIGIN_TEXT) return;
  const { SPINDLES } = require(path.join(ROOT, 'data', 'spindles.js'));
  const { MACHINES, CATALOG } = require(path.join(ROOT, 'data', 'catalog.js'));
  const { PRODUCTS } = require(path.join(ROOT, 'data', 'products.js'));
  const byKey = new Map();
  for (const s of SPINDLES) byKey.set('spindles/' + s.slug, Object.assign({ cat: 'spindle' }, s));
  for (const m of MACHINES) byKey.set('machines/' + m.slug, Object.assign({ cat: 'machines' }, m));
  for (const p of PRODUCTS) byKey.set('products/' + p.slug, p);
  for (const c of CATALOG) if (c.slug) byKey.set('catalog/' + c.slug, c);
  let rows = 0, notes = 0;
  // языковые страницы карточек: строка «Country of manufacture: China» только на английских (там таблица на английском)
  for (const [key, item] of byKey) {
    const file = path.join(ROOT, 'en', key + '.html');
    if (!fs.existsSync(file) || isCnc3040(item)) continue;
    const c = countryOf(item);
    const t = fs.readFileSync(file, 'utf8'); let out = t;
    out = out.replace(ORIGIN_RE, '');
    if (c && /<table class="specs">[\s\S]*?<\/table>/.test(out)) {
      const row = '\n            ' + ORIGIN_A + '\n            <tr><th>Country of manufacture</th><td>China</td></tr>\n            ' + ORIGIN_B;
      out = out.replace(/(<table class="specs">[\s\S]*?)(\n\s*<\/table>)/, (mm, a, b) => a + row + b);
      rows++;
      if (item.cat === 'machines') {
        const note = machineNoteHtml(item, 'en');
        out = out.replace(/(<\/table>)([\s\S]*?<\/div>\s*<\/div>)/, (mm, a, b) => a + note + b);
        notes++;
      }
    }
    if (out !== t) fs.writeFileSync(file, out);
  }
  // каталог: текст о станках
  for (const [rel, lang] of [['marketplace.html', 'ru'], ['en/marketplace.html', 'en']]) {
    const file = path.join(ROOT, rel);
    if (!fs.existsSync(file)) continue;
    let t = fs.readFileSync(file, 'utf8');
    t = upsertMarked(t, CAT_NOTE_A, CAT_NOTE_B, catNoteHtml(lang), /<div class="products-grid"/, true);
    t = upsertMarked(t, CAT_JS_A, CAT_JS_B, catNoteScript(), /<\/body>/, true);
    fs.writeFileSync(file, t);
  }
  console.log('Страна производства: английских карточек со строкой ' + rows + ', с фразой о сборке ' + notes);
}

// --- блок «Доставка» (утверждён владельцем 14.12.2026) ---
// Текст ставится на карточки товаров того же круга, что и строка «Страна производства» (без ПО, роботизированных ячеек и страницы 3040),
// на русские страницы и на английские. Языки kk, uz, hy, ka, ky не трогаем. Блок между маркерами DELIVERY:START/END перезаписывается при каждой сборке.
const DELIVERY_RU = 'Доставка по всей России и в страны СНГ, по запросу отправляем в любую страну мира. Основные службы доставки СДЭК и DPD, с ними у нас заключены договоры. В зависимости от региона также отправляем через ПЭК и «Энергию». Стоимость и сроки зависят от города и размеров груза, рассчитаем их при оформлении заказа';
const DELIVERY_EN = 'Delivery throughout Russia and to the CIS countries; on request we ship to any country in the world. Our main delivery services are CDEK and DPD, with which we have contracts. Depending on the region, we also ship via PEC and Energia. The cost and delivery time depend on the city and the size of the cargo; we will calculate them when the order is placed.';
const DEL_A = '<!-- DELIVERY:START (генерируется scripts/site-info.js) -->';
const DEL_B = '<!-- DELIVERY:END -->';
const DEL_RE = new RegExp('\\n?[ \\t]*' + DEL_A.replace(/[()]/g, '\\$&') + '[\\s\\S]*?' + DEL_B, 'g');
function deliveryBlock(lang, indent) {
  const h = lang === 'en' ? 'Delivery' : 'Доставка';
  const txt = lang === 'en' ? DELIVERY_EN : DELIVERY_RU;
  return '\n' + indent + DEL_A + '\n' + indent + '<div class="delivery-note">\n' + indent + '    <h2>' + h + '</h2>\n' + indent + '    <p>' + txt + '</p>\n' + indent + '</div>\n' + indent + DEL_B;
}
// Раздел «Доставка» на странице «О компании»
const ABOUT_DELIVERY = [
  'Отправляем товары во все регионы России и в страны СНГ. По запросу организуем доставку в любую страну мира.',
  'Основные транспортные компании: СДЭК и DPD, с ними у нас заключены договоры.',
  'В зависимости от региона и размеров груза также работаем с ПЭК и «Энергией».',
  'Стоимость и сроки доставки рассчитываем индивидуально под ваш город и заказ'
];
function aboutDeliveryBlock() {
  return DEL_A + '\n        <h2>Доставка</h2>\n' + ABOUT_DELIVERY.map(s => '        <p>' + s + '</p>').join('\n') + '\n        ' + DEL_B;
}

function applyDelivery() {
  const { SPINDLES } = require(path.join(ROOT, 'data', 'spindles.js'));
  const { MACHINES, CATALOG } = require(path.join(ROOT, 'data', 'catalog.js'));
  const { PRODUCTS } = require(path.join(ROOT, 'data', 'products.js'));
  const byKey = new Map();
  for (const s of SPINDLES) byKey.set('spindles/' + s.slug, Object.assign({ cat: 'spindle' }, s));
  for (const m of MACHINES) byKey.set('machines/' + m.slug, Object.assign({ cat: 'machines' }, m));
  for (const p of PRODUCTS) byKey.set('products/' + p.slug, p);
  for (const c of CATALOG) if (c.slug) byKey.set('catalog/' + c.slug, c);
  let ru = 0, en = 0;
  for (const [key, item] of byKey) {
    if (isCnc3040(item) || !countryOf(item)) continue;
    for (const lang of ['ru', 'en']) {
      const file = lang === 'ru' ? path.join(ROOT, key + '.html') : path.join(ROOT, 'en', key + '.html');
      if (!fs.existsSync(file)) continue;
      const t = fs.readFileSync(file, 'utf8');
      let out = t.replace(DEL_RE, '');
      const tbl = /<table class="specs">[\s\S]*?<\/table>/.exec(out);
      if (!tbl) { if (out !== t) fs.writeFileSync(file, out); continue; }
      let pos = tbl.index + tbl[0].length;
      // если сразу после таблицы стоит фраза о комплектации станка — блок доставки идёт после неё
      const after = out.slice(pos);
      const om = /^\s*<!-- ORIGIN:START[\s\S]*?<!-- ORIGIN:END -->/.exec(after);
      if (om) pos += om[0].length;
      const indent = key.startsWith('spindles/') ? '    ' : '        ';
      out = out.slice(0, pos) + deliveryBlock(lang, indent) + out.slice(pos);
      if (out !== t) fs.writeFileSync(file, out);
      if (lang === 'ru') ru++; else en++;
    }
  }
  // страница «О компании»
  const about = path.join(ROOT, 'o-kompanii.html');
  if (fs.existsSync(about)) {
    const t = fs.readFileSync(about, 'utf8');
    let out = t.replace(DEL_RE, '').replace(/\n{3,}(?=[ \t]*<h2>Полезные страницы)/g, '\n\n');
    const anchor = '        <h2>Полезные страницы</h2>';
    const i = out.indexOf(anchor);
    if (i >= 0) out = out.slice(0, i) + aboutDeliveryBlock() + '\n' + out.slice(i);
    if (out !== t) fs.writeFileSync(about, out);
  }
  console.log('Доставка: русских карточек ' + ru + ', английских ' + en);
}

module.exports = { SITE, BRAND, LEGAL_NAME, SHORT_NAME, INN, OGRNIP, EMAIL, ADDRESS, PHONES, organizationLd, sellerLd, returnPolicyLd,
  decorateProduct, countryOf, originRowHtml, machineNoteHtml, SHOW_ORIGIN_TEXT, applySiteInfo };
