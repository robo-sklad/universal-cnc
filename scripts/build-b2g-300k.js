#!/usr/bin/env node
/*
 * Памятка для контрактных управляющих: порядок закупки оборудования
 * стоимостью до 300 000 ₽ по 44-ФЗ и 223-ФЗ (п. 5 ПП РФ от 23.12.2024 № 1875).
 * Запуск из корня: node scripts/build-b2g-300k.js
 * Вызывается из scripts/build-spindles.js до языковой сборки.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SITE = 'https://чпу-склад.рф';
const PAGE_REL = 'equipment/zakupka-do-300-tys-pp-1875.html';
const PAGE_URL = `${SITE}/${PAGE_REL}`;
const OLD_PAGE_REL = 'equipment/stanki-do-300-tys-bez-reestra.html';
const LIMIT = 300000;
const HAN = /[\u3400-\u9fff\uf900-\ufaff]/;
const FORBIDDEN = /OpenBuilds|WorkBee|\bACRO\b|LightBurn|LaserGRBL|\bCandle\b|\bUGS\b|\bbCNC\b|Taobao|Alibaba|AliExpress|ZERO MOVE|vallder|supplierUrl|costPrice/i;

const SPEC_LABELS = [
  ['workArea', 'Рабочее поле'],
  ['swingOverBed', 'Обработка над станиной'],
  ['centerDistance', 'Расстояние между центрами'],
  ['tableSize', 'Размер стола'],
  ['capacity', 'Сечение заготовки'],
  ['spindlePower', 'Мощность шпинделя'],
  ['motorPower', 'Мощность двигателя'],
  ['spindleSpeeds', 'Частота вращения'],
  ['rpm', 'Обороты'],
  ['maxDrilling', 'Сверление до'],
  ['beltSize', 'Размер ленты'],
  ['bladeSize', 'Полотно'],
  ['xTravel', 'Ход X'],
  ['yTravel', 'Ход Y'],
  ['zTravel', 'Ход Z']
];

const esc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmtRub = n => Number(n).toLocaleString('ru-RU').replace(/\u00a0/g, ' ') + ' ₽';
const DESC_MAX = 500;

function decodeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
}

function htmlToPlain(html) {
  return decodeHtml(String(html == null ? '' : html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .trim();
}

function clipDescription(text) {
  const plain = String(text || '').replace(/\s+/g, ' ').trim();
  if (plain.length <= DESC_MAX) return plain;
  let cut = plain.slice(0, DESC_MAX);
  const lastSpace = cut.lastIndexOf(' ');
  if (lastSpace >= 400) cut = cut.slice(0, lastSpace);
  return cut.replace(/[.,;:–—-]+$/, '').trim();
}

function catalogDescription(m) {
  const d = m && m.description;
  if (Array.isArray(d)) return d.filter(Boolean).join(' ');
  if (typeof d === 'string') return d;
  return (m && (m.short || m.desc)) || '';
}

function publicDescriptionFromPage(m) {
  if (!m || !m.slug) return '';
  const file = path.join(ROOT, 'machines', `${m.slug}.html`);
  if (!fs.existsSync(file)) return '';
  const html = fs.readFileSync(file, 'utf8');
  const block = html.match(/<section class="section pay-block"[\s\S]*?<\/section>\s*<div class="section">([\s\S]*?)<\/div>/);
  return block ? htmlToPlain(block[1]) : '';
}

function dropForbiddenSentences(text) {
  if (!FORBIDDEN.test(text)) return text;
  return text.split(/(?<=[.!?])\s+/).filter(s => s && !FORBIDDEN.test(s)).join(' ').trim();
}

function productDescription(m) {
  const fromPage = publicDescriptionFromPage(m);
  const fromCatalog = htmlToPlain(catalogDescription(m));
  let text = fromPage || fromCatalog || htmlToPlain(m.short || '');
  text = dropForbiddenSentences(text);
  if (!text) text = htmlToPlain(m.short || '');
  text = clipDescription(text);
  if (!text) throw new Error('Нет описания станка для JSON-LD: ' + (m.sku || m.slug || m.id));
  return text;
}

function cheapMachines(machines) {
  return machines
    .filter(m => Number(m.price) > 0 && Number(m.price) <= LIMIT)
    .sort((a, b) => Number(a.price) - Number(b.price) || String(a.sku).localeCompare(String(b.sku)));
}

function keySpecs(m) {
  const specs = m.specs || {};
  const rows = [];
  for (const [key, label] of SPEC_LABELS) {
    if (specs[key]) rows.push(`${label}: ${specs[key]}`);
    if (rows.length >= 4) break;
  }
  if (!rows.length && m.short) rows.push(m.short);
  return rows;
}

function cardHtml(m) {
  const href = `../machines/${esc(m.slug)}.html`;
  const img = m.img ? `../${esc(m.img)}` : '';
  const photo = img
    ? `<a class="memo-card-photo" href="${href}"><img src="${img}" alt="${esc(m.title)}" loading="lazy"></a>`
    : `<div class="memo-card-photo memo-card-nophoto">Фото уточняется</div>`;
  const specs = keySpecs(m).map(s => `<li>${esc(s)}</li>`).join('');
  return `            <article class="memo-card">
                ${photo}
                <div class="memo-card-body">
                    <h3><a href="${href}">${esc(m.title)}</a></h3>
                    <p class="memo-card-sku">Артикул ${esc(m.sku)}</p>
                    <p class="memo-card-price">${esc(fmtRub(m.price))}</p>
                    ${m.short ? `<p class="memo-card-short">${esc(m.short)}</p>` : ''}
                    ${specs ? `<ul class="memo-card-specs">${specs}</ul>` : ''}
                    <a class="memo-card-link" href="${href}">Карточка станка</a>
                </div>
            </article>`;
}

const FAQ = [
  {
    q: 'Когда запрет по ПП РФ № 1875 может не применяться при цене до 300 000 ₽?',
    a: 'Пункт 5 постановления Правительства РФ от 23.12.2024 № 1875 устанавливает случаи, когда запрет может не применяться. Это право заказчика при подготовке извещения или документов закупки у единственного поставщика. Подпункт «з» относится к закупке одной единицы стоимостью не более 300 000 ₽. Подпункт «и» относится к закупке, где цена каждой единицы не превышает 300 000 ₽ и соблюдён лимит 1 000 000 ₽ по НМЦК либо по произведению цены единицы на количество.'
  },
  {
    q: 'Чем отличается подпункт «з» от подпункта «и» пункта 5?',
    a: 'Подпункт «з» применяется, если закупается одна единица товара и начальная (максимальная) цена контракта либо цена договора с единственным поставщиком не превышает 300 000 ₽. Подпункт «и» применяется в двух случаях: НМЦК контракта не превышает 1 000 000 ₽ и цена каждой единицы не превышает 300 000 ₽; либо, в том числе при контракте свыше 1 000 000 ₽, цена каждой единицы не превышает 300 000 ₽ и произведение цены единицы на количество по каждому наименованию не превышает 1 000 000 ₽.'
  },
  {
    q: 'Распространяется ли этот порядок на 44-ФЗ и на 223-ФЗ?',
    a: 'Да. Постановление Правительства РФ от 23.12.2024 № 1875 устанавливает национальный режим для закупок по Закону № 44-ФЗ и по Закону № 223-ФЗ. Решение о применении пункта 5 принимает заказчик и отражает его в документах закупки.'
  },
  {
    q: 'Нужна ли реестровая запись, если заказчик применяет пункт 5?',
    a: 'Если заказчик правомерно применяет подпункт «з» или «и» пункта 5, запрет может не применяться. В этом случае отсутствие реестровой записи по постановлению № 719 само по себе не препятствует рассмотрению предложения с товаром иностранного происхождения. Иные требования извещения, описания объекта закупки и расчёта НМЦК сохраняются.'
  },
  {
    q: 'Как проверить код ОКПД2 перед ссылкой на пункт 5?',
    a: 'Заказчик определяет код ОКПД2 и позицию КТРУ по назначению оборудования и сверяет их с приложениями к ПП РФ № 1875. Затем проверяет, не относится ли товар к позициям, для которых пункт 5 прямо исключает ценовые случаи. Для типовых учебных фрезерных и токарных станков позиции приложения № 1 о запрете, как правило, не входят в этот закрытый перечень, однако окончательную квалификацию делает заказчик.'
  },
  {
    q: 'Какие документы готовит поставщик для обоснования НМЦК и технического задания?',
    a: 'ЧПУ-склад готовит три коммерческих предложения на согласованные комплектации, счёт и характеристики оборудования для технического задания. Оснастку, защитную кабину и обучение указываем отдельными строками, чтобы цена единицы станка оставалась проверяемой. Сведения о ценах иных поставщиков и расчёт НМЦК заказчик выполняет самостоятельно.'
  }
];

function jsonLd(obj) {
  return `<script type="application/ld+json">${JSON.stringify(obj)}</script>`;
}

function pageHtml(machines) {
  const title = 'Порядок закупки оборудования до 300 000 ₽ по 44-ФЗ и 223-ФЗ (п. 5 ПП РФ № 1875) | ЧПУ-склад';
  const desc = 'Памятка для контрактных управляющих: когда запрет по п. 5 ПП РФ № 1875 может не применяться при закупке оборудования стоимостью до 300 000 ₽ по 44-ФЗ и 223-ФЗ.';
  const cards = machines.map(cardHtml).join('\n');
  const itemList = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Станки ЧПУ-склад с ценой до 300 000 ₽',
    numberOfItems: machines.length,
    itemListElement: machines.map((m, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: `${SITE}/machines/${m.slug}.html`,
      name: `${m.title} (арт. ${m.sku})`,
      item: {
        '@type': 'Product',
        name: m.title,
        sku: m.sku,
        description: productDescription(m),
        url: `${SITE}/machines/${m.slug}.html`,
        image: m.img ? `${SITE}/${m.img}` : undefined,
        offers: {
          '@type': 'Offer',
          price: m.price,
          priceCurrency: 'RUB',
          availability: 'https://schema.org/InStock',
          url: `${SITE}/machines/${m.slug}.html`
        }
      }
    }))
  };
  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map(item => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a }
    }))
  };
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Главная', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'Для госзаказчиков', item: `${SITE}/equipment/goszakupki.html` },
      { '@type': 'ListItem', position: 3, name: 'Закупка до 300 000 ₽, п. 5 ПП РФ № 1875', item: PAGE_URL }
    ]
  };
  const faqHtml = FAQ.map(item => `            <details>
                <summary>${esc(item.q)}</summary>
                <p>${esc(item.a)}</p>
            </details>`).join('\n');

  return `<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <!-- Сгенерировано scripts/build-b2g-300k.js из data/catalog.js → MACHINES — правьте данные и скрипт, а не этот файл -->
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(desc)}">
    <meta name="keywords" content="порядок закупки оборудования до 300 000 рублей, 44-ФЗ 223-ФЗ ПП РФ 1875, пункт 5 постановление 1875, малая закупка у единственного поставщика, ст. 93 44-ФЗ, учебные станки с ЧПУ для школ и колледжей, НМЦК 300 000">
    <meta name="robots" content="index, follow">
    <link rel="canonical" href="${PAGE_URL}">
    <meta property="og:type" content="website">
    <meta property="og:url" content="${PAGE_URL}">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(desc)}">
    <meta property="og:locale" content="ru_RU">
    <meta property="og:site_name" content="ЧПУ-склад">
    <meta property="og:image" content="${SITE}/equipment/goszakupki-workshop.jpg">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${esc(title)}">
    <meta name="twitter:description" content="${esc(desc)}">
    <meta name="twitter:image" content="${SITE}/equipment/goszakupki-workshop.jpg">
    <link rel="stylesheet" href="../style.css">
    <style>
        body { font-family: system-ui, -apple-system, sans-serif; line-height: 1.65; color: #222; }
        main.memo-page { max-width: 980px; margin: 20px auto; padding: 0 16px 24px; }
        h1 { color: #1a1a1a; font-size: 1.55rem; }
        h2 { color: #1f4e79; margin-top: 1.8em; font-size: 1.2rem; }
        h3 { color: #333; font-size: 1.05rem; }
        .crumbs { font-size: 0.85rem; color: #666; margin: 10px 0 16px; }
        .crumbs a { color: #1f4e79; text-decoration: none; }
        .lead { color: #333; }
        .note { background: #f7f7f8; padding: 14px 16px; border-radius: 6px; margin: 18px 0; border: 1px solid #e2e4e8; color: #333; }
        .contacts { background: #f8f9fa; padding: 18px; border-radius: 8px; margin: 25px 0; border: 1px solid #e6e8eb; }
        .contacts a { font-weight: 600; color: #1f4e79; }
        ul, ol { margin: 10px 0 10px 20px; }
        li { margin-bottom: 6px; }
        a.btn { display: inline-block; margin: 10px 10px 10px 0; padding: 10px 18px; background: #1f4e79; color: white; text-decoration: none; border-radius: 6px; font-weight: 600; }
        .faq details { border: 1px solid #e2e4e8; border-radius: 6px; margin: 8px 0; padding: 10px 14px; background: #fff; }
        .faq summary { font-weight: 600; cursor: pointer; }
        .faq details p { margin: 10px 0 4px; }
        .memo-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 14px; margin: 18px 0 8px; }
        .memo-card { background: #fff; border-radius: 8px; overflow: hidden; border: 1px solid #e2e4e8; display: flex; flex-direction: column; }
        .memo-card-photo { display: flex; align-items: center; justify-content: center; background: #f8f9fa; min-height: 170px; }
        .memo-card-photo img { width: 100%; height: 170px; object-fit: contain; }
        .memo-card-nophoto { color: #888; }
        .memo-card-body { padding: 12px 14px 16px; display: flex; flex-direction: column; gap: 6px; flex: 1; }
        .memo-card h3 { font-size: 0.98rem; margin: 0; line-height: 1.35; }
        .memo-card h3 a { color: #1a1a1a; text-decoration: none; }
        .memo-card-sku { margin: 0; color: #555; font-size: 0.88rem; }
        .memo-card-price { margin: 0; font-size: 1.1rem; font-weight: 700; color: #1f4e79; }
        .memo-card-short { margin: 0; font-size: 0.9rem; color: #444; }
        .memo-card-specs { margin: 4px 0 8px 18px; padding: 0; font-size: 0.86rem; color: #444; }
        .memo-card-link { margin-top: auto; }
        .law-table { width: 100%; border-collapse: collapse; margin: 12px 0 20px; }
        .law-table th, .law-table td { text-align: left; padding: 8px 10px; border: 1px solid #dde; vertical-align: top; }
        .law-table th { background: #f4f6f8; }
        @media (max-width: 640px) {
            .memo-grid { grid-template-columns: 1fr; }
            a.btn { display: block; text-align: center; margin-right: 0; }
            .law-table { display: block; overflow-x: auto; }
        }
    </style>
    ${jsonLd(crumbs)}
    ${jsonLd(faqLd)}
    ${jsonLd(itemList)}
<!-- Yandex.Metrika counter -->
<script type="text/javascript">
    (function(m,e,t,r,i,k,a){
        m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
        m[i].l=1*new Date();
        for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
        k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)
    })(window, document,'script','https://mc.yandex.ru/metrika/tag.js?id=114351392', 'ym');

    ym(114351392, 'init', {ssr:true, webvisor:true, clickmap:true, ecommerce:"dataLayer", referrer: document.referrer, url: location.href, accurateTrackBounce:true, trackLinks:true});
</script>
<noscript><div><img src="https://mc.yandex.ru/watch/114351392" style="position:absolute; left:-9999px;" alt="" /></div></noscript>
<!-- /Yandex.Metrika counter -->
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-F6BS8XZ8VR"></script>
<script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    if (!window.__ga4Init) {
        window.__ga4Init = true;
        gtag('js', new Date());
        gtag('config', 'G-F6BS8XZ8VR');
    }
</script>
</head>
<body>
<header>
    <div class="nav-container">
        <div class="logo">
            <a href="../" style="display:flex;align-items:center;gap:10px;color:inherit;text-decoration:none;"><img src="../logo.jpg" alt="ЧПУ-склад"> ЧПУ-склад</a>
        </div>
        <nav>
            <ul>
                <li><a href="../">Главная</a></li>
                <li><a href="../marketplace.html" class="nav-catalog">Товары</a></li>
                <li><a href="../program.html">Программы</a></li>
                <li><a href="../cart.html">Корзина</a></li>
                <li><a href="../obuchenie/">Обучение</a></li>
            </ul>
        </nav>
    </div>
</header>
    <main class="memo-page">
        <nav class="crumbs" aria-label="Навигация"><a href="../">Главная</a> › <a href="goszakupki.html">Для госзаказчиков</a> › Закупка до 300 000 ₽, п. 5 ПП РФ № 1875</nav>
        <h1>Порядок закупки оборудования стоимостью до 300 000 ₽ по 44-ФЗ и 223-ФЗ (п. 5 ПП РФ № 1875)</h1>
        <p class="lead">Памятка для контрактных управляющих, специалистов контрактных служб и руководителей образовательных и муниципальных учреждений. Текст разъясняет, в каких случаях запрет на допуск иностранной промышленной продукции, установленный постановлением Правительства РФ от 23.12.2024 № 1875, <strong>может не применяться</strong>. Решение принимает заказчик при подготовке извещения или документов закупки у единственного поставщика.</p>

        <div class="note">
            Постановление вступило в силу 1 января 2025 года и применяется в закупках по Закону № 44-ФЗ и Закону № 223-ФЗ. Формулировки ниже сверены с пунктом 5 постановления. Перед размещением закупки заказчику следует сверить текст с действующей редакцией.
        </div>

        <h2 id="punkt-5">Пункт 5 ПП РФ № 1875: когда запрет может не применяться</h2>
        <p>Пункт 5 перечисляет случаи, в которых запрет, предусмотренный пунктом 1 и подпунктом «ж» пункта 4 постановления, <strong>может не применяться</strong> заказчиками. Для оборудования стоимостью до 300 000 ₽ значение имеют подпункты «з» и «и».</p>

        <table class="law-table">
            <tr><th>Норма</th><th>Условия</th></tr>
            <tr>
                <td><strong>Подп. «з» п. 5</strong></td>
                <td>Закупается <strong>1 единица</strong> товара стоимостью <strong>не более 300 000 ₽</strong>: начальная (максимальная) цена контракта (договора) либо цена договора с единственным поставщиком не превышает 300 тыс. рублей. Товар не должен относиться к позициям приложения № 1, для которых этот подпункт прямо не применяется.</td>
            </tr>
            <tr>
                <td><strong>Подп. «и» п. 5</strong></td>
                <td>Запрет может не применяться в одном из двух случаев. Первый: <strong>НМЦК контракта не превышает 1 000 000 ₽</strong> и цена <strong>каждой единицы не превышает 300 000 ₽</strong>. Второй, в том числе при контракте свыше 1 000 000 ₽: цена каждой единицы не превышает 300 000 ₽ и произведение цены единицы на количество по каждому наименованию не превышает 1 000 000 ₽.</td>
            </tr>
        </table>

        <div class="note">
            Если заказчик применяет пункт 5, отсутствие реестровой записи в реестре российской промышленной продукции по постановлению Правительства РФ № 719 не является самостоятельным основанием отклонить предложение. Иные условия извещения, описание объекта закупки и правила расчёта НМЦК сохраняются. Для товаров ограничительного перечня приложения № 2 действуют отдельные правила ограничения.
        </div>

        <h2 id="st-93">Малая закупка у единственного поставщика: п. 4 и п. 5 ч. 1 ст. 93 44-ФЗ</h2>
        <p>По Закону № 44-ФЗ заказчик вправе заключить контракт с единственным поставщиком в случаях части 1 статьи 93. Для небольшой закупки оборудования чаще всего рассматривают пункты 4 и 5. Это отдельный вопрос от пункта 5 ПП РФ № 1875: статья 93 задаёт способ закупки, а постановление № 1875 — национальный режим. Порог 300 000 ₽ на этой странице относится к постановлению № 1875, а не к статье 93.</p>
        <ul>
            <li><strong>Пункт 4 части 1 статьи 93.</strong> Закупка товара, работы или услуги на сумму не более 600 000 ₽. Годовой объём таких закупок не должен превышать 2 000 000 ₽ либо 10% совокупного годового объёма закупок заказчика и не должен составлять более 50 000 000 ₽. Ограничение годового объёма не применяется к закупкам для муниципальных нужд сельских поселений и для непосредственного обеспечения жизнедеятельности населения в сельских населённых пунктах.</li>
            <li><strong>Пункт 5 части 1 статьи 93.</strong> Та же предельная цена контракта 600 000 ₽ для государственных и муниципальных образовательных организаций и других учреждений, перечисленных в этом пункте. Годовой объём — не более 5 000 000 ₽ либо 50% совокупного годового объёма закупок и не более 30 000 000 ₽.</li>
        </ul>
        <p>Станки ЧПУ 3040 (199 000 ₽) и 4060 (239 000 ₽) по цене единицы укладываются и в предел 600 000 ₽ статьи 93, и в порог 300 000 ₽ пункта 5 ПП РФ № 1875. Способ закупки, соблюдение годовых лимитов и применение национального режима определяет заказчик. Перед заключением контракта сверьте действующую редакцию статьи 93.</p>

        <h2 id="poryadok">Памятка контрактному управляющему</h2>
        <ol>
            <li><strong>Определить код ОКПД2 и позицию КТРУ.</strong> Код выбирают по назначению оборудования и обязательным характеристикам. Для учебного фрезерно-гравировального станка часто рассматривают позицию, связанную с деревообработкой; для токарного станка — позицию металлорежущего оборудования. Окончательный выбор делает заказчик.</li>
            <li><strong>Сверить код с приложениями к ПП РФ № 1875.</strong> Нужно установить, применяется ли запрет (приложение № 1), ограничение (приложение № 2) или преимущество. Пункт 5 относится к случаям неприменения запрета.</li>
            <li><strong>Проверить закрытый перечень пункта 5.</strong> Для отдельных позиций приложения № 1 ценовые случаи подпунктов «з» и «и» не действуют. Если товар входит в такой перечень, применяется общий порядок национального режима.</li>
            <li><strong>Сопоставить цену с условиями подпункта.</strong> Для одной единицы стоимостью не более 300 000 ₽ рассматривают подпункт «з». Если единиц несколько, проверяют цену каждой единицы и лимит 1 000 000 ₽ по правилам подпункта «и».</li>
            <li><strong>Указать основание в обосновании.</strong> В документации или в решении о закупке у единственного поставщика заказчик указывает, что запрет не применяется, и ссылается на конкретный подпункт пункта 5 ПП РФ № 1875. Способ закупки выбирает заказчик.</li>
            <li><strong>Собрать сведения для НМЦК и техническое задание.</strong> Цена единицы должна быть определена по правилам соответствующего закона. Характеристики в техническом задании составляют по статье 33 Закона № 44-ФЗ либо по положению о закупке заказчика по Закону № 223-ФЗ.</li>
        </ol>

        <h2>Документы, которые готовит ЧПУ-склад</h2>
        <p>Для заказчика, который уже рассматривает поставку оборудования, мы готовим материалы к прямому договору:</p>
        <ul>
            <li>три коммерческих предложения на согласованные комплектации — для обоснования НМЦК;</li>
            <li>счёт на оплату;</li>
            <li>характеристики выбранной модели для технического задания;</li>
            <li>раздельное указание оснастки, защитной кабины и обучения, если эти позиции нужны учреждению.</li>
        </ul>
        <p>Раздельная комплектация нужна, чтобы цена единицы станка оставалась проверяемой. Если дополнительная позиция включена в цену станка и поднимает её выше 300 000 ₽, условия пункта 5 по цене единицы могут не выполняться. Мы не размещаем описание объекта закупки в ЕИС и не определяем способ закупки за заказчика.</p>
        <p>Общий порядок поставки учебным учреждениям, коды КТРУ и случаи, когда требуется обращение в Минпромторг, изложены на странице <a href="goszakupki.html">для государственных и муниципальных заказчиков</a>.</p>

        <h2 id="katalog">Станки каталога с ценой до 300 000 ₽</h2>
        <p>Ниже приведены станки каталога с числовой ценой больше нуля и не выше 300 000 ₽. Перечень формируется из каталога при сборке сайта. Позиции с ценой по запросу в него не входят. Актуальную цену и комплектацию подтверждаем в коммерческом предложении.</p>
        <p>В перечне моделей: <strong>${machines.length}</strong>.</p>
        <div class="memo-grid">
${cards}
        </div>

        <h2 id="faq">Вопросы контрактного управляющего</h2>
        <div class="faq">
${faqHtml}
        </div>

        <h2 id="kp">Запрос коммерческих предложений</h2>
        <div class="contacts">
            <p>Сообщите учреждение, применяемый закон, выбранную модель и необходимость оснастки, кабины или обучения. Подготовим три коммерческих предложения, счёт и характеристики для технического задания.</p>
            <p><strong>Телефон / WhatsApp:</strong> <a href="https://wa.me/79619910176">+7 961 991 01 76</a></p>
            <p><strong>Почта:</strong> <a href="mailto:stepmotoren@yandex.ru">stepmotoren@yandex.ru</a></p>
        </div>
        <p>
            <a class="btn" href="mailto:stepmotoren@yandex.ru?subject=${encodeURIComponent('Запрос КП: закупка оборудования до 300 000 ₽')}">Направить запрос на почту</a>
        </p>
        <p style="margin-top:30px;">
            <a href="goszakupki.html">← Для государственных и муниципальных заказчиков</a> ·
            <a href="../marketplace.html?cat=machines">Каталог станков</a>
        </p>
    </main>
<footer>
    <p>© 2026 ЧПУ-склад • Все права защищены</p>
    <p>Поддержка: <a href="tel:+79619910176">+7 961 991 01 76</a> (WhatsApp) | <a href="mailto:stepmotoren@yandex.ru">stepmotoren@yandex.ru</a></p>
    <p><a href="../payment-nonresident.html">Оплата и доставка для нерезидентов</a></p>
    <p><a href="../vozvrat.html">Возврат</a></p>
    <p><a href="../obuchenie/">Обучение операторов ЧПУ</a></p>
    <p><a href="goszakupki.html">Госзакупки 44-ФЗ и 223-ФЗ</a></p>
</footer>
</body>
</html>
`;
}

function ensureSitemap() {
  const smFile = path.join(ROOT, 'sitemap.xml');
  let sm = fs.readFileSync(smFile, 'utf8');
  const today = new Date().toISOString().slice(0, 10);
  const block = `  <!-- b2g-300k:start -->
  <url>
    <loc>${PAGE_URL}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>
  <!-- b2g-300k:end -->`;
  sm = sm.replace(/\n?  <url>\n    <loc>https:\/\/чпу-склад\.рф\/equipment\/stanki-do-300-tys-bez-reestra\.html<\/loc>[\s\S]*?<\/url>/g, '');
  if (sm.includes('<!-- b2g-300k:start -->') && sm.includes('<!-- b2g-300k:end -->')) {
    sm = sm.replace(/  <!-- b2g-300k:start -->[\s\S]*?  <!-- b2g-300k:end -->/, block);
  } else if (sm.includes(`${SITE}/equipment/goszakupki.html`)) {
    sm = sm.replace(
      /(  <url>\n    <loc>https:\/\/чпу-склад\.рф\/equipment\/goszakupki\.html<\/loc>[\s\S]*?<\/url>)/,
      `$1\n${block}`
    );
  } else {
    sm = sm.replace('</urlset>', `${block}\n</urlset>`);
  }
  fs.writeFileSync(smFile, sm);
}

function buildB2g300k() {
  const { MACHINES } = require(path.join(ROOT, 'data', 'catalog.js'));
  const machines = cheapMachines(MACHINES);
  if (!machines.length) throw new Error('Нет станков с ценой до 300 000 ₽');
  for (const m of machines) {
    if (!m.slug || !m.sku || !m.title) throw new Error('Неполная карточка станка: ' + JSON.stringify({ id: m.id, sku: m.sku }));
    if (m.img && !/^https?:/.test(m.img) && !fs.existsSync(path.join(ROOT, m.img))) {
      throw new Error('Нет файла фото станка: ' + m.img + ' (' + m.sku + ')');
    }
  }
  const html = pageHtml(machines);
  if (HAN.test(html)) throw new Error('Иероглифы на памятке о закупке до 300 000 ₽');
  if (FORBIDDEN.test(html)) throw new Error('Запрещённое упоминание на памятке о закупке до 300 000 ₽');
  fs.writeFileSync(path.join(ROOT, PAGE_REL), html);
  const oldPage = path.join(ROOT, OLD_PAGE_REL);
  if (fs.existsSync(oldPage)) fs.unlinkSync(oldPage);
  ensureSitemap();
  console.log(`B2G: ${machines.length} станков до ${LIMIT} ₽ → ${PAGE_REL}`);
  return machines;
}

if (require.main === module) buildB2g300k();

module.exports = { buildB2g300k, cheapMachines, LIMIT, PAGE_REL, productDescription };
