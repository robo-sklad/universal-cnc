/*
 * Ключевые слова для фида Google Merchant: заголовки, описания, бренд, MPN, product_detail.
 * Все факты берутся только из данных сайта (data/*.js): мощность, диаметр, охлаждение, напряжение, цанга.
 * Если значение «уточнить» или в нём есть «(уточнить)», оно в заголовок и описание не попадает.
 * Подключается из scripts/build-google-merchant-feed.js. Станок cnc-3040 не обрабатывается (остаётся как был).
 */
'use strict';

const unsure = v => v == null || v === '' || /уточн/i.test(String(v));
const ruNum = s => String(s).replace('.', ',');

// «1.5 кВт» → «1,5 кВт»
function powerKw(spec) {
  if (unsure(spec)) return '';
  const m = String(spec).match(/(\d+(?:[.,]\d+)?)\s*кВт/i);
  return m ? ruNum(m[1]) + ' кВт' : '';
}
// «Ø85 мм, корпус…» / «80×213 мм» → «85 мм» / «80 мм»; квадратные корпуса без круглого диаметра пропускаем
function diameterMm(size) {
  if (unsure(size)) return '';
  const s = String(size);
  let m = s.match(/^Ø\s*(\d+)/);
  if (!m) m = s.match(/^(\d+)\s*[×x]\s*\d+/i);
  return m ? m[1] + ' мм' : '';
}
function voltage(v) {
  if (unsure(v)) return '';
  const m = String(v).match(/^(\d{3})\s*В/);
  return m ? m[1] + ' В' : '';
}
function coolingWord(c) {
  if (unsure(c)) return '';
  if (/^водян/i.test(c)) return 'водяное';
  if (/^воздуш/i.test(c)) return 'воздушное';
  return '';
}
const coolingPhrase = w => (w === 'водяное' ? 'водяное охлаждение' : w === 'воздушное' ? 'воздушное охлаждение' : '');

function cleanBrand(b) {
  if (!b) return '';
  if (/другие|уточн/i.test(b)) return '';
  return String(b).replace(/\s*\(.*\)\s*$/, '').trim();
}

function spindleMpn(model) {
  const m = String(model || '').match(/\b((?:GDZ|THD)-[A-Za-z0-9.\-]+(?:\(\d\))?|THD-\d(?:\.\d)?K)/);
  if (!m) return '';
  return m[1].replace(/\(\d\)$/, '').replace(/-+$/, '');
}

function trim150(t) {
  if (t.length <= 150) return t;
  const cut = t.slice(0, 150);
  return cut.slice(0, cut.lastIndexOf(' ')).replace(/[,\s]+$/, '');
}

/* ---------- шпиндели ---------- */
function spindleParts(s) {
  const sp = s.specs || {};
  const brand = cleanBrand(s.brand) || (/Jingyi/i.test(s.model) ? 'Jingyi' : '');
  const mpn = spindleMpn(s.model);
  return {
    brand, mpn,
    kw: powerKw(sp.power),
    cool: coolingWord(sp.cooling),
    dia: diameterMm(sp.size),
    volt: voltage(sp.voltage),
    collet: unsure(sp.collet) ? '' : String(sp.collet),
    rpm: unsure(sp.rpm) || !/^\d+$/.test(String(sp.rpm)) ? '' : String(sp.rpm).replace(/\B(?=(\d{3})+$)/g, '\u00a0'),
    freq: unsure(sp.frequency) ? '' : String(sp.frequency),
    square: /квадрат/i.test(s.model + ' ' + s.name)
  };
}

function lengthMm(size) {
  const m = String(size || '').match(/^\d+\s*[×x]\s*(\d+)\s*мм/i);
  return m ? m[1] : '';
}

