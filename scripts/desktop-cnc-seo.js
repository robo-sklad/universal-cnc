#!/usr/bin/env node
// Русские SEO-блоки карточки 4060 и общий раздел настольных фрезерных станков.
// Запуск из корня: node scripts/desktop-cnc-seo.js (без пересборки языковых версий).
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const SITE = 'https://чпу-склад.рф';
const HUB = 'machines/index.html';
const { MACHINES } = require(path.join(ROOT, 'data', 'catalog.js'));

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rub = n => Number(n).toLocaleString('ru-RU').replace(/\u00a0/g, ' ') + ' ₽';
const price = m => m.price > 0 ? rub(m.price) : 'Цена по запросу';
const find = id => MACHINES.find(m => m.id === id);
const is4060 = m => !!m && m.id === 'cnc-4060' && m.slug === 'cnc-4060';
const ld = o => '<script type="application/ld+json">' + JSON.stringify(Object.assign({ '@context': 'https://schema.org' }, o)).replace(/</g, '\\u003c') + '</script>';
const faqLd = faq => ld({ '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
const faqHtml = (faq, title) => `<div class="section" id="faq">
        <h2>${title}</h2>
        <div class="faq">
${faq.map(([q, a]) => `            <details>
                <summary>${esc(q)}</summary>
                <p>${esc(a)}</p>
            </details>`).join('\n')}
        </div>
    </div>`;

function seo4060(m) {
  return {
    title: `Станок ЧПУ 4060 купить — фрезерный станок с ЧПУ, ${price(m)} | ЧПУ-склад`,
    desc: `Фрезерный станок с ЧПУ 4060: рабочее поле ${m.specs.workArea.replace(/\s*×\s*/g, '×')}, шпиндель 1500 Вт. Цена ${price(m)}. Доставка по России через СДЭК, КП для школ и колледжей.`
  };
}
function h1(m) {
  return 'Фрезерный станок с ЧПУ 4060, 1500 Вт';
}

const DELIVERY = 'Доставляем станки по всей России, основные службы доставки — СДЭК и DPD. В зависимости от региона отправляем также через ПЭК и «Энергию». Стоимость и сроки доставки зависят от города и размеров груза: рассчитаем их при оформлении заказа.';
const PAYMENT = 'Для ИП и организаций подготовим коммерческое предложение и счёт по прямому договору. Физические лица могут оформить заказ через корзину или связаться с нами, чтобы получить счёт. Школы, колледжи, техникумы и вузы могут заказать станок по 44-ФЗ или 223-ФЗ.';

function purchaseHtml() {
  return `<div class="section" id="pokupka">
        <h2>Как заказать станок</h2>
        <h3>Доставка по России</h3>
        <p>${DELIVERY} Отправляем также в страны СНГ.</p>
        <h3>Оплата для ИП, организаций и физических лиц</h3>
        <ul>
            <li><strong>ИП и организации:</strong> подготовим коммерческое предложение и счёт по прямому договору.</li>
            <li><strong>Физические лица:</strong> добавьте станок в корзину и отправьте заказ или напишите нам. Счёт можно запросить на организацию или на имя покупателя.</li>
            <li><strong>Школы, колледжи, техникумы и вузы:</strong> поставка по 44-ФЗ и 223-ФЗ. Подробности на <a href="../equipment/goszakupki.html">странице для госзаказчиков</a>.</li>
        </ul>
        <h3>Порядок оформления</h3>
        <ol>
            <li>Выберите станок и нажмите «В корзину» на его странице.</li>
            <li>В <a href="../cart.html">корзине</a> отправьте заказ. В комментарии укажите город доставки и нужную комплектацию.</li>
            <li>Мы свяжемся с вами для подтверждения заказа и рассчитаем стоимость и сроки доставки.</li>
        </ol>
        <p>Можно запросить коммерческое предложение без корзины: <a href="https://wa.me/79619910176">написать в WhatsApp</a>, позвонить по телефону <a href="tel:+79619910176">+7 961 991 01 76</a> или отправить письмо на <a href="mailto:stepmotoren@yandex.ru">stepmotoren@yandex.ru</a>.</p>
    </div>`;
}

const FAQ_CSS = `    <style id="desktop-cnc-css">
        .faq details { border: 1px solid #dde; border-radius: 8px; margin: 8px 0; padding: 10px 14px; background: #fff; }
        .faq summary { font-weight: 600; cursor: pointer; }
        .faq details p { margin: 10px 0 4px; }
        .section h3 { margin-top: 18px; }
    </style>`;

function apply4060(html, m) {
  const seo = seo4060(m);
  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(seo.title)}</title>`);
  out = out.replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="${esc(seo.desc)}">`);
  out = out.replace(/<meta property="og:title" content="[^"]*">/, () => `<meta property="og:title" content="${esc(seo.title)}">`);
  out = out.replace(/<meta property="og:description" content="[^"]*">/, () => `<meta property="og:description" content="${esc(seo.desc)}">`);
  out = out.replace(/<h1>[\s\S]*?<\/h1>/, () => `<h1>${esc(h1(m))}</h1>`);
  out = out.replace(/\n?[ \t]*<!-- DESKTOP-CNC-(?:HEAD|BODY):START -->[\s\S]*?<!-- DESKTOP-CNC-(?:HEAD|BODY):END -->/g, '');

  const s = m.specs;
  const other = find('cnc-3040');
  const nc = find('cnc-4060-nc-studio-2-2kw');
  const faq = [
    ['Сколько стоит фрезерный станок с ЧПУ 4060?', `Станок ЧПУ 4060 со шпинделем 1500 Вт (артикул ${m.sku}) стоит ${price(m)}. Доставку рассчитываем отдельно в зависимости от города и размеров груза.` + (nc ? ` Отдельная версия 4060 со шпинделем 2,2 кВт и управлением NC Studio стоит ${price(nc)}.` : '')],
    ['Какие материалы можно обрабатывать на станке 4060?', `Обрабатываемые материалы: ${s.materials}. Перед запуском шпинделя с водяным охлаждением обязательно включите водяной насос.`],
    ['Что входит в комплектацию станка ЧПУ 4060?', 'Станок поставляется в заводской комплектации: станок со шпинделем 1,5 кВт, шарико-винтовой передачей и профильными рельсами, а также программа управления. К станку прилагается инструкция по сборке и первому запуску в PDF. Защитная кабина в базовую цену не входит и заказывается отдельно.'],
    ['Чем станок 4060 отличается от 3040?', other ? `Оба станка относятся к одной линейке и оснащены шпинделем 1500 Вт с водяным охлаждением. Рабочее поле 4060 — ${s.workArea}, у 3040 — ${other.specs.workArea}. У 4060 двойной привод портала.` : `Рабочее поле станка 4060 — ${s.workArea}.`],
    ['Какая программа нужна для управления станком?', 'Станком управляет программа CNCV4 или OpenBuilds CONTROL. Новичкам рекомендуем начать с CNCV4. Программу, инструкции и видеоуроки можно найти в разделе технической информации на сайте.'],
    ['Доставляете ли вы станок по России?', DELIVERY],
    ['Как оплатить станок: можно ли получить счёт для ИП или организации?', PAYMENT],
    ['Какое питание нужно для подключения?', 'Станок подключается к сети 220 В, к компьютеру — через USB. Используйте заземлённую розетку 220 В.']
  ];

  const blocks = `    <!-- DESKTOP-CNC-BODY:START -->
    <div class="section" id="vybor-4060">
        <h2>Купить фрезерный станок с ЧПУ 4060</h2>
        <h3>Кому подходит станок</h3>
        <p>Настольный фрезерно-гравировальный станок 4060 подойдёт для мастерской, учебного кабинета и малого производства. Его рабочее поле ${s.workArea} больше, чем у станка 3040 той же линейки, поэтому эту модель стоит выбрать, если для ваших деталей нужно больше места. Перед покупкой учтите габариты станка: ${s.machineDims}.</p>
        <h3>Какие материалы обрабатывает</h3>
        <p>На станке 4060 можно фрезеровать и гравировать дерево, фанеру, акрил, ПВХ, алюминий и цветные металлы. Установлен шпиндель мощностью ${s.spindlePower.split(' (')[0]} с водяным охлаждением, обороты — ${s.rpm}.</p>
        <h3>Что входит в комплект</h3>
        <ul>
            <li>Станок в заводской комплектации со шпинделем 1,5 кВт, шарико-винтовой передачей и профильными рельсами.</li>
            <li>Программа управления станком CNCV4 или OpenBuilds CONTROL.</li>
            <li>Инструкция по сборке и первому запуску в PDF.</li>
        </ul>
        <p>Точный состав заводской комплектации уточните у нас перед заказом. Защитная кабина с датчиком открытия заказывается отдельно и не входит в базовую цену. По запросу соберём в России версию под ваши задачи.</p>
        <p>Программы и инструкции: <a href="../equipment/cnc-3040.html">техническая информация по станкам 3040 и 4060</a>.</p>
        <p><a href="./">Сравнить настольные фрезерные станки с ЧПУ 3040 и 4060</a>${nc ? ` · <a href="${esc(nc.slug)}.html">Станок ЧПУ 4060 с NC Studio, 2,2 кВт</a>` : ''}</p>
    </div>
    ${purchaseHtml()}
    ${faqHtml(faq, 'Частые вопросы о станке ЧПУ 4060')}
    <!-- DESKTOP-CNC-BODY:END -->
`;

  let head = [FAQ_CSS, faqLd(faq)];
  const hasProduct = [...out.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].some(x => {
    try { return JSON.stringify(JSON.parse(x[1])).includes('"@type":"Product"'); } catch (e) { return false; }
  });
  if (!hasProduct) {
    head.push(ld({ '@type': 'Product', name: m.title, description: m.short, image: `${SITE}/${m.img}`, sku: m.sku, url: `${SITE}/machines/${m.slug}.html`,
      ...(m.price > 0 ? { offers: { '@type': 'Offer', price: m.price, priceCurrency: 'RUB', availability: 'https://schema.org/InStock', url: `${SITE}/machines/${m.slug}.html` } } : {}) }));
  }
  out = out.replace('</head>', () => `    <!-- DESKTOP-CNC-HEAD:START -->\n${head.join('\n')}\n    <!-- DESKTOP-CNC-HEAD:END -->\n</head>`);
  const anchor = '<p class="card-related"';
  if (!out.includes(anchor)) throw new Error('Не найдено место для блока 4060');
  out = out.replace(anchor, () => blocks.trimStart() + '        ' + anchor);
  return out;
}

