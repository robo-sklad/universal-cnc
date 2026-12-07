/*
 * Товары сайта ЧПУ-склад, кроме шпинделей (шпиндели — data/spindles.js).
 * Используется: marketplace.html (карточки), cart.html (артикулы в корзине и в заказе),
 * scripts/build-spindles.js (проверка артикулов и таблица docs/articles.csv).
 *
 * Артикул (поле sku) — постоянный номер товара из 5 цифр, НЕ меняется и НЕ переиспользуется:
 *   1xxxx — станки (оборудование), 2xxxx — шпиндели, 3xxxx — комплектующие, инструмент, расходники, ПО.
 * Новому товару — следующий свободный номер своей группы (у шпинделей скрипт сборки ставит его сам).
 *
 * Массив CATALOG СГЕНЕРИРОВАН из content/catalog/*.json (scripts/sync-content.js) — вручную не правится (станки MACHINES — по-прежнему здесь).
 * Поля товара marketplace: id (ключ корзины, не менять), sku, title, price (₽), cat, desc, [img], [link].
 */
var MACHINES = [
  {
    id: 'cnc-3040', sku: '10001', slug: 'cnc-3040',
    title: 'Станок ЧПУ 3040, 1500 Вт',
    short: 'Настольный фрезерно-гравировальный станок, рабочее поле 300×400×100 мм',
    price: 199000, cat: 'machines',
    img: 'equipment-data/cnc-3040/main.jpg',
    link: 'machines/cnc-3040.html',
    techLink: 'equipment/cnc-3040.html',
    description: [
      'Настольный фрезерно-гравировальный станок с ЧПУ. Рабочее поле 300×400×100 мм, шпиндель 1500 Вт с водяным охлаждением.',
      'Управление программой CNCV4 или OpenBuilds CONTROL. Подходит для мастерской и малого производства: дерево, фанера, акрил, ПВХ, алюминий и цветные металлы.'
    ],
    specs: {
      workArea: '300 × 400 × 100 мм',
      spindlePower: '1500 Вт (водяное охлаждение)',
      rpm: 'до 24 000 об/мин',
      cooling: 'водяное',
      drive: 'ШВП (шарико-винтовая передача)',
      rails: 'профильные рельсы',
      control: 'программа CNCV4',
      materials: 'дерево, фанера, акрил, ПВХ, алюминий, цветные металлы',
      weightPacked: '≈ 52 кг'
    }
  },
  {
    id: 'cnc-4060', sku: '10002', slug: 'cnc-4060',
    title: 'Станок ЧПУ 4060, 1500 Вт',
    short: 'Настольный фрезерно-гравировальный станок, рабочее поле 400×600×120 мм',
    price: 239000, cat: 'machines',
    img: 'equipment-data/cnc-4060/main.jpg',
    link: 'machines/cnc-4060.html',
    techLink: 'equipment/cnc-3040.html',
    description: [
      'Настольный фрезерно-гравировальный станок с ЧПУ. Рабочее поле 400×600×120 мм, шпиндель 1500 Вт с водяным охлаждением.',
      'Управление программой CNCV4 или OpenBuilds CONTROL. Та же линейка, что и станок ЧПУ 3040, с увеличенным рабочим полем.'
    ],
    specs: {
      workArea: '400 × 600 × 120 мм',
      spindlePower: '1500 Вт (водяное охлаждение)',
      rpm: 'до 24 000 об/мин',
      cooling: 'водяное',
      drive: 'ШВП (шарико-винтовая передача)',
      rails: 'профильные рельсы',
      control: 'программа CNCV4',
      materials: 'дерево, фанера, акрил, ПВХ, алюминий, цветные металлы',
      weightPacked: '≈ 62 кг'
    }
  },
  {
    id: 'cnc-6090fx', sku: '10003', slug: 'cnc-6090fx',
    title: 'Станок ЧПУ 6090FX, 2200 Вт',
    model: '6090FX-2200FN (600×900 мм) с водяным шпинделем 2,2 кВт',
    short: 'Настольный фрезерно-гравировальный станок, рабочее поле 600×900×130 мм, серводвигатели с обратной связью и ШВП 2010',
    price: 559000, cat: 'machines',
    img: 'equipment-data/cnc-6090fx/main.jpg',
    link: 'machines/cnc-6090fx.html',
    techLink: 'equipment-data/cnc-6090fx/passport.html',
    description: [
      'Настольный высокоточный фрезерно-гравировальный станок с ЧПУ. Рабочее поле 600×900×130 мм, шпиндель 2200 Вт с водяным охлаждением, цанга ER20 под хвостовик до 12,7 мм.',
      'Привод осей — гибридные серводвигатели (60 мм, 3,0 Н·м) с обратной связью и прецизионные ШВП 2010, по всем осям квадратные линейные направляющие 20 мм с удлинёнными каретками. Корпус из авиационного алюминиевого сплава Т6.',
      'Управление — автономный контроллер Weihong / DSP, MACH3 или управляющий промышленный ПК с предустановленной системой ЧПУ (для Weihong входит в комплект). Полное техническое описание — в паспорте (PDF) ниже.'
    ],
    specs: {
      workArea: '600 × 900 × 130 мм',
      spindlePower: '2200 Вт (водяное охлаждение), цанга ER20',
      rpm: 'от 2 000 до 24 000 об/мин',
      cooling: 'водяное, две погружные помпы',
      drive: 'гибридные серводвигатели 3,0 Н·м с обратной связью + ШВП 2010',
      rails: 'квадратные линейные рельсы 20 мм, усиленные каретки',
      control: 'Weihong / DSP, MACH3 или промышленный ПК',
      materials: 'дерево, фанера, МДФ, акрил, ПВХ, алюминий, цветные металлы',
      weightPacked: '≈ 210 кг (с упаковкой)'
    }
  }
,
  {
    id: 'cnc-3018-pro', sku: '10004', slug: 'cnc-3018-pro',
    title: 'Станок ЧПУ 3018-PRO, 100 Вт',
    short: 'Настольный фрезерно-гравировальный станок для классов, кружков и небольших мастерских, рабочее поле 300×180×40 мм',
    price: 74900, cat: 'machines',
    img: 'equipment-data/cnc-3018-pro/photo-1.jpg',
    photos: [
      'equipment-data/cnc-3018-pro/photo-1.jpg',
      'equipment-data/cnc-3018-pro/photo-2.jpg',
      'equipment-data/cnc-3018-pro/photo-3.jpg'
    ],
    link: 'machines/cnc-3018-pro.html',
    description: [
      'Настольный фрезерно-гравировальный станок с ЧПУ начального уровня. Рабочее поле 300×180×40 мм, шпиндель 100 Вт, корпус из алюминиевого профиля, вес станка 6,6 кг — помещается на верстак или стол в классе.',
      'Управление — плата GRBL по USB, работа из Candle, LaserGRBL или LightBurn. Подходит для обучения основам ЧПУ, гравировки и раскроя дерева, фанеры, МДФ, акрила, ПВХ, кожи и мягких металлов. Дополнительно ставится лазерный модуль.'
    ],
    specs: {
      workArea: '300 × 180 × 40 мм',
      spindlePower: '100 Вт',
      rpm: 'до 8 000 об/мин',
      drive: 'ШВП по осям X/Y/Z',
      rails: 'круглые направляющие',
      control: 'GRBL (USB)',
      software: 'Candle, LaserGRBL, LightBurn',
      materials: 'дерево, фанера, МДФ, акрил, ПВХ, кожа, ПП, мягкие металлы',
      power: '220 В',
      machineDims: '400 × 300 × 240 мм',
      weightPacked: '6,6 кг (станок); с упаковкой уточняется',
      packageDims: 'уточняется'
    }
  },
  {
    id: 'cnc-4040', sku: '10005', slug: 'cnc-4040',
    title: 'Станок ЧПУ 4040, 2200 Вт',
    short: 'Настольный фрезерно-гравировальный станок с чугунной станиной, рабочее поле 400×400 мм, шпиндель 2,2 кВт с водяным охлаждением',
    price: 289000, cat: 'machines',
    img: 'equipment-data/cnc-4040/photo-1.jpg',
    photos: [
      'equipment-data/cnc-4040/photo-1.jpg',
      'equipment-data/cnc-4040/photo-2.jpg',
      'equipment-data/cnc-4040/photo-3.jpg'
    ],
    link: 'machines/cnc-4040.html',
    description: [
      'Настольный фрезерно-гравировальный станок с ЧПУ на чугунной станине. Рабочее поле 400×400 мм, шпиндель 2200 Вт с водяным охлаждением (0–24 000 об/мин), цанга ER20.',
      'Оси X/Y/Z на квадратных рельсах 20 мм и ШВП: точность позиционирования 0,02 мм, точность гравировки 0,03 мм. Управление — контроллер Weihong (DSP), команды G-code, совместимость с ArtCAM, Type3, MasterCAM и UG.',
      'Мастерским и рекламным производствам: акрил, ПВХ, МДФ, дерево, композит, алюминий и цветные металлы, гравировка по камню. Чугунная станина держит вибрацию на тяжёлых проходах.'
    ],
    specs: {
      workArea: '400 × 400 мм',
      spindlePower: '2200 Вт, цанга ER20 (водяное охлаждение)',
      rpm: '0–24 000 об/мин',
      precision: 'позиционирование 0,02 мм, гравировка 0,03 мм',
      feedRate: 'до 6 000 мм/мин',
      cooling: 'водяное, две помпы',
      drive: 'ШВП, шаговые двигатели',
      rails: 'квадратные рельсы 20 мм по осям X/Y/Z',
      control: 'Weihong (DSP), G-code',
      software: 'ArtCAM, Type3, MasterCAM, UG',
      materials: 'акрил, ПВХ, МДФ, дерево, композит, алюминий, латунь, камень',
      power: '220 В, однофазное',
      weightPacked: '360 кг брутто (340 кг станок)',
      packageDims: '1080 × 860 × 1530 мм'
    }
  },
  {
    id: 'cnc-6090', sku: '10006', slug: 'cnc-6090',
    title: 'Станок ЧПУ 6090, 2200 Вт',
    short: 'Фрезерно-гравировальный станок с чугунной станиной, рабочее поле 600×900 мм, шпиндель 2,2 кВт с водяным охлаждением',
    price: 419000, cat: 'machines',
    img: 'equipment-data/cnc-6090/photo-1.jpg',
    photos: [
      'equipment-data/cnc-6090/photo-1.jpg',
      'equipment-data/cnc-6090/photo-2.jpg',
      'equipment-data/cnc-6090/photo-3.jpg'
    ],
    link: 'machines/cnc-6090.html',
    description: [
      'Фрезерно-гравировальный станок с ЧПУ на чугунной станине. Рабочее поле 600×900 мм, шпиндель 2200 Вт с водяным охлаждением (0–24 000 об/мин), цанга ER20, рабочий стол из нержавеющей стали с Т-пазами.',
      'Оси X/Y/Z на квадратных рельсах 20 мм и ШВП: точность позиционирования 0,03 мм, точность гравировки 0,05 мм. Управление — контроллер Weihong (DSP) или MACH3, команды G-code.',
      'Для рекламных производств и мастерских: акрил, ПВХ, МДФ, дерево, композит, алюминий, латунь, камень. Станок под размер листа 600×900 мм — вывески, таблички, панели, гравировка.'
    ],
    specs: {
      workArea: '600 × 900 мм',
      spindlePower: '2200 Вт, цанга ER20 (водяное охлаждение)',
      rpm: '0–24 000 об/мин',
      precision: 'позиционирование 0,03 мм, гравировка 0,05 мм',
      feedRate: 'до 3 500 мм/мин',
      cooling: 'водяное, две помпы',
      drive: 'ШВП, шаговые двигатели',
      rails: 'квадратные рельсы 20 мм по осям X/Y/Z',
      control: 'Weihong (DSP) или MACH3, G-code',
      software: 'ArtCAM, Type3, MasterCAM, UG',
      materials: 'акрил, ПВХ, МДФ, дерево, композит, алюминий, латунь, камень',
      power: '220 В, однофазное',
      weightPacked: '260 кг брутто (240 кг станок)',
      packageDims: 'уточняется'
    }
  },
  {
    id: 'twotrees-ed1', sku: '10007', slug: 'twotrees-ed1',
    title: 'Станок ЧПУ TwoTrees ED1, 600 Вт, закрытый корпус',
    short: 'Настольный станок с ЧПУ в закрытом корпусе: рабочее поле 300×200×120 мм, автосмена 5 инструментов, шпиндель 600 Вт',
    price: 379000, cat: 'machines',
    img: 'equipment-data/twotrees-ed1/photo-1.jpg',
    photos: [
      'equipment-data/twotrees-ed1/photo-1.jpg',
      'equipment-data/twotrees-ed1/photo-2.jpg',
      'equipment-data/twotrees-ed1/photo-3.jpg'
    ],
    link: 'machines/twotrees-ed1.html',
    description: [
      'Настольный фрезерно-гравировальный станок с ЧПУ в полностью закрытом корпусе. Рабочее поле 300×200×120 мм, шпиндель 600 Вт (0–18 000 об/мин), повторяемость позиционирования ±0,01 мм.',
      'Автоматическая смена инструмента на 5 позиций, датчик автоуровня заготовки, встроенная камера и подсветка рабочей зоны, система фильтрации воздуха и пылеудаления. Управление — сенсорный контроллер, CAM-система WeCarver, работа по Wi-Fi, USB и TF-карте.',
      'Закрытый корпус снижает шум и удерживает стружку и пыль — станок рассчитан на учебные аудитории, лаборатории и мастерские, где важны безопасность и чистота. Опционально — поворотная 4-я ось и лазерный модуль.'
    ],
    specs: {
      workArea: '300 × 200 × 120 мм',
      spindlePower: '600 Вт, цанга ER11 (0,5–6 мм)',
      rpm: '0–18 000 об/мин',
      precision: 'повторяемость ±0,01 мм',
      feedRate: 'до 3 000 мм/мин',
      drive: 'ШВП и рельсовые направляющие, литой алюминиевый корпус',
      rails: 'рельсовые направляющие по осям X/Y/Z',
      control: 'сенсорный контроллер, Wi-Fi / USB / TF',
      software: 'WeCarver CAM, ArtCAM, Fusion 360, Easel, Carveco',
      materials: 'дерево, фанера, МДФ, акрил, ПВХ, карбон, алюминий, медь, латунь, камень, воск',
      power: '220 В',
      machineDims: '630 × 510 × 525 мм',
      weightPacked: '45 кг (станок); с упаковкой уточняется',
      packageDims: 'уточняется'
    }
  }
];

