'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const { productSearchMatch, productSearchSlug } = require(path.join(ROOT, 'data/product-search.js'));
const { SPINDLES, spindleTitle } = require(path.join(ROOT, 'data/spindles.js'));
const { MACHINES, CATALOG } = require(path.join(ROOT, 'data/catalog.js'));
const { PRODUCTS, PRODUCT_CATS } = require(path.join(ROOT, 'data/products.js'));

const CAT_LABELS = {
  machines: 'Станки',
  spindle: 'Шпиндели',
  kits: 'Комплекты «шпиндель + частотник»',
  vfd: 'Частотные преобразователи',
  lasers: 'Лазерные граверы и маркеры',
  co2: 'Запчасти для CO2-лазеров',
  drives: 'Сервоприводы и шаговые с обратной связью',
  controllers: 'Контроллеры ЧПУ',
  rotary: 'Поворотные оси (4-я ось)',
  tools: 'Фрезы и инструмент',
  mechanics: 'Механика и направляющие',
  electronics: 'Электроника',
  consumables: 'Расходники',
  software: 'ПО и аксессуары'
};

function haystack(p) {
  return [p.searchText, p.title, p.sku, p.id, p.desc, p.cat, CAT_LABELS[p.cat]].filter(Boolean).join(' ');
}

const products = [];
for (const p of PRODUCTS) {
  const specText = (p.specs || []).map(row => Array.isArray(row) ? row.join(' ') : row).join(' ');
  products.push({
    sku: p.sku, title: p.title, cat: p.cat, desc: p.short || '',
    searchText: [p.title, p.sku, productSearchSlug(p.id), productSearchSlug(p.slug), p.brand, p.model, p.name, p.short, p.desc, specText].filter(Boolean).join(' ')
  });
}
for (const c of CATALOG) {
  products.push(Object.assign({}, c, {
    searchText: [c.title, c.sku, c.id, c.short, c.desc, c.cat].filter(Boolean).join(' ')
  }));
}
for (const s of SPINDLES) {
  products.unshift({
    sku: s.sku, title: spindleTitle(s), cat: 'spindle', desc: s.short,
    searchText: [spindleTitle(s), s.sku, productSearchSlug(s.id), productSearchSlug(s.slug), s.brand, s.model, s.name, s.short,
      (s.description || []).join(' '),
      s.specs && Object.keys(s.specs).map(k => s.specs[k]).join(' ')
    ].filter(Boolean).join(' ')
  });
}
for (const m of MACHINES) {
  products.unshift({
    sku: m.sku, title: m.title, cat: 'machines', desc: m.short || m.desc || '',
    searchText: [m.title, m.sku, productSearchSlug(m.id), productSearchSlug(m.slug), m.short, m.desc,
      m.specs && Object.keys(m.specs).map(k => m.specs[k]).join(' ')
    ].filter(Boolean).join(' ')
  });
}

function oldMatch(q, p) {
  q = q.trim().toLowerCase().replace(/^арт(икул)?\.?\s*/, '');
  if (!q) return true;
  return (p.sku && p.sku.includes(q)) || (p.title && p.title.toLowerCase().includes(q)) || (p.desc && p.desc.toLowerCase().includes(q));
}

function count(query, cat, mode) {
  return products.filter(p => {
    if (cat && cat !== 'all' && p.cat !== cat) return false;
    return mode === 'old' ? oldMatch(query, p) : productSearchMatch(query, haystack(p));
  });
}

function show(query, cat) {
  const o = count(query, cat, 'old');
  const n = count(query, cat, 'new');
  const skus = n.map(p => p.sku).join(', ');
  console.log(`Q=${JSON.stringify(query)} cat=${cat || 'all'}: old=${o.length} new=${n.length}${n.length && n.length <= 12 ? ' ['+skus+']' : ''}`);
  return { o, n };
}

let failed = 0;
function assert(cond, msg) {
  if (!cond) { failed++; console.error('FAIL:', msg); }
  else console.log('OK:', msg);
}