function spindleTitle(s) {
  if (s.seoTitle) return String(s.seoTitle);
  const p = spindleParts(s);
  const kit = /комплект из/i.test(s.model) ? 'комплект с частотником HJ200 и помпой' : '';
  let model = String(s.model).replace(/^Шпиндель\s+/i, '');
  if (p.brand) model = model.replace(new RegExp('^' + p.brand + '\\s*', 'i'), '');
  model = model
    .replace(/\([^)]*\)/g, ' ')            // скобки: воздушное, 380 В, SKF, пуля, 4 подшипника
    .replace(/[—-]\s*комплект.*$/i, ' ')
    .replace(/\d+\s*[×x]\s*\d+/g, ' ')    // габариты: берём из характеристик
    .replace(/Ø\s*\d+/g, ' ')
    .replace(/\d+[.,]\d\s*кВт/gi, ' ')
    .replace(/\bER\d+\b/gi, ' ')
    .replace(/(?:^|\s)\d{3}\s*В(?=\s|$)/g, ' ')
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ').trim();
  if (/^(?:серии \d+|\d+|квадратный)?$/i.test(model) && !/серии/i.test(model)) model = '';
  const head = ['Шпиндель для ЧПУ', p.brand, model].filter(Boolean).join(' ');
  const len = p.square ? '' : lengthMm((s.specs || {}).size);
  const specs = [
    p.kw, p.cool ? coolingPhrase(p.cool) : '',
    p.square ? 'квадратный' : '',
    p.square ? '' : p.dia, p.square ? '' : (len ? 'длина ' + len + ' мм' : ''),
    p.volt, p.collet,
    p.rpm && p.rpm !== '24\u00a0000' ? p.rpm + ' об/мин' : '',
    /SKF/.test(s.model) ? 'подшипники SKF' : '', kit
  ].filter(Boolean);
  return trim150(head + (specs.length ? ' ' + specs.join(', ') : ''));
}

function spindleLead(s) {
  const p = spindleParts(s);
  if (/комплект из/i.test(s.model)) {
    return `Комплект: электрошпиндель для ЧПУ${p.kw ? ' ' + p.kw : ''}${p.cool ? ' (' + coolingPhrase(p.cool) + ')' : ''} с частотным преобразователем (частотником) HJ200 1,5 кВт, погружной помпой, кронштейном и кабелем 3 м.`;
  }
  const bits = [];
  if (p.cool) bits.push(coolingPhrase(p.cool));
  if (p.dia) bits.push('корпус Ø' + p.dia.replace(' мм', '') + ' мм');
  if (p.volt) bits.push(p.volt);
  if (p.collet) bits.push('цанга ' + p.collet);
  if (p.rpm) bits.push(p.rpm + ' об/мин');
  const what = p.square ? 'Квадратный электрошпиндель' : 'Электрошпиндель';
  let t = `${what} для ЧПУ${p.kw ? ' ' + p.kw : ''}`;
  if (bits.length) t += ' (' + bits.join(', ') + ')';
  t += ': фрезерный шпиндель для фрезерных и гравировальных станков с ЧПУ';
  t += p.freq ? `. Питание от частотного преобразователя (частотника), рабочая частота ${p.freq}, сам преобразователь не входит.` : '. Питание от частотного преобразователя (частотника).';
  return t;
}

function spindleType(s) {
  const p = spindleParts(s);
  const c = coolingPhrase(p.cool);
  return 'Станки и комплектующие ЧПУ > Шпиндели для ЧПУ' + (c ? ' > Шпиндели с ' + (p.cool === 'водяное' ? 'водяным' : 'воздушным') + ' охлаждением' : '');
}

const SPEC_LABELS = {
  power: 'Мощность', voltage: 'Напряжение', current: 'Ток', frequency: 'Частота', rpm: 'Обороты, об/мин',
  collet: 'Цанга', cooling: 'Охлаждение', bearings: 'Подшипники', size: 'Размер', weight: 'Вес', warranty: 'Гарантия'
};
function spindleDetails(s) {
  const sp = s.specs || {};
  const out = [];
  for (const k of Object.keys(SPEC_LABELS)) {
    if (unsure(sp[k])) continue;
    out.push(['Характеристики', SPEC_LABELS[k], String(sp[k]).replace(/\s+/g, ' ')]);
  }
  return out;
}

/* ---------- прочие товары ---------- */
const BRANDS = [/ATOMSTACK/i, /Huanyang/i, /RichAuto/i, /Ruida/i];
function productBrand(p) {
  for (const re of BRANDS) { const m = p.title.match(re); if (m) return m[0].toLowerCase() === 'atomstack' ? 'ATOMSTACK' : m[0]; }
  return '';
}
function productMpn(p) {
  if (/RTCP/i.test(p.title) && /Активация/i.test(p.title)) return '';
  const spec = (p.specs || []).find(r => /^Модель$/i.test(r[0]));
  if (spec && /[A-Z]{2,}[-A-Z0-9]*\d/.test(spec[1])) return spec[1];
  const m = p.title.match(/\b(HY\d{2}D\d{3}B|RDC\d{4}\w?|PS070Z301|A11E|A10 Pro V2|A20 Pro V2)\b/);
  return m ? m[1] : '';
}

