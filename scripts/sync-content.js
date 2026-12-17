#!/usr/bin/env node
/*
 * Синхронизация карточек из админки (content/*) в файлы данных сайта.
 *
 *   content/spindles/*.json  → data/spindles.js  (SPINDLES)
 *   content/products/*.json  → data/products.js  (PRODUCTS)
 *   content/catalog/*.json   → data/catalog.js   (CATALOG, простые позиции без своей страницы)
 *
 * JSON-файлы правит админка (robo-sklad/sklad-admin) или человек/бот в pull request.
 * Скрипт вызывается из `node scripts/build-spindles.js`, отдельно запускать не нужно.
 *
 * Что делает:
 *   - собирает карточки, сортирует по артикулу (порядок на сайте = порядок артикулов);
 *   - у новой карточки сам ставит артикул (следующий свободный номер своей группы: 2xxxx — шпиндели,
 *     3xxxx — товары и простые позиции), id и slug (латиницей из названия);
 *   - цену в долларах у шпинделей считает сам: рубли ÷ 95, округление до целого;
 *   - главное фото = первое в списке photos; пути приводятся к виду images/файл.jpg (без «/» в начале);
 *   - карточки с отметкой archived: true на сайт не попадают (страница удаляется), но артикул остаётся занятым;
 *   - карточки с отметкой hidden: true тоже не попадают в списки, поиск, sitemap и фид, но их страница остаётся
 *     как заглушка «Товар временно недоступен» со ссылкой на каталог (scripts/build-spindles.js, шаг 9);
 *   - ведёт content/sku-registry.json: все когда-либо выданные артикулы, чтобы номер удалённой карточки
 *     не выдали повторно.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CONTENT = path.join(ROOT, 'content');
const USD_RATE = 95; // рублей за доллар для цены «/ N $» у шпинделей
const SPEC_KEYS = ['power', 'voltage', 'current', 'frequency', 'rpm', 'collet', 'cooling', 'bearings', 'size', 'weight', 'warranty'];
const OPTIONAL_SPECS = new Set(['warranty']);

const fail = msg => { throw new Error('Админка/content: ' + msg); };
const str = v => (v == null ? '' : String(v).trim());
const list = v => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]).map(str).filter(Boolean);

const TR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
const slugify = s => str(s).toLowerCase().replace(/[а-яё]/g, c => TR[c]).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');

const normPhoto = p => str(p).replace(/^\/+/, '');
const normPhotos = v => {
  const seen = new Set();
  return list(v).map(normPhoto).filter(p => p && !seen.has(p) && seen.add(p));
};

function readCollection(name) {
  const dir = path.join(CONTENT, name);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(file => {
    const full = path.join(dir, file);
    let data;
    try { data = JSON.parse(fs.readFileSync(full, 'utf8')); } catch (e) { fail(`${name}/${file}: не читается JSON (${e.message})`); }
    if (!data || typeof data !== 'object' || Array.isArray(data)) fail(`${name}/${file}: ожидался объект`);
    return { file, full, data };
  });
}

// --- занятые артикулы: все карточки, выбывшие шпиндели и реестр ---
const spindlesJs = fs.readFileSync(path.join(ROOT, 'data', 'spindles.js'), 'utf8');
const retiredBlock = (spindlesJs.match(/var SPINDLES_RETIRED = \[([\s\S]*?)\n\];/) || [])[1] || '';
const catalogJs = fs.readFileSync(path.join(ROOT, 'data', 'catalog.js'), 'utf8');
const machineBlock = (catalogJs.match(/var MACHINES = \[([\s\S]*?)\nvar CATALOG|var MACHINES = \[([\s\S]*?)\n\];/) || [])[0] || '';
const registryFile = path.join(CONTENT, 'sku-registry.json');
const used = new Set();
for (const m of retiredBlock.matchAll(/sku:\s*'(\d{5})'/g)) used.add(m[1]);
for (const m of machineBlock.matchAll(/sku:\s*'(\d{5})'/g)) used.add(m[1]);
if (fs.existsSync(registryFile)) for (const s of JSON.parse(fs.readFileSync(registryFile, 'utf8'))) used.add(String(s));

const collections = {
  spindles: readCollection('spindles'),
  products: readCollection('products'),
  catalog: readCollection('catalog')
};
for (const c of Object.values(collections)) for (const e of c) if (str(e.data.sku)) used.add(str(e.data.sku));

function nextSku(group) {
  const nums = [...used].filter(s => s[0] === group).map(Number);
  const n = Math.max(group * 10000, ...nums) + 1;
  if (n > group * 10000 + 9999) fail('закончились артикулы группы ' + group + 'xxxx');
  used.add(String(n));
  return String(n);
}

const takenIds = new Set(), takenSlugs = new Set();
for (const c of Object.values(collections)) for (const e of c) {
  if (str(e.data.id)) takenIds.add(str(e.data.id));
  if (str(e.data.slug)) takenSlugs.add(str(e.data.slug));
}
function uniq(base, taken) {
  let v = base || 'item', i = 2;
  while (taken.has(v)) v = (base || 'item') + '-' + i++;
  taken.add(v);
  return v;
}

const writes = []; // карточки, в которые надо дописать артикул/id/slug
function ensureIds(e, group, titleOf, noSlug) {
  const d = e.data;
  let changed = false;
  if (!str(d.sku)) { d.sku = nextSku(group); changed = true; }
  d.sku = str(d.sku);
  if (!/^\d{5}$/.test(d.sku) || d.sku[0] !== group) fail(`${e.file}: артикул ${d.sku} должен состоять из 5 цифр и начинаться с ${group}`);
  if (!noSlug) {
    if (!str(d.slug)) { d.slug = uniq(slugify(titleOf(d)) || ('item-' + d.sku), takenSlugs); changed = true; }
    d.slug = str(d.slug);
  }
  if (!str(d.id)) { d.id = uniq(noSlug ? (slugify(titleOf(d)) || ('item-' + d.sku)) : d.slug, takenIds); changed = true; }
  d.id = str(d.id);
  if (changed) writes.push(e);
}

function price(e, allowZero) {
  if (allowZero && (e.data.price == null || str(e.data.price) === '')) return 0;
  const p = Number(String(e.data.price).replace(/\s/g, '').replace(',', '.'));
  if (!Number.isFinite(p) || p < 0 || (!allowZero && p <= 0)) fail(`${e.file}: не указана цена (число больше 0)`);
  return Math.round(p);
}
const bySku = (a, b) => a.sku.localeCompare(b.sku);

// --- шпиндели ---
const spindles = collections.spindles.map(e => {
  const d = e.data;
  if (!str(d.model)) fail(`${e.file}: не указана модель`);
  ensureIds(e, '2', x => x.model);
  // «Цена по запросу» (priceOnRequest: true): цена не указывается, на карточке — «Цена по запросу»
  const onRequest = d.priceOnRequest === true;
  const p = price(e, onRequest);
  if (onRequest && p) fail(e.file + ': у шпинделя «по запросу» не должно быть цены');
  const specsIn = d.specs || {};
  const specs = {};
  for (const k of SPEC_KEYS) {
    const v = str(specsIn[k]);
    if (v) specs[k] = v;
    else if (!OPTIONAL_SPECS.has(k)) specs[k] = 'уточнить';
  }
  const photos = normPhotos(d.photos);
  const out = {
    archived: d.archived === true,
    item: {
      id: d.id, sku: d.sku, slug: d.slug, brand: str(d.brand) || 'Другие модели (производитель уточняется)',
      model: str(d.model), name: str(d.name) || str(d.model), short: str(d.short) || str(d.name) || str(d.model),
      price: p, priceUsd: Math.round(p / USD_RATE),
      specs, img: photos[0] || '', photos,
      description: list(d.description), applications: list(d.applications),
      notes: (Array.isArray(d.notes) ? d.notes : []).map(n => ({ date: str(n && n.date), text: str(n && n.text) })).filter(n => n.text),
      clarify: list(d.clarify)
    }
  };
  if (onRequest) out.item.priceOnRequest = true;
  // свой заголовок страницы и фида (seoTitle) — только если задан в карточке
  if (str(d.seoTitle)) out.item.seoTitle = str(d.seoTitle);
  // дополнительные строки характеристик: [[название, значение], ...]
  if (d.hideUnknownSpecs === true) out.item.hideUnknownSpecs = true;
  if (Array.isArray(d.extraSpecs) && d.extraSpecs.length) {
    out.item.extraSpecs = d.extraSpecs.map(r => [str(r && r[0]), str(r && r[1])]).filter(r => r[0] && r[1]);
  }
  // выбор исполнения (мощность, напряжение, обороты) кнопками на странице шпинделя; выбранное исполнение попадает в корзину и запрос цены.
  // choices: { groups: [{ key, name, values: [{ id, label }] }], items: { "<id>-<id>": { code?, price? } } }
  // items — существующие исполнения (ключ = id значений групп через дефис); price — цена исполнения, если известна, иначе цена карточки / «Цена по запросу»
  if (d.choices && typeof d.choices === 'object' && Array.isArray(d.choices.groups) && d.choices.groups.length) {
    const ID = /^[a-z0-9]+$/;
    const groups = d.choices.groups.map((g, i) => {
      const key = str(g && g.key), name = str(g && g.name);
      if (!ID.test(key) || !name) fail(e.file + ': группа выбора ' + (i + 1) + ' без key (латиница/цифры) или name');
      const values = (Array.isArray(g.values) ? g.values : []).map(v => ({ id: str(v && v.id), label: str(v && v.label) }));
      if (!values.length || values.some(v => !ID.test(v.id) || !v.label)) fail(e.file + ': плохие значения в группе выбора «' + name + '»');
      return { key, name, values };
    });
    const items = {};
    for (const [k, v] of Object.entries(d.choices.items || {})) {
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(k) || k.split('-').length !== groups.length) fail(e.file + ': плохой ключ исполнения ' + k);
      k.split('-').forEach((id, gi) => { if (!groups[gi].values.some(x => x.id === id)) fail(e.file + ': исполнение ' + k + ': нет значения ' + id); });
      const it = {};
      if (v && str(v.code)) it.code = str(v.code);
      if (v && v.price != null) { const pv = Math.round(Number(v.price)); if (!(pv > 0)) fail(e.file + ': плохая цена исполнения ' + k); if (onRequest) fail(e.file + ': у шпинделя «по запросу» не должно быть цен исполнений'); it.price = pv; }
      items[k] = it;
    }
    if (!Object.keys(items).length) fail(e.file + ': choices без списка исполнений items');
    out.item.choices = { groups, items };
  }
  // дополнительные разделы: [{ id, title, paragraphs, items: [строка | [ячейки]], table: [[a, b]], head, images: [{ src, alt }] }]
  if (Array.isArray(d.sections) && d.sections.length) {
    out.item.sections = d.sections.map((sec, i) => {
      if (!sec || typeof sec !== 'object' || !str(sec.title)) fail(e.file + ': у раздела ' + (i + 1) + ' нет названия (title)');
      const o = { title: str(sec.title) };
      if (str(sec.id)) o.id = str(sec.id);
      const paragraphs = list(sec.paragraphs);
      if (paragraphs.length) o.paragraphs = paragraphs;
      if (Array.isArray(sec.items) && sec.items.length) o.items = sec.items;
      if (Array.isArray(sec.table)) {
        const t = sec.table.map(r => (Array.isArray(r) ? r.map(str) : [str(r && r.name), str(r && r.value)])).filter(r => r[0]);
        if (t.length) o.table = t;
      }
      if (Array.isArray(sec.head) && sec.head.length) o.head = sec.head.map(str);
      if (Array.isArray(sec.images) && sec.images.length) {
        o.images = sec.images.map(im => ({ src: normPhoto(typeof im === 'string' ? im : im && im.src), alt: str(im && im.alt) })).filter(im => im.src);
      }
      return o;
    });
  }
  return out;
});

// --- товары с карточками ---
const products = collections.products.map(e => {
  const d = e.data;
  if (!str(d.title)) fail(`${e.file}: не указано название`);
  ensureIds(e, '3', x => x.title);
  const photos = normPhotos(d.photos);
  // «Цена по запросу» (priceOnRequest: true): цена не указывается, на карточке вместо оплаты — запрос КП и счёта
  const onRequest = d.priceOnRequest === true;
  if (onRequest && Array.isArray(d.variants) && d.variants.length) fail(`${e.file}: priceOnRequest нельзя сочетать с вариантами (variants)`);
  const out = {
    id: d.id, sku: d.sku, slug: d.slug, cat: str(d.cat), title: str(d.title), short: str(d.short) || str(d.title),
    price: price(e, onRequest), img: photos[0] || '',
    specs: (Array.isArray(d.specs) ? d.specs : []).map(s => [str(s && s.name), str(s && s.value)]).filter(s => s[0] && s[1]),
    description: list(d.description)
  };
  if (onRequest) out.priceOnRequest = true;
  // карточка без языковых версий (на /en/, /kk/ и т.д. не попадает)
  if (d.ruOnly === true) out.ruOnly = true;
  if (str(d.brand)) out.brand = str(d.brand);
  if (str(d.family)) { out.family = str(d.family); if (str(d.familyTitle)) out.familyTitle = str(d.familyTitle); }
  // разделы карточки: [{ id, title, paragraphs: [...], items: [строка | {lead, text}], table: [{name, value}] }]
  if (Array.isArray(d.sections) && d.sections.length) {
    out.sections = d.sections.map((sec, i) => {
      if (!sec || typeof sec !== 'object' || !str(sec.title)) fail(`${e.file}: у раздела ${i + 1} нет названия (title)`);
      const o = { title: str(sec.title) };
      if (str(sec.id)) { if (!/^[a-z0-9-]+$/.test(str(sec.id))) fail(`${e.file}: у раздела ${i + 1} плохой id (латиница, цифры, дефис)`); o.id = str(sec.id); }
      const paragraphs = list(sec.paragraphs);
      if (paragraphs.length) o.paragraphs = paragraphs;
      const items = (Array.isArray(sec.items) ? sec.items : []).map(it => (it && typeof it === 'object') ? { lead: str(it.lead), text: str(it.text) } : { lead: '', text: str(it) }).filter(it => it.text);
      if (items.length) o.items = items;
      const table = (Array.isArray(sec.table) ? sec.table : []).map(r => [str(r && r.name), str(r && r.value)]).filter(r => r[0] && r[1]);
      if (table.length) o.table = table;
      if (!o.paragraphs && !o.items && !o.table) fail(`${e.file}: раздел «${o.title}» пустой`);
      return o;
    });
  }
  if (Array.isArray(d.faq) && d.faq.length) {
    out.faq = d.faq.map((f, i) => {
      if (!f || !str(f.q) || !str(f.a)) fail(`${e.file}: вопрос ${i + 1} без текста вопроса (q) или ответа (a)`);
      return [str(f.q), str(f.a)];
    });
  }
  if (Array.isArray(d.seeAlso) && d.seeAlso.length) {
    out.seeAlso = d.seeAlso.map((l, i) => {
      if (!l || !str(l.title) || !str(l.href)) fail(`${e.file}: ссылка ${i + 1} (seeAlso) без title или href`);
      return { title: str(l.title), href: str(l.href).replace(/^\/+/, '') };
    });
  }
  if (photos.length > 1) out.photos = photos;
  // модификации (кнопки выбора, как группы опций у поставщика); prices — цена каждой модификации в ₽,
  // выбранная модификация попадает в название в корзине и в заказе. Формат:
  // options: { groups: [{ key, name, values: [{ id, label }] }], extras: [{ id, label }] }
  if (d.options && typeof d.options === 'object' && Array.isArray(d.options.groups) && d.options.groups.length) {
    const ID = /^[a-z0-9]+$/;
    const groups = d.options.groups.map((g, i) => {
      const key = str(g && g.key), name = str(g && g.name);
      if (!ID.test(key) || !name) fail(`${e.file}: группа опций ${i + 1} без key (латиница/цифры) или name`);
      const values = (Array.isArray(g.values) ? g.values : []).map(v => { const o = { id: str(v && v.id), label: str(v && v.label) }; if (str(v && v.summary)) o.summary = str(v.summary); if (str(v && v.img)) o.img = normPhoto(v.img); return o; });
      if (!values.length || values.some(v => !ID.test(v.id) || !v.label)) fail(`${e.file}: плохие значения в группе опций «${name}»`);
      return { key, name, values };
    });
    const extras = (Array.isArray(d.options.extras) ? d.options.extras : []).map(x => {
      const o = { id: str(x && x.id), label: str(x && x.label) };
      if (str(x && x.summary)) o.summary = str(x.summary);
      if (x && x.price != null) { const xp = Math.round(Number(x.price)); if (!(xp > 0)) fail(`${e.file}: плохая цена дополнения ${o.id}`); o.price = xp; }
      if (x && Array.isArray(x.only)) o.only = x.only.map(str);
      if (x && x.priceAlone != null) { const pa = Math.round(Number(x.priceAlone)); if (pa > 0) o.priceAlone = pa; }
      return o;
    });
    if (extras.some(x => !ID.test(x.id) || !x.label)) fail(`${e.file}: плохие дополнения в options.extras`);
    out.options = extras.length ? { groups, extras } : { groups };
    // цены модификаций: { "bc-h100": 11700, ... } — ключ = id значений групп через дефис; нет ключа = такой модификации нет
    if (d.options.prices && typeof d.options.prices === 'object') {
      const prices = {};
      for (const [k, v] of Object.entries(d.options.prices)) {
        const pv = Math.round(Number(v));
        if (!/^[a-z0-9-]+$/.test(k) || !(pv > 0)) fail(`${e.file}: плохая цена модификации ${k}`);
        prices[k] = pv;
      }
      out.options.prices = prices;
      const lo = Math.min(...Object.values(prices));
      if (!onRequest && out.price !== lo) out.price = lo; // цена карточки = самая дешёвая модификация («от …»)
    }
  }
  // комплектации с разными ценами (маховик, карта TF, длина контроллера): админка их не редактирует, но при сохранении карточки поле сохраняет
  if (Array.isArray(d.variants) && d.variants.length) {
    const seen = new Set();
    out.variants = d.variants.map((v, i) => {
      if (!v || typeof v !== 'object') fail(`${e.file}: вариант ${i + 1} должен быть объектом`);
      const id = str(v.id), title = str(v.title);
      const vp = Math.round(Number(String(v.price).replace(/\s/g, '').replace(',', '.')));
      if (!id || !/^[a-z0-9-]+$/.test(id)) fail(`${e.file}: у варианта ${i + 1} нет корректного id (латиница, цифры, дефис)`);
      if (seen.has(id)) fail(`${e.file}: повтор id варианта ${id}`);
      seen.add(id);
      if (!title) fail(`${e.file}: у варианта ${id} нет названия`);
      if (!Number.isFinite(vp) || vp <= 0) fail(`${e.file}: у варианта ${id} нет цены`);
      const item = { id, title, price: vp };
      const wh = str(v.wh), tf = str(v.tf), len = str(v.len);
      if (wh) item.wh = wh;
      if (tf) item.tf = tf;
      if (len) item.len = len;
      return item;
    });
    out.price = Math.min(...out.variants.map(v => v.price));
  }
  return { archived: d.archived === true || d.hidden === true, item: out };
});

// --- простые позиции ---
const catalog = collections.catalog.map(e => {
  const d = e.data;
  if (!str(d.title)) fail(`${e.file}: не указано название`);
  ensureIds(e, '3', x => x.title);
  const out = { id: d.id, sku: d.sku, slug: d.slug, title: str(d.title), price: price(e, true), cat: str(d.cat), desc: str(d.desc) };
  out.link = str(d.link) || `catalog/${d.slug}.html`;
  if (d.ruOnly === true) out.ruOnly = true;
  const photo = normPhoto(Array.isArray(d.photos) ? d.photos[0] : d.img);
  if (photo) out.img = photo;
  return { archived: d.archived === true, item: out };
});

// --- запись JSON с новыми артикулами (формат: 2 пробела: 2 пробела) ---
for (const e of writes) fs.writeFileSync(e.full, JSON.stringify(e.data, null, 2) + '\n');
if (writes.length) console.log('Админка: новым карточкам присвоены артикулы/адреса: ' + writes.map(e => `${e.file} → ${e.data.sku} (${e.data.slug})`).join('; '));

// реестр артикулов
const registry = [...used].sort();
const regText = JSON.stringify(registry, null, 2) + '\n';
if (!fs.existsSync(registryFile) || fs.readFileSync(registryFile, 'utf8') !== regText) fs.writeFileSync(registryFile, regText);

// --- запись в data/*.js между маркерами ---
function writeRegion(file, varName, items, source) {
  const full = path.join(ROOT, 'data', file);
  const text = fs.readFileSync(full, 'utf8');
  const body = `/* CMS:START — сгенерировано scripts/sync-content.js из ${source}; правьте карточки в админке или в content/, а не здесь */\n` +
    `var ${varName} = [\n${items.map(i => '  ' + JSON.stringify(i)).join(',\n')}\n];\n/* CMS:END */`;
  let out;
  if (/\/\* CMS:START/.test(text)) {
    out = text.replace(/\/\* CMS:START[\s\S]*?\/\* CMS:END \*\//, () => body);
  } else {
    const start = text.indexOf(`var ${varName} = [`);
    if (start < 0) fail(`в data/${file} нет «var ${varName} = [»`);
    const end = text.indexOf('\n];', start);
    if (end < 0) fail(`в data/${file} не найден конец массива ${varName}`);
    out = text.slice(0, start) + body + text.slice(end + 3);
  }
  if (out !== text) fs.writeFileSync(full, out);
}
const visible = arr => arr.filter(x => !x.archived).map(x => x.item).sort(bySku);
writeRegion('spindles.js', 'SPINDLES', visible(spindles), 'content/spindles/*.json');
writeRegion('products.js', 'PRODUCTS', visible(products), 'content/products/*.json');
writeRegion('catalog.js', 'CATALOG', visible(catalog), 'content/catalog/*.json');
console.log(`Админка → данные сайта: шпинделей ${visible(spindles).length}, товаров ${visible(products).length}, простых позиций ${visible(catalog).length}`);