// Мощность из данных шпинделя: «3,0 кВт» → [3], «3–3,5 кВт» → [3, 3.5], «0,3 кВт» → [0.3]
function powerKw(s) {
  return (String((s.specs && s.specs.power) || '').match(/\d+(?:[.,]\d+)?/g) || [])
    .map(n => Number(n.replace(',', '.')));
}
// Шпиндели, у которых в мощности есть kw: «3–3,5 кВт» тоже подходит под запрос «3 кВт»
const spindlesWith = kw => SPINDLES.filter(s => powerKw(s).includes(kw)).map(s => s.sku).sort();
// Шпиндели только с этой мощностью: «0,3 кВт», «2,2 кВт», «3,5 кВт» не должны находиться запросом «3 кВт»
const spindlesOnly = kw => SPINDLES.filter(s => {
  const v = powerKw(s);
  return v.length === 1 && v[0] === kw;
}).map(s => s.sku).sort();
const skusOf = list => list.map(p => p.sku).sort();

// Проверки по мощности сверяются с данными карточек, а не с жёстким списком артикулов:
// новых шпинделей на те же киловатты со временем становится больше.
const kw3 = spindlesWith(3);
const r = show('3 квт', 'spindle');
assert(kw3.length > 0, 'в данных есть шпиндели на 3 кВт: ' + kw3.join(', '));
assert(skusOf(r.n).join() === kw3.join(),
  `«3 квт» находит все шпиндели с мощностью 3 кВт (${kw3.join(', ')}), получено: ${skusOf(r.n).join(', ')}`);

for (const q of ['3квт', '3 кВт', '3kw', '3.0 кВт', '3.0kW', '3.0 kw']) {
  const n = count(q, 'spindle', 'new');
  assert(skusOf(n).join() === kw3.join(), `«${q}» → шпиндели 3 кВт (получено ${skusOf(n).join(', ')})`);
}

// Десятичная запятая в адресе страницы («…-0-3kw» = 0,3 кВт) не должна давать совпадений по мощности
const kw03 = spindlesOnly(0.3);
const kw22 = spindlesOnly(2.2);
const kw35 = spindlesOnly(3.5);
assert(kw03.length > 0 && !r.n.some(p => kw03.includes(p.sku)),
  '«3 кВт» не находит шпиндели 0,3 кВт: ' + kw03.join(', '));
assert(kw22.length > 0 && !count('2 квт', 'spindle', 'new').some(p => kw22.includes(p.sku)),
  '«2 кВт» не находит шпиндели 2,2 кВт: ' + kw22.join(', '));
assert(!r.n.some(p => kw35.includes(p.sku)), '«3 кВт» не находит шпиндели 3,5 кВт: ' + kw35.join(', '));

const mm = count('3 квт', 'all', 'new');
assert(!mm.some(p => p.sku === '30010'), '«3 квт» does not match 3 mm end mill');
assert(kw3.every(sku => mm.some(p => p.sku === sku)), '«3 квт» в общем поиске находит все шпиндели 3 кВт');
assert(!mm.some(p => [...kw03, ...kw22, ...kw35].includes(p.sku)),
  '«3 квт» в общем поиске не находит шпиндели 0,3 / 2,2 / 3,5 кВт');

const q22 = show('шпиндель 2.2', 'spindle');
assert(q22.n.length > 0 && q22.n.every(p => kw22.includes(p.sku)),
  '«шпиндель 2.2» находит только шпиндели 2,2 кВт, получено: ' + skusOf(q22.n).join(', '));

const comma = count('2,2', 'spindle', 'new');
const dot = count('2.2', 'spindle', 'new');
assert(comma.length === dot.length && comma.length > 0, `«2,2»=${comma.length} equals «2.2»=${dot.length}`);

const water = show('водяное', 'spindle');
assert(water.n.length > 0, '«водяное» finds water-cooled spindles: ' + water.n.length);