// Синонимы по категориям: только общеупотребительные названия того же товара.
const CAT_LEAD = {
  lasers: p => /Волоконн/i.test(p.title)
    ? 'Волоконный лазерный маркер (лазерный маркировщик) для маркировки и гравировки металлов.'
    : 'Диодный лазерный гравер (лазерный станок для гравировки) для мастерской.',
  vfd: () => 'Частотный преобразователь (частотник, инвертор VFD) для управления высокооборотным шпинделем ЧПУ.',
  kits: () => 'Комплект электрошпиндель + частотный преобразователь (частотник) для станка ЧПУ.',
  drives: p => /Сервопривод/i.test(p.title)
    ? 'Сервопривод (серводвигатель с драйвером) для станка ЧПУ.'
    : 'Шаговый двигатель с энкодером и драйвером замкнутого контура для станка ЧПУ.',
  controllers: p => /Активация/i.test(p.title) ? '' : /Плата/i.test(p.title)
    ? 'Плата управления станком ЧПУ (контроллер, интерфейс для Mach3).'
    : 'Контроллер ЧПУ (блок управления станком).',
  rotary: () => 'Поворотная ось (4-я ось, ротационная ось) для станка ЧПУ.',
  co2: () => 'Запчасти и комплектующие для CO2-лазерного станка.',
  mechanics: p => /ШВП/i.test(p.title)
    ? 'ШВП (шарико-винтовая пара) для станка ЧПУ.'
    : 'Линейные направляющие (профильные рельсы с каретками) для станка ЧПУ.',
  tools: () => 'Фреза для фрезерного станка с ЧПУ.',
  consumables: () => 'Цанги ER16 для цангового патрона шпинделя ЧПУ.'
};
// Дополнение к заголовку (только если этих слов в нём нет)
function productTitle(p) {
  let t = p.title;
  if (p.cat === 'vfd' && !/частотник/i.test(t)) t = t.replace(/^Частотный преобразователь/, 'Частотный преобразователь (частотник)');
  if (p.cat === 'vfd' && !/шпиндел/i.test(t)) t = t.replace(',', ' для шпинделя ЧПУ,');
  if (p.cat === 'controllers' && !/ЧПУ|Mach3/i.test(t)) t = t.replace(/контроллер/i, m => m + ' ЧПУ');
  return trim150(t);
}
function productDetails(p) {
  return (p.specs || []).filter(r => r && r.length === 2 && !unsure(r[1]))
    .map(r => ['Характеристики', String(r[0]), String(r[1])]);
}

/* ---------- станки (кроме cnc-3040) ---------- */
function machineTitle(m) {
  const title = String(m && m.title != null ? m.title : '').replace(/\s+/g, ' ').trim();
  // Шаблон «Станок ЧПУ фрезерный <модель>…» рассчитан только на карточки вида
  // «Станок ЧПУ 4060, 1500 Вт» / «Фрезерный станок с ЧПУ 3040, …».
  // У остальных станков (токарные, сверлильные, CTMACH и т.д.) модель из этого
  // шаблона не извлекается, и раньше в фид попадало «… undefined». Берём
  // настоящее название карточки — оно же стоит в <h1> страницы.
  const model = (title.match(/ЧПУ\s+(\S+?),/) || [])[1];
  if (!model) return trim150(title);
  const sp = m.specs || {};
  const area = String(sp.workArea || '').replace(/\s+/g, '');
  const kw = (title.match(/(\d{3,4})\s*Вт/) || [])[1];
  const cool = /водян/i.test(sp.cooling || '') ? ', водяное охлаждение' : '';
  return trim150(`Станок ЧПУ фрезерный ${model}${kw ? ' ' + ruNum((kw / 1000).toString()) + ' кВт' : ''}${cool}${area ? ', рабочее поле ' + area.replace(/мм$/, '') + ' мм' : ''}`);
}
function machineLead() {
  return ''; // в описаниях станков нужные слова («фрезерно-гравировальный станок с ЧПУ») уже есть
}
function machineDetails(m) {
  const L = { workArea: 'Рабочее поле', spindlePower: 'Шпиндель', rpm: 'Обороты', cooling: 'Охлаждение', drive: 'Привод осей', rails: 'Направляющие', control: 'Управление', materials: 'Материалы', weightPacked: 'Вес в упаковке' };
  return Object.keys(L).filter(k => !unsure(m.specs && m.specs[k])).map(k => ['Характеристики', L[k], String(m.specs[k])]);
}

module.exports = {
  spindleTitle, spindleLead, spindleType, spindleDetails, spindleParts, spindleMpn, cleanBrand,
  productTitle, productBrand, productMpn, productDetails, CAT_LEAD,
  machineTitle, machineLead, machineDetails
};
