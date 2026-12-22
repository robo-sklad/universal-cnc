'use strict';
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const { productSearchMatch } = require(path.join(ROOT, 'data/product-search.js'));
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
    searchText: [p.title, p.sku, p.id, p.slug, p.brand, p.model, p.name, p.short, p.desc, specText].filter(Boolean).join(' ')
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
    searchText: [spindleTitle(s), s.sku, s.id, s.slug, s.brand, s.model, s.name, s.short,
      (s.description || []).join(' '),
      s.specs && Object.keys(s.specs).map(k => s.specs[k]).join(' ')
    ].filter(Boolean).join(' ')
  });
}
for (const m of MACHINES) {
  products.unshift({
    sku: m.sku, title: m.title, cat: 'machines', desc: m.short || m.desc || '',
    searchText: [m.title, m.sku, m.id, m.slug, m.short, m.desc,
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

// unit-like checks on 3 kW
const expected3kw = ['20007','20008','20033','20035','20037','20039','20040','20048','20049'];
const r = show('3 квт', 'spindle');
assert(r.n.length === expected3kw.length && expected3kw.every(s => r.n.some(p => p.sku===s)), 'new «3 квт» finds current 3 kW spindles, got ' + r.n.map(p=>p.sku));

for (const q of ['3квт', '3 кВт', '3kw', '3.0 кВт', '3.0kW', '3.0 kw']) {
  const n = count(q, 'spindle', 'new');
  assert(n.length === expected3kw.length && expected3kw.every(s => n.some(p => p.sku===s)), `«${q}» → current 3 kW spindles (got ${n.map(p=>p.sku)})`);
}

const mm = count('3 квт', 'all', 'new');
assert(!mm.some(p => p.sku === '30010'), '«3 квт» does not match 3 mm end mill');
assert(mm.some(p => p.sku==='20007') && mm.some(p => p.sku==='20008'), '«3 квт» in all includes 20007 and 20008');
assert(!mm.some(p => p.sku==='20028'), '«3 квт» does not match 3.5 kW 20028');
assert(expected3kw.every(s => mm.some(p => p.sku===s)), '«3 квт» all-catalog includes current 3 kW spindles, got ' + mm.map(p=>p.sku));

const q22 = show('шпиндель 2.2', 'spindle');
assert(q22.o.length === 0, 'old «шпиндель 2.2» misses (not a contiguous substring)');
const expected22 = ['20002','20003','20005','20006','20012','20024','20026','20042','20055','20062'];
assert(q22.n.length === 10 && expected22.every(s => q22.n.some(p => p.sku===s)), 'new «шпиндель 2.2» finds 10 spindles, got ' + q22.n.map(p=>p.sku));

const comma = count('2,2', 'spindle', 'new');
const dot = count('2.2', 'spindle', 'new');
assert(comma.length === dot.length && comma.length > 0, `«2,2»=${comma.length} equals «2.2»=${dot.length}`);

const water = show('водяное', 'spindle');
assert(water.n.length > 0, '«водяное» finds water-cooled spindles: ' + water.n.length);

const vfd = show('частотник', 'all');
assert(vfd.n.length > 0, '«частотник» finds products: ' + vfd.n.map(p=>p.sku));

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

if (failed) {
  console.error('\nFailed:', failed);
  process.exit(1);
}
console.log('\nAll assertions passed');