// Карточки с отметкой hidden в content/products не попадают в поиск (и в списки, и в sitemap).
const hiddenSkus = fs.readdirSync(path.join(ROOT, 'content/products'))
  .map(f => JSON.parse(fs.readFileSync(path.join(ROOT, 'content/products', f), 'utf8')))
  .filter(d => d.hidden === true).map(d => d.sku).filter(Boolean);
assert(hiddenSkus.length > 0, 'в content/products есть скрытые карточки: ' + hiddenSkus.length);
assert(!products.some(p => hiddenSkus.includes(p.sku)), 'скрытые карточки не попадают в поиск: ' + hiddenSkus.join(', '));

const laser = show('лазер', 'all');
assert(laser.n.length > 0, '«лазер» finds products: ' + laser.n.length);

const sku = show('20007', 'all');
assert(sku.n.length === 1 && sku.n[0].sku === '20007', 'article 20007');
assert(count('арт. 20007', 'all', 'new').length === 1, 'арт. 20007');

const size1 = count('80x213', 'spindle', 'new');
const size2 = count('80×213', 'spindle', 'new');
const size3 = count('80-213', 'spindle', 'new');
assert(size1.length === 4 && size1.length === size2.length && size2.length === size3.length,
  `sizes 80x213=${size1.length} 80×213=${size2.length} 80-213=${size3.length} [${size1.map(p=>p.sku)}]`);
assert(size1.every(p => ['20001','20002','20003','20024'].includes(p.sku)), '80x213 SKUs');

const yo = productSearchMatch('шпиндель', 'Шпиндель ёлка');
const ye = productSearchMatch('шпиндель', 'Шпиндель елка');
// ё in query
assert(productSearchMatch('чёрный', 'черный шпиндель'), 'ё=е in query');

show('3 квт', 'all');
show('шпиндель 2.2', 'all');
show('водяное', 'all');
show('частотник', 'all');
show('лазер', 'all');
show('20002', 'all');
show('', 'spindle');

console.log('\nTotals: products', products.length, 'spindles', products.filter(p=>p.cat==='spindle').length);

// Служебные поля админки (supplierUrl, package*, costPrice) не должны попадать в данные сайта.
const serviceLeak = [...PRODUCTS, ...CATALOG, ...SPINDLES].filter(x => Object.keys(x).some(k => /supplier|package|cost/i.test(k)));
assert(serviceLeak.length === 0, 'служебные поля закупки, груза и себестоимости не попадают в data/*.js: ' + serviceLeak.map(x => x.sku).join(', '));

// Русская витрина собирает поисковую строку в браузере, а не в сборке, поэтому свёртка
// адресов (productSearchSlug) должна вызываться в самом marketplace.html: без неё запись
// «shpindel-48mm-0-3kw» снова начнёт находить шпиндель на 0,3 кВт по запросу «3 кВт».
const ruMarket = fs.readFileSync(path.join(ROOT, 'marketplace.html'), 'utf8');
const searchBuilders = ruMarket.split('\n').filter(line => /searchText:\s*\[/.test(line));
assert(searchBuilders.length >= 4, 'в русской витрине найдены все сборщики поисковой строки: ' + searchBuilders.length);
const rawSlugLines = searchBuilders.filter(line => /\b[psmc]\.(slug|id)\b/.test(line.replace(/productSearchSlug\([^)]*\)/g, '')));
assert(rawSlugLines.length === 0, 'русская витрина не ищет по «сырому» адресу страницы'
  + (rawSlugLines.length ? ': ' + rawSlugLines.map(l => l.trim().slice(0, 80)).join(' | ') : ''));
assert(/root\.productSearchSlug\s*=/.test(fs.readFileSync(path.join(ROOT, 'data/product-search.js'), 'utf8')),
  'productSearchSlug доступен витрине в браузере');

if (failed) {
  console.error('\nFailed:', failed);
  process.exit(1);
}
console.log('\nAll assertions passed');