/* CMS:START — сгенерировано scripts/sync-content.js из content/catalog/*.json; правьте карточки в админке или в content/, а не здесь */
var CATALOG = [
  {"id":"frezy-set","sku":"30001","title":"Комплект фрез для ЧПУ (10 шт)","price":4200,"cat":"tools","desc":"По дереву, акрилу, пластику"},
  {"id":"freza-6mm","sku":"30002","title":"Фреза спиральная 6 мм однозаходная","price":890,"cat":"tools","desc":"Для дерева и акрила"},
  {"id":"guides-hgr15","sku":"30003","title":"Линейные направляющие HGR15 комплект","price":9200,"cat":"mechanics","desc":"Для осей X/Y, высокая точность"},
  {"id":"ballscrew-1605","sku":"30004","title":"ШВП 1605 (500 мм) с гайкой","price":6800,"cat":"mechanics","desc":"Шарико-винтовая передача"},
  {"id":"driver-tb6600","sku":"30005","title":"Драйвер шагового двигателя TB6600","price":2900,"cat":"electronics","desc":"4 А, надёжный"},
  {"id":"stepper-nema23","sku":"30006","title":"Шаговый двигатель NEMA 23 (2.8 Нм)","price":4500,"cat":"electronics","desc":"Для станков ЧПУ"},
  {"id":"coolant-5l","sku":"30008","title":"СОЖ для ЧПУ (5 л)","price":1200,"cat":"consumables","desc":"Смазочно-охлаждающая жидкость"},
  {"id":"cncv4","sku":"30009","title":"Программа CNCV4 (расширенная)","price":0,"cat":"software","desc":"Управление станками ЧПУ","link":"program/CNCV4.html"},
  {"id":"freza-3mm","sku":"30010","title":"Фреза концевая 3 мм","price":450,"cat":"tools","desc":"Концевая фреза, диаметр 3 мм"},
  {"id":"coupler","sku":"30011","title":"Муфта соединительная 8x8","price":650,"cat":"mechanics","desc":"Соединительная муфта 8×8 мм"},
  {"id":"controller-grbl","sku":"30012","title":"Контроллер GRBL на Arduino","price":3200,"cat":"electronics","desc":"Контроллер на Arduino с прошивкой GRBL"},
  {"id":"collet-set","sku":"30013","title":"Набор цанг ER11 (13 шт)","price":1800,"cat":"consumables","desc":"Для шпинделей с ER11"},
  {"id":"bit-set","sku":"30014","title":"Набор свёрел для ЧПУ","price":980,"cat":"tools","desc":"Набор свёрел для станков ЧПУ"}
];
/* CMS:END */

// Старые ключи корзины (cart.html) → id товара в каталоге, чтобы в корзине тоже был виден артикул
var CATALOG_ALIASES = { 'guides-hgr': 'guides-hgr15', 'ballscrew': 'ballscrew-1605', 'coolant': 'coolant-5l', 'cncv4-license': 'cncv4' };

// Копирование артикула в буфер обмена (кнопка «Копировать» рядом с артикулом)
function copySku(sku, btn) {
  function done() {
    if (!btn) return;
    var old = btn.getAttribute('data-label') || btn.textContent;
    btn.setAttribute('data-label', old);
    btn.textContent = 'Скопировано';
    setTimeout(function () { btn.textContent = old; }, 1500);
  }
  function fallback() {
    var t = document.createElement('textarea');
    t.value = sku; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(t); done();
  }
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(sku).then(done, fallback);
  else fallback();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MACHINES: MACHINES, CATALOG: CATALOG, CATALOG_ALIASES: CATALOG_ALIASES };
}