function buildHub() {
  const main = ['cnc-3040', 'cnc-4060'].map(find).filter(Boolean);
  const nc = ['cnc-3040-nc-studio-2-2kw', 'cnc-4060-nc-studio-2-2kw'].map(find).filter(Boolean);
  const all = [...main, ...nc];
  if (main.length < 2) throw new Error('Нет данных станков 3040 и 4060');
  const [a, b] = main;
  const url = `${SITE}/machines/`;
  const title = 'Купить фрезерный станок с ЧПУ — настольные станки 3040 и 4060 | ЧПУ-склад';
  const desc = `Настольные фрезерные станки с ЧПУ: сравните 3040 и 4060, характеристики и цены. Обработка дерева, фанеры, пластика и цветных металлов. Доставка по России через СДЭК.`;

  const shortSpindle = m => {
    const v = m.specs.spindlePower || '';
    if (/^1500 Вт/.test(v)) return v;
    const kw = v.match(/(\d+(?:[.,]\d+)?)\s*кВт/);
    return kw ? `${kw[1].replace('.', ',')} кВт (водяное охлаждение)` : v;
  };
  const table = list => {
    const rows = [
      ['Цена', price, true],
      ['Артикул', m => m.sku],
      ['Рабочее поле (XYZ)', m => m.specs.workArea],
      ['Мощность шпинделя', shortSpindle],
      ['Привод осей', m => m.specs.drive],
      ['Направляющие', m => m.specs.rails],
      ['Управление', m => m.specs.control],
      ['Обрабатываемые материалы', m => m.specs.materials],
      ['Габариты станка (Д×Ш×В)', m => m.specs.machineDims],
      ['Вес с упаковкой', m => m.specs.weightPacked]
    ].filter(([, get]) => list.every(m => get(m)));
    return `<div class="hub-table"><table class="hub-compare">
            <thead><tr><th scope="col">Характеристика</th>${list.map(m => `<th scope="col"><a href="${esc(m.slug)}.html">${esc(m.title)}</a></th>`).join('')}</tr></thead>
            <tbody>
${rows.map(([label, get, strong]) => `                <tr><th scope="row">${label}</th>${list.map(m => `<td>${strong ? '<strong>' + esc(get(m)) + '</strong>' : esc(get(m))}</td>`).join('')}</tr>`).join('\n')}
            </tbody>
        </table></div>`;
  };
  const cards = list => `<div class="hub-grid">
${list.map(m => `        <article class="hub-card">
            <a href="${esc(m.slug)}.html"><img src="../${esc(m.img)}" alt="${esc(m.title)}" loading="lazy"></a>
            <h3><a href="${esc(m.slug)}.html">${esc(m.title)}</a></h3>
            <p>${esc(m.short)}.</p>
            <p class="machine-price">${esc(price(m))}</p>
            <a class="hub-btn" href="${esc(m.slug)}.html">Подробнее о станке</a>
        </article>`).join('\n')}
    </div>`;

  const faq = [
    ['Какой настольный фрезерный станок с ЧПУ выбрать: 3040 или 4060?', `Ориентируйтесь на размеры деталей. Рабочее поле 3040 — ${a.specs.workArea}, 4060 — ${b.specs.workArea}. Если ваши заготовки помещаются в поле 3040, подойдёт эта модель; для более крупных деталей выберите 4060. Оба станка в базовой версии оснащены шпинделем 1500 Вт с водяным охлаждением.`],
    ['Сколько стоит купить настольный фрезерный станок с ЧПУ?', all.map(m => `${m.title} — ${price(m)}`).join('; ') + '. Доставка рассчитывается отдельно.'],
    ['Какие материалы обрабатывают эти станки?', `Настольные станки 3040 и 4060 со шпинделем 1500 Вт обрабатывают дерево, фанеру, акрил, ПВХ, алюминий и цветные металлы.`],
    ['Подойдёт ли станок для начинающих?', 'Новичкам рекомендуем начать с программы CNCV4. На сайте есть инструкция по сборке и подключению, памятка по CNCV4 и видеоуроки на русском языке, а также обучение операторов фрезерных станков с ЧПУ.'],
    ['Можно ли купить станок с доставкой в другой город?', DELIVERY],
    ['Как оплатить станок организации или частному покупателю?', PAYMENT],
    ['Можно ли изменить комплектацию станка?', 'Да. По запросу собираем в России версию под ваши задачи: с другим рабочим ходом, дополнительными опциями и доработкой под требования заказчика. Для учебных кабинетов можно заказать защитную кабину с датчиком открытия.']
  ];

  const src = fs.readFileSync(path.join(ROOT, 'machines', 'cnc-4060.html'), 'utf8');
  const analytics = src.slice(src.indexOf('<!-- Yandex.Metrika counter -->'), src.indexOf('</head>')).replace(/<!-- DESKTOP-CNC-HEAD:START -->[\s\S]*?<!-- DESKTOP-CNC-HEAD:END -->/g, '').trim();
  let header = src.match(/<header>[\s\S]*?<\/header>/)[0];
  const plain = fs.readFileSync(path.join(ROOT, 'equipment', 'uchebnyj-stanok-trud-tochka-rosta.html'), 'utf8');
  const lang = plain.match(/<!-- LANG:START[\s\S]*?<!-- LANG:END -->/)[0]
    .replace(`href="uchebnyj-stanok-trud-tochka-rosta.html"`, `href="index.html"`);
  header = header.replace(/<!-- LANG:START[\s\S]*?<!-- LANG:END -->/, () => lang);
  const footer = src.match(/<footer>[\s\S]*?<\/footer>/)[0];
  const cssVer = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'style.css'))).digest('hex').slice(0, 8);

  const schemas = [
    ld({ '@type': 'CollectionPage', name: 'Настольные фрезерные станки с ЧПУ', description: desc, url, inLanguage: 'ru',
      mainEntity: { '@type': 'ItemList', itemListElement: all.map((m, i) => ({ '@type': 'ListItem', position: i + 1, name: m.title, url: `${SITE}/machines/${m.slug}.html` })) } }),
    ld({ '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Главная', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'Товары', item: `${SITE}/marketplace.html` },
      { '@type': 'ListItem', position: 3, name: 'Настольные фрезерные станки с ЧПУ', item: url }
    ] }),
    faqLd(faq)
  ];

  const html = `<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <!-- Сгенерировано scripts/desktop-cnc-seo.js из data/catalog.js → MACHINES -->
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(desc)}">
    <meta name="robots" content="index, follow">
    <link rel="canonical" href="${url}">
    <meta property="og:type" content="website">
    <meta property="og:url" content="${url}">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(desc)}">
    <meta property="og:locale" content="ru_RU">
    <meta property="og:site_name" content="ЧПУ-склад">
    <meta property="og:image" content="${SITE}/${esc(b.img)}">
    <link rel="stylesheet" href="../style.css?v=${cssVer}">
    <style>
        .breadcrumbs { font-size: 0.85rem; color: #666; margin: 10px 0 16px; }
        .breadcrumbs a { color: #0d6efd; text-decoration: none; }
        .section { background: white; border-radius: 12px; padding: 16px 20px; margin: 16px 0; box-shadow: 0 2px 12px rgba(0,0,0,0.06); line-height: 1.6; }
        .section h2 { margin-top: 0; }
        .section ul, .section ol { padding-left: 22px; }
        .section li { margin: 6px 0; }
        .hub-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; margin: 16px 0; }
        .hub-card { background: white; border-radius: 12px; padding: 16px; box-shadow: 0 2px 12px rgba(0,0,0,0.06); }
        .hub-card img { display: block; width: 100%; height: 280px; object-fit: contain; background: #f8f9fa; border-radius: 12px; }
        .hub-card h3 a { color: #0d6efd; text-decoration: none; }
        .machine-price { font-size: 1.5rem; font-weight: bold; color: #0d6efd; margin: 8px 0; }
        .hub-btn { display: inline-block; padding: 10px 18px; border-radius: 8px; background: #0d6efd; color: white; text-decoration: none; }
        .hub-table { overflow-x: auto; }
        .hub-compare { width: 100%; min-width: 520px; border-collapse: collapse; background: white; }
        .hub-compare th, .hub-compare td { text-align: left; padding: 10px; border-bottom: 1px solid #eee; vertical-align: top; }
        .hub-compare thead th { background: #f0f4fa; }
        .hub-compare tbody th { color: #555; font-weight: 500; }
        @media (max-width: 600px) { .hub-grid { grid-template-columns: 1fr; } }
    </style>
${FAQ_CSS}
${schemas.join('\n')}
${analytics}
</head>
<body>
${header}
<main style="max-width:1100px;margin:20px auto;padding:0 16px;">
    <nav class="breadcrumbs" aria-label="Навигация"><a href="../">Главная</a> › <a href="../marketplace.html">Товары</a> › Настольные фрезерные станки с ЧПУ</nav>
    <h1>Настольные фрезерные станки с ЧПУ</h1>
    <div class="section">
        <p>В ЧПУ-склад можно купить настольный фрезерный станок с ЧПУ для мастерской, учебного кабинета и малого производства. Станок работает по управляющей программе и подходит для фрезерования и гравировки. Доставляем оборудование по всей России через СДЭК и другие транспортные компании.</p>
    </div>
    ${cards(main)}
    <div class="section" id="sravnenie">
        <h2>Сравнение станков ЧПУ 3040 и 4060</h2>
        ${table(main)}
    </div>
    <div class="section">
        <h2>Как выбрать фрезерный станок с ЧПУ</h2>
        <ul>
            <li><strong>Размер деталей.</strong> Если деталь помещается в рабочее поле ${a.specs.workArea}, рассмотрите <a href="cnc-3040.html">станок ЧПУ 3040</a>. Для более крупных заготовок подойдёт <a href="cnc-4060.html">станок ЧПУ 4060</a> с рабочим полем ${b.specs.workArea}.</li>
            <li><strong>Материалы.</strong> Обе модели обрабатывают дерево, фанеру, акрил, ПВХ, алюминий и цветные металлы.</li>
            <li><strong>Программа управления.</strong> Основные версии работают с CNCV4 или OpenBuilds CONTROL. Новичкам рекомендуем начать с CNCV4. Также есть версии с NC Studio.</li>
            <li><strong>Место установки.</strong> Подготовьте место для станка и подключение к сети 220 В. Для работы шпинделя с водяным охлаждением перед запуском нужно включить водяной насос.</li>
        </ul>
        <p><a href="../equipment/cnc-3040.html">Техническая информация, инструкции и файлы</a> · <a href="../obuchenie/">Обучение работе на фрезерном станке с ЧПУ</a></p>
    </div>
    ${nc.length ? `<div class="section" id="nc-studio">
        <h2>Версии 3040 и 4060 с NC Studio</h2>
        <p>Отдельные версии этих станков оснащены шпинделем 2,2 кВт, гибридными серводвигателями и управлением NC Studio.</p>
        ${table(nc)}
        <p>${nc.map(m => `<a href="${esc(m.slug)}.html">${esc(m.title)}</a>`).join(' · ')}</p>
    </div>` : ''}
    ${purchaseHtml()}
    ${faqHtml(faq, 'Частые вопросы о настольных фрезерных станках с ЧПУ')}
    <p class="card-related" style="margin:16px 0 0;"><a href="../marketplace.html?cat=machines">Все станки</a> · <a href="../equipment/goszakupki.html">Поставка по 44-ФЗ и 223-ФЗ</a> · <a href="../calculator.html">Калькуляторы ЧПУ</a></p>
</main>
${footer}
</body>
</html>
`;
  fs.writeFileSync(path.join(ROOT, HUB), html);

  const smFile = path.join(ROOT, 'sitemap.xml');
  const sm = fs.readFileSync(smFile, 'utf8');
  if (!sm.includes(`<loc>${url}</loc>`)) {
    const today = new Date().toISOString().slice(0, 10);
    const entry = `  <url>\n    <loc>${url}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.9</priority>\n  </url>\n`;
    if (!sm.includes('  <!-- machines:start -->')) throw new Error('Нет маркера machines:start в sitemap.xml');
    fs.writeFileSync(smFile, sm.replace('  <!-- machines:start -->', () => entry + '  <!-- machines:start -->'));
  }
}

if (require.main === module) {
  const file = path.join(ROOT, 'machines', 'cnc-4060.html');
  const m = find('cnc-4060');
  fs.writeFileSync(file, apply4060(fs.readFileSync(file, 'utf8'), m));
  buildHub();
  console.log('Обновлены machines/cnc-4060.html и machines/index.html');
}

module.exports = { is4060, seo4060, h1, apply4060, buildHub };
