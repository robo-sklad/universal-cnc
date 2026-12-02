/* Блок «Оплатить» на карточках товаров: платёжный QR по ГОСТ Р 56042-2014 и счёт на оплату в PDF.
 * Всё считается в браузере. Реквизиты продавца — data/requisites.json. Пока обязательные поля не заполнены,
 * блок скрыт: ни кнопки, ни QR на странице нет. Без сторонних сервисов (библиотеки лежат в assets/pay/vendor). */
(function () {
  'use strict';
  var script = document.currentScript;
  if (!script) return;
  var ROOT = new URL('../../', new URL(script.src, location.href)).href; // корень сайта
  var BASE = ROOT + 'assets/pay/';

  var REQUIRED = [
    ['name', 'Наименование получателя (ООО / ИП ФИО)'],
    ['inn', 'ИНН'],
    ['account', 'Расчётный счёт (20 цифр)'],
    ['bankName', 'Название банка'],
    ['bic', 'БИК (9 цифр)'],
    ['corrAccount', 'Корреспондентский счёт (20 цифр)'],
    ['vatNote', 'Налоговая пометка («Без НДС»)']
  ];
  var FORMAT = {
    inn: /^(\d{10}|\d{12})$/, kpp: /^\d{9}$/, account: /^\d{20}$/, bic: /^\d{9}$/, corrAccount: /^\d{20}$/
  };

  function clean(v) { return String(v == null ? '' : v).replace(/\|/g, ' ').replace(/\s+/g, ' ').trim(); }
  function digits(v) { return String(v == null ? '' : v).replace(/[\s-]/g, ''); }

  // Возвращает {ok, req, missing:[подписи]}
  function checkRequisites(r) {
    var req = {}, missing = [];
    r = r || {};
    ['name', 'address', 'bankName', 'vatNote', 'phone', 'email', 'ogrn', 'sbpQr'].forEach(function (k) { req[k] = clean(r[k]); });
    ['inn', 'kpp', 'account', 'bic', 'corrAccount'].forEach(function (k) { req[k] = digits(r[k]); });
    REQUIRED.forEach(function (f) {
      var v = req[f[0]];
      if (!v || (FORMAT[f[0]] && !FORMAT[f[0]].test(v))) missing.push(f[1]);
    });
    if (!missing.length) {
      if (!innOk(req.inn)) missing.push('ИНН (не сходится контрольная сумма)');
      if (!accKeyOk(req.account, req.bic.slice(-3))) missing.push('Расчётный счёт (ключ не сходится с БИК)');
      if (!accKeyOk(req.corrAccount, '0' + req.bic.slice(4, 6))) missing.push('Корреспондентский счёт (ключ не сходится с БИК)');
    }
    if (req.kpp && !FORMAT.kpp.test(req.kpp)) missing.push('КПП (9 цифр, или оставить пустым)');
    return { ok: !missing.length, req: req, missing: missing };
  }

  // контрольные суммы: ИНН и ключ счёта (по БИК) — защита от опечатки в реквизитах
  function innOk(v) {
    var d = v.split('').map(Number);
    function k(w) { var s = 0; for (var i = 0; i < w.length; i++) s += w[i] * d[i]; return s % 11 % 10; }
    if (v.length === 10) return k([2, 4, 10, 3, 5, 9, 4, 6, 8]) === d[9];
    return k([7, 2, 4, 10, 3, 5, 9, 4, 6, 8]) === d[10] && k([3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8]) === d[11];
  }
  function accKeyOk(acc, three) {
    var s = three + acc, w = [7, 1, 3], sum = 0;
    for (var i = 0; i < s.length; i++) sum += (Number(s.charAt(i)) * w[i % 3]) % 10;
    return sum % 10 === 0;
  }
  function fmtDate(d) { return ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + d.getFullYear(); }
  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  function fmtDateLong(d) { return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() + ' г.'; }
  function money(kop) { // 1223000 → «12 230,00»
    var r = Math.floor(kop / 100), k = kop % 100;
    return String(r).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + ',' + ('0' + k).slice(-2);
  }
  function rubText(kop) { // «12 230 ₽» либо «12 230,50 ₽»
    var s = money(kop); if (/,00$/.test(s)) s = s.slice(0, -3); return s + '\u00a0₽';
  }
  function copyText(kop) { var r = Math.floor(kop / 100), k = kop % 100; return k ? r + ',' + ('0' + k).slice(-2) : String(r); }

  // ----- сумма прописью -----
  function plural(n, f) { n = Math.abs(n) % 100; var n1 = n % 10; if (n > 10 && n < 20) return f[2]; if (n1 > 1 && n1 < 5) return f[1]; if (n1 === 1) return f[0]; return f[2]; }
  function triple(n, female) {
    var h = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];
    var t = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
    var u = ['', female ? 'одна' : 'один', female ? 'две' : 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять',
      'десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'];
    var o = [h[Math.floor(n / 100)]], r = n % 100;
    if (r < 20) o.push(u[r]); else { o.push(t[Math.floor(r / 10)]); o.push(u[r % 10]); }
    return o.filter(Boolean).join(' ');
  }
  function sumInWords(kop) {
    var rub = Math.floor(kop / 100), k = kop % 100, parts = [];
    if (rub === 0) parts.push('ноль');
    var mil = Math.floor(rub / 1000000), th = Math.floor(rub / 1000) % 1000, un = rub % 1000;
    if (mil) parts.push(triple(mil, false) + ' ' + plural(mil, ['миллион', 'миллиона', 'миллионов']));
    if (th) parts.push(triple(th, true) + ' ' + plural(th, ['тысяча', 'тысячи', 'тысяч']));
    if (un) parts.push(triple(un, false));
    var s = parts.join(' ') + ' ' + plural(rub, ['рубль', 'рубля', 'рублей']) + ' ' + ('0' + k).slice(-2) + ' ' + plural(k, ['копейка', 'копейки', 'копеек']);
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  // ----- номер счёта и назначение платежа -----
  function newNumber(sku, now) {
    var a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = '';
    for (var i = 0; i < 4; i++) r += a.charAt(Math.floor(Math.random() * a.length));
    return String(now.getFullYear()).slice(2) + ('0' + (now.getMonth() + 1)).slice(-2) + ('0' + now.getDate()).slice(-2) + '-' + sku + '-' + r;
  }
  function purposeText(it, num, date, qty, vat) {
    var head = 'Оплата по счёту № ' + num + ' от ' + fmtDate(date) + ' за ';
    var tail = ', ' + qty + ' шт., ' + vat;
    var room = 120 - head.length - tail.length, t = it.title;
    if (t.length > room) t = t.slice(0, Math.max(0, room - 1)).replace(/\s+$/, '') + '…';
    return head + t + tail;
  }
  function newCartNumber(now) {
    var a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = '';
    for (var i = 0; i < 4; i++) r += a.charAt(Math.floor(Math.random() * a.length));
    return String(now.getFullYear()).slice(2) + ('0' + (now.getMonth() + 1)).slice(-2) + ('0' + now.getDate()).slice(-2) + 'K' + r;
  }
  function purposeCart(num, date, qty, vat) {
    var t = 'Оплата по счёту № ' + num + ' от ' + fmtDate(date) + ', товаров ' + qty + ' шт., ' + vat;
    if (t.length > 120) t = t.slice(0, 119).replace(/\s+$/, '') + '…';
    return t;
  }
  function lineKop(it) { return { title: it.title, sku: it.sku || '', qty: it.qty, unitKop: Math.round(it.price * 100), sumKop: Math.round(it.price * 100) * it.qty }; }

  // Строка QR по ГОСТ Р 56042-2014: ST0001 + 2 (UTF-8), разделитель «|»
  function bankQrString(req, kop, purpose) {
    var f = ['ST00012', 'Name=' + req.name, 'PersonalAcc=' + req.account, 'BankName=' + req.bankName, 'BIC=' + req.bic,
      'CorrespAcc=' + req.corrAccount, 'PayeeINN=' + req.inn];
    if (req.kpp) f.push('KPP=' + req.kpp);
    f.push('Sum=' + kop, 'Purpose=' + clean(purpose));
    return f.join('|');
  }

  function qrModel(text) {
    var qr = qrcode(0, 'M'); qr.addData(text, 'Byte'); qr.make(); return qr;
  }
  function qrSvg(text, px) {
    var qr = qrModel(text), n = qr.getModuleCount(), q = 4, d = '';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.isDark(r, c)) d += 'M' + (c + q) + ',' + (r + q) + 'h1v1h-1z';
    var s = n + q * 2;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + s + ' ' + s + '" width="' + px + '" height="' + px + '" shape-rendering="crispEdges" role="img" aria-label="Платёжный QR-код"><rect width="' + s + '" height="' + s + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
  }

  // ----- загрузка файлов -----
  function loadScript(src) {
    return new Promise(function (ok, fail) {
      var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { fail(new Error('Не загрузился ' + src)); };
      document.head.appendChild(s);
    });
  }
  function b64(buf) {
    var b = new Uint8Array(buf), s = '';
    for (var i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function loadFont(name) { return fetch(BASE + 'fonts/' + name).then(function (r) { if (!r.ok) throw new Error('шрифт'); return r.arrayBuffer(); }).then(b64); }

  // ----- PDF -----
  function buildPdf(ctx) {
    var req = ctx.req, jsPDF = window.jspdf.jsPDF;
    return Promise.all([loadFont('DejaVuSans.ttf'), loadFont('DejaVuSans-Bold.ttf')]).then(function (f) {
      var doc = new jsPDF({ unit: 'mm', format: 'a4' });
      doc.addFileToVFS('DejaVuSans.ttf', f[0]); doc.addFont('DejaVuSans.ttf', 'DejaVu', 'normal');
      doc.addFileToVFS('DejaVuSans-Bold.ttf', f[1]); doc.addFont('DejaVuSans-Bold.ttf', 'DejaVu', 'bold');
      var L = 15, R = 195, W = R - L, y = 15;
      function font(b, size) { doc.setFont('DejaVu', b ? 'bold' : 'normal'); doc.setFontSize(size); }
      function wrap(t, w) { return doc.splitTextToSize(String(t), w); }

      // банковский блок
      doc.setLineWidth(0.3); doc.setDrawColor(0);
      var bx = L, c2 = L + 105, c3 = L + 130; // колонки
      var bankLines = wrap(req.bankName, 100);
      var h1 = Math.max(12, 4 + bankLines.length * 4 + 4);
      var h3 = 15;
      doc.rect(bx, y, W, h1 + 11 + h3);
      doc.line(c2, y, c2, y + h1 + 11 + h3);
      doc.line(bx, y + h1, c2, y + h1); doc.line(bx, y + h1 + 11, c2, y + h1 + 11);
      doc.line(c2, y + h1 / 2, R, y + h1 / 2);
      font(false, 9);
      doc.text(bankLines, bx + 2, y + 5);
      font(false, 7); doc.text('Банк получателя', bx + 2, y + h1 - 1.5);
      font(false, 9); doc.text('БИК', c2 + 2, y + 5); doc.text(req.bic, c3 + 2, y + 5);
      doc.text('Сч. №', c2 + 2, y + h1 / 2 + 5); doc.text(req.corrAccount, c3 + 2, y + h1 / 2 + 5);
      var y2 = y + h1;
      doc.line(c2, y2, R, y2);
      doc.text('ИНН ' + req.inn, bx + 2, y2 + 5);
      if (req.kpp) { doc.line(bx + 48, y2, bx + 48, y2 + 11); doc.text('КПП ' + req.kpp, bx + 50, y2 + 5); }
      doc.text('Сч. №', c2 + 2, y2 + 8); doc.text(req.account, c3 + 2, y2 + 8);
      var y3 = y2 + 11;
      font(false, 9); doc.text(wrap(req.name, 100), bx + 2, y3 + 4.5);
      font(false, 7); doc.text('Получатель', bx + 2, y3 + h3 - 1.5);
      y = y3 + h3 + 8;

      font(true, 14);
      doc.text('Счёт на оплату № ' + ctx.number + ' от ' + fmtDateLong(ctx.date), L, y); y += 3;
      doc.setLineWidth(0.6); doc.line(L, y, R, y); y += 7;

      font(false, 9.5);
      function party(label, lines) {
        doc.setFont('DejaVu', 'normal'); doc.text(label, L, y);
        font(true, 9.5);
        var t = wrap(lines, W - 32); doc.text(t, L + 32, y); y += t.length * 4.6 + 2;
      }
      var sup = req.name + ', ИНН ' + req.inn + (req.kpp ? ', КПП ' + req.kpp : '') + (req.ogrn ? ', ' + (/^(ИП|Индивидуальный)/i.test(req.name) ? 'ОГРНИП ' : 'ОГРН ') + req.ogrn : '') +
        (req.address ? ', ' + req.address : '') + ', р/с ' + req.account + ' в ' + req.bankName + ', БИК ' + req.bic + ', к/с ' + req.corrAccount +
        (req.phone ? ', тел. ' + req.phone : '');
      party('Поставщик:', sup);
      var buyer = ctx.buyerName ? ctx.buyerName + (ctx.buyerInn ? ', ИНН ' + ctx.buyerInn : '') : (ctx.buyerInn ? 'ИНН ' + ctx.buyerInn : 'не указан');
      party('Покупатель:', buyer);
      y += 2;

      // таблица (одна или несколько позиций)
      var lines = (ctx.lines && ctx.lines.length) ? ctx.lines : [{
        title: ctx.item.title, sku: ctx.item.sku, qty: ctx.qty, unitKop: ctx.unitKop, sumKop: ctx.sumKop
      }];
      var cols = [L, L + 10, L + 96, L + 114, L + 128, L + 150, R]; // №, наименование, кол-во, ед., цена, сумма
      function need(h) {
        if (y + h < 280) return;
        doc.addPage(); y = 15;
      }
      function drawHead() {
        doc.setLineWidth(0.2); doc.setFillColor(238, 240, 243); doc.setDrawColor(0); doc.setTextColor(0);
        doc.rect(L, y, W, 8, 'FD'); font(true, 8);
        ['№', 'Наименование', 'Кол-во', 'Ед.', 'Цена, руб.', 'Сумма, руб.'].forEach(function (h, i) { doc.text(h, cols[i] + 2, y + 5.3); });
        y += 8;
      }
      drawHead();
      lines.forEach(function (ln, idx) {
        var label = ln.title + (ln.sku ? ' (арт. ' + ln.sku + ')' : '');
        var rowText = wrap(label, cols[2] - cols[1] - 3);
        var rh = Math.max(8, rowText.length * 4.6 + 3.5);
        need(rh + 2);
        if (y < 20) drawHead(); // новая страница — шапка таблицы снова
        var y0 = y;
        doc.setDrawColor(0); doc.rect(L, y, W, rh);
        font(false, 9);
        doc.text(String(idx + 1), cols[0] + 2, y + 5.3); doc.text(rowText, cols[1] + 2, y + 5.3);
        doc.text(String(ln.qty), cols[2] + 2, y + 5.3); doc.text('шт.', cols[3] + 2, y + 5.3);
        doc.text(money(ln.unitKop), cols[5] - 2, y + 5.3, { align: 'right' }); doc.text(money(ln.sumKop), R - 2, y + 5.3, { align: 'right' });
        for (var i = 1; i < 6; i++) doc.line(cols[i], y0, cols[i], y0 + rh);
        y += rh;
      });
      y += 7;
      need(42);
      font(true, 10);
      doc.text('Итого:', R - 45, y, { align: 'right' }); doc.text(money(ctx.sumKop), R, y, { align: 'right' }); y += 5.5;
      font(false, 9.5);
      doc.text('НДС:', R - 45, y, { align: 'right' }); doc.text(req.vatNote, R, y, { align: 'right' }); y += 5.5;
      font(true, 10);
      doc.text('Всего к оплате:', R - 45, y, { align: 'right' }); doc.text(money(ctx.sumKop), R, y, { align: 'right' }); y += 8;
      font(false, 9.5);
      doc.text('Всего наименований ' + lines.length + ', на сумму ' + money(ctx.sumKop) + ' руб.', L, y); y += 5;
      font(true, 9.5);
      var words = wrap(sumInWords(ctx.sumKop) + '. ' + req.vatNote + '.', W);
      doc.text(words, L, y); y += words.length * 4.6 + 2;
      doc.setLineWidth(0.6); doc.line(L, y, R, y); y += 8;

      // QR
      var qr = qrModel(ctx.qrText), n = qr.getModuleCount(), q = 2, size = 52, cell = size / (n + q * 2);
      need(size + 22);
      doc.setFillColor(0, 0, 0);
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.isDark(r, c)) doc.rect(L + (c + q) * cell, y + (r + q) * cell, cell + 0.02, cell + 0.02, 'F');
      var tx = L + size + 8, tw = W - size - 8, ty = y + 5;
      font(true, 10); doc.text('Оплата по QR-коду', tx, ty); ty += 5.5;
      font(false, 9); var h = wrap('Отсканируйте в приложении банка (Оплата по QR / по квитанции). Реквизиты и сумма подставятся автоматически.', tw);
      doc.text(h, tx, ty); ty += h.length * 4.3 + 2;
      font(true, 9); doc.text('К оплате: ' + money(ctx.sumKop) + ' руб.', tx, ty); ty += 5;
      font(false, 8.5); var pp = wrap('Назначение платежа: ' + ctx.purpose, tw); doc.text(pp, tx, ty);
      y += size + 6;

      font(false, 8); doc.setTextColor(100);
      var foot = ['Счёт сформирован автоматически на сайте чпу-склад.рф. Наличие и срок поставки уточняйте у менеджера' +
        (req.phone || req.email ? ': ' + [req.phone, req.email].filter(Boolean).join(', ') : '') + '.'];
      doc.text(wrap(foot[0], W), L, y);
      doc.setProperties({ title: 'Счёт на оплату № ' + ctx.number });
      return doc;
    });
  }

  // ----- интерфейс -----
  var CSS = '.pay-block{background:#fff;border-radius:12px;padding:16px 20px;margin:16px 0;box-shadow:0 2px 12px rgba(0,0,0,.06)}' +
    '.pay-block h2{margin:0 0 12px}.pay-grid{display:flex;gap:24px;flex-wrap:wrap;align-items:flex-start}' +
    '.pay-qr{flex:0 0 auto;text-align:center;max-width:100%}.pay-qr svg{display:block;width:280px;max-width:100%;height:auto;border:1px solid #e5e7eb;border-radius:8px}' +
    '.pay-info{flex:1 1 280px;min-width:0}.pay-sum{font-size:2rem;font-weight:700;color:#0d6efd;margin:4px 0 8px}' +
    '.pay-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:8px 0}.pay-row label{font-size:.9rem;color:#444}' +
    '.pay-block input[type=number],.pay-block input[type=text]{padding:8px 10px;border:1px solid #ccd;border-radius:8px;font-size:1rem;max-width:100%;box-sizing:border-box}' +
    '.pay-block input[type=number]{width:90px}.pay-buyer{width:100%}.pay-buyer-box{margin:8px 0}.pay-buyer-box summary{cursor:pointer;color:#0d6efd}' +
    '.pay-buyer-box .pay-row input{flex:1 1 220px}.pay-btn{padding:10px 18px;border:none;border-radius:8px;cursor:pointer;font-size:.95rem}' +
    '.pay-btn-primary{background:#0d6efd;color:#fff}.pay-btn-sec{background:#f0f2f5;color:#333}.pay-btn[disabled]{opacity:.6;cursor:wait}' +
    '.pay-hint{font-size:.9rem;color:#555;margin:8px 0}.pay-num{font-size:.85rem;color:#666}.pay-err{color:#b42318;font-size:.9rem;margin:6px 0}' +
    '.pay-sbp{margin-top:16px;padding-top:12px;border-top:1px solid #eee}.pay-sbp img{max-width:220px;width:100%;height:auto;border:1px solid #e5e7eb;border-radius:8px}' +
    '@media(max-width:600px){.pay-sum{font-size:1.7rem}.pay-qr{width:100%}.pay-btn{width:100%}}';

  function ensureCss() {
    if (document.getElementById('cnc-pay-css')) return;
    var st = document.createElement('style'); st.id = 'cnc-pay-css'; st.textContent = CSS; document.head.appendChild(st);
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function init(block, req) {
    var item = { sku: block.getAttribute('data-sku'), title: block.getAttribute('data-title'), price: parseFloat(block.getAttribute('data-price')) };
    if (!item.sku || !item.title || !(item.price > 0)) return;
    var unitKop = Math.round(item.price * 100), qty = 1, date = new Date(), number = newNumber(item.sku, date);
    ensureCss();
    block.innerHTML =
      '<h2>Оплатить</h2><div class="pay-grid"><div class="pay-qr" data-qr></div><div class="pay-info">' +
      '<div class="pay-row"><label for="pay-qty">Количество, шт.</label><input id="pay-qty" type="number" min="1" max="999" step="1" value="1" inputmode="numeric"></div>' +
      '<div>К оплате:</div><div class="pay-sum" data-sum></div>' +
      '<div class="pay-row"><button type="button" class="pay-btn pay-btn-sec" data-copy>Скопировать сумму</button></div>' +
      '<p class="pay-hint">Отсканируйте в приложении банка (Оплата по QR / по квитанции). Реквизиты и сумма подставятся автоматически.</p>' +
      '<details class="pay-buyer-box"><summary>Данные покупателя для счёта (необязательно)</summary>' +
      '<div class="pay-row"><input type="text" data-bname placeholder="Организация или ФИО" maxlength="160" autocomplete="organization">' +
      '<input type="text" data-binn placeholder="ИНН" maxlength="12" inputmode="numeric"></div></details>' +
      '<div class="pay-row"><button type="button" class="pay-btn pay-btn-primary" data-pdf>Скачать счёт (PDF)</button></div>' +
      '<div class="pay-err" data-err hidden></div><div class="pay-num" data-num></div></div></div>' +
      '<div class="pay-sbp" data-sbp hidden><strong>Оплата по СБП</strong><p class="pay-hint">Отсканируйте QR в приложении банка и введите сумму вручную: <b data-sbpsum></b></p><img alt="QR СБП" data-sbpimg></div>';
    block.hidden = false;
    var $ = function (s) { return block.querySelector(s); };
    var state = {};
    function purposeNow() { return purposeText(item, number, date, qty, req.vatNote); }
    function render() {
      state.sumKop = unitKop * qty; state.purpose = purposeNow();
      state.qrText = bankQrString(req, state.sumKop, state.purpose);
      $('[data-qr]').innerHTML = qrSvg(state.qrText, 280);
      $('[data-sum]').textContent = rubText(state.sumKop) + (qty > 1 ? ' (' + rubText(unitKop) + ' × ' + qty + ')' : '');
      $('[data-num]').textContent = 'Счёт № ' + number + ' от ' + fmtDate(date);
      $('[data-sbpsum]').textContent = rubText(state.sumKop);
      block.setAttribute('data-sum-kop', state.sumKop); block.setAttribute('data-qr-text', state.qrText);
    }
    function readQty() {
      var v = parseInt($('#pay-qty').value, 10);
      if (!(v >= 1)) v = 1; if (v > 999) v = 999;
      if (v !== qty) { qty = v; number = newNumber(item.sku, date); render(); }
    }
    $('#pay-qty').addEventListener('input', readQty);
    $('#pay-qty').addEventListener('change', function () { readQty(); this.value = qty; });
    $('[data-copy]').addEventListener('click', function () {
      var btn = this, t = copyText(state.sumKop), old = btn.textContent;
      function done() { btn.textContent = 'Скопировано'; setTimeout(function () { btn.textContent = old; }, 1500); }
      function fb() { var a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (e) {} document.body.removeChild(a); done(); }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, fb); else fb();
    });
    $('[data-pdf]').addEventListener('click', function () {
      var btn = this, err = $('[data-err]'), inn = digits($('[data-binn]').value);
      err.hidden = true;
      if (inn && !/^(\d{10}|\d{12})$/.test(inn)) { err.textContent = 'ИНН покупателя: 10 цифр для организации или 12 для ИП и физлица. Или оставьте поле пустым.'; err.hidden = false; return; }
      readQty();
      var old = btn.textContent; btn.disabled = true; btn.textContent = 'Готовим счёт…';
      (window.jspdf ? Promise.resolve() : loadScript(BASE + 'vendor/jspdf.umd.min.js')).then(function () {
        return buildPdf({ req: req, item: item, qty: qty, unitKop: unitKop, sumKop: state.sumKop, number: number, date: date, purpose: state.purpose,
          qrText: state.qrText, buyerName: clean($('[data-bname]').value), buyerInn: inn });
      }).then(function (doc) { doc.save('Schet-' + number + '.pdf'); }).catch(function (e) {
        err.textContent = 'Не удалось сформировать счёт. Попробуйте ещё раз или напишите нам: ' + (req.email || 'stepmotoren@yandex.ru'); err.hidden = false;
        if (window.console) console.error(e);
      }).then(function () { btn.disabled = false; btn.textContent = old; });
    });
    render();
    // место под статический QR СБП: показываем, только если файл существует
    if (req.sbpQr && !/^[a-z]+:|^\/\//i.test(req.sbpQr)) {
      var img = $('[data-sbpimg]');
      img.onload = function () { $('[data-sbp]').hidden = false; };
      img.onerror = function () { $('[data-sbp]').hidden = true; };
      img.src = ROOT + req.sbpQr.replace(/^\/+/, '');
    }
  }


  var pendingCart = null, cartSetter = null;
  function initCart(block, req) {
    ensureCss();
    block.innerHTML =
      '<h2>Оплатить</h2><div class="pay-grid"><div class="pay-qr" data-qr></div><div class="pay-info">' +
      '<div>К оплате:</div><div class="pay-sum" data-sum></div>' +
      '<div class="pay-row"><button type="button" class="pay-btn pay-btn-sec" data-copy>Скопировать сумму</button></div>' +
      '<p class="pay-hint">Отсканируйте в приложении банка (Оплата по QR / по квитанции). Реквизиты и сумма подставятся автоматически. Счёт выписывается на все товары корзины с указанной ценой.</p>' +
      '<details class="pay-buyer-box"><summary>Данные покупателя для счёта (необязательно)</summary>' +
      '<div class="pay-row"><input type="text" data-bname placeholder="Организация или ФИО" maxlength="160" autocomplete="organization">' +
      '<input type="text" data-binn placeholder="ИНН" maxlength="12" inputmode="numeric"></div></details>' +
      '<div class="pay-row"><button type="button" class="pay-btn pay-btn-primary" data-pdf>Скачать счёт (PDF)</button></div>' +
      '<div class="pay-err" data-err hidden></div><div class="pay-num" data-num></div></div></div>' +
      '<div class="pay-sbp" data-sbp hidden><strong>Оплата по СБП</strong><p class="pay-hint">Отсканируйте QR в приложении банка и введите сумму вручную: <b data-sbpsum></b></p><img alt="QR СБП" data-sbpimg></div>';
    var $ = function (s) { return block.querySelector(s); };
    var state = {}, lines = [], number = '', date = new Date(), sig = '';
    function render() {
      var qty = 0, sumKop = 0;
      lines.forEach(function (ln) { qty += ln.qty; sumKop += ln.sumKop; });
      state.lines = lines; state.sumKop = sumKop; state.purpose = purposeCart(number, date, qty, req.vatNote);
      state.qrText = bankQrString(req, sumKop, state.purpose);
      $('[data-qr]').innerHTML = qrSvg(state.qrText, 280);
      $('[data-sum]').textContent = rubText(sumKop);
      $('[data-num]').textContent = 'Счёт № ' + number + ' от ' + fmtDate(date);
      $('[data-sbpsum]').textContent = rubText(sumKop);
      block.setAttribute('data-sum-kop', sumKop); block.setAttribute('data-qr-text', state.qrText);
    }
    function setItems(items) {
      var next = [];
      (items || []).forEach(function (it) {
        var qty = parseInt(it.qty, 10), price = parseFloat(it.price);
        if (!(qty >= 1) || !(price > 0)) return;
        if (qty > 999) qty = 999;
        next.push(lineKop({ title: clean(it.title) || 'Товар', sku: clean(it.sku), qty: qty, price: price }));
      });
      if (!next.length) { block.hidden = true; lines = []; return; }
      var s = next.map(function (ln) { return ln.sku + ':' + ln.qty + ':' + ln.unitKop; }).join('|');
      if (s !== sig) { sig = s; date = new Date(); number = newCartNumber(date); }
      lines = next; render(); block.hidden = false;
    }
    $('[data-copy]').addEventListener('click', function () {
      var btn = this, t = copyText(state.sumKop), old = btn.textContent;
      function done() { btn.textContent = 'Скопировано'; setTimeout(function () { btn.textContent = old; }, 1500); }
      function fb() { var a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (e) {} document.body.removeChild(a); done(); }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, fb); else fb();
    });
    $('[data-pdf]').addEventListener('click', function () {
      var btn = this, err = $('[data-err]'), inn = digits($('[data-binn]').value);
      err.hidden = true;
      if (!lines.length) return;
      if (inn && !/^(\d{10}|\d{12})$/.test(inn)) { err.textContent = 'ИНН покупателя: 10 цифр для организации или 12 для ИП и физлица. Или оставьте поле пустым.'; err.hidden = false; return; }
      var old = btn.textContent; btn.disabled = true; btn.textContent = 'Готовим счёт…';
      (window.jspdf ? Promise.resolve() : loadScript(BASE + 'vendor/jspdf.umd.min.js')).then(function () {
        return buildPdf({ req: req, lines: state.lines, sumKop: state.sumKop, number: number, date: date, purpose: state.purpose,
          qrText: state.qrText, buyerName: clean($('[data-bname]').value), buyerInn: inn });
      }).then(function (doc) { doc.save('Schet-' + number + '.pdf'); }).catch(function (e) {
        err.textContent = 'Не удалось сформировать счёт. Попробуйте ещё раз или напишите нам: ' + (req.email || 'stepmotoren@yandex.ru'); err.hidden = false;
        if (window.console) console.error(e);
      }).then(function () { btn.disabled = false; btn.textContent = old; });
    });
    if (req.sbpQr && !/^[a-z]+:|^\/\//i.test(req.sbpQr)) {
      var img = $('[data-sbpimg]');
      img.onload = function () { $('[data-sbp]').hidden = false; };
      img.onerror = function () { $('[data-sbp]').hidden = true; };
      img.src = ROOT + req.sbpQr.replace(/^\/+/, '');
    }
    cartSetter = setItems;
    var initial = pendingCart || window.__cncCartLines;
    pendingCart = null;
    if (initial) setItems(initial);
  }

  var lastReq = null;
  function start() {
    var blocks = document.querySelectorAll('[data-pay]');
    if (!blocks.length) return;
    fetch(ROOT + 'data/requisites.json', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('нет реквизитов'); return r.json(); }).then(function (json) {
      var res = checkRequisites(json);
      if (!res.ok) return; // реквизиты не заполнены — блок остаётся скрытым
      lastReq = res.req;
      return loadScript(BASE + 'vendor/qrcode.js').then(function () { blocks.forEach(function (b) { if (b.getAttribute('data-pay') === 'cart') initCart(b, res.req); else init(b, res.req); }); });
    }).catch(function () {});
  }
  function refresh(block) {
    if (!lastReq || !block || block.getAttribute('data-pay') === 'cart') return;
    init(block, lastReq);
  }
  function takeCart(items) { if (cartSetter) cartSetter(items); else pendingCart = items; }
  window.CncPay = { checkRequisites: checkRequisites, bankQrString: bankQrString, sumInWords: sumInWords, purposeText: purposeText, updateCart: takeCart, refresh: refresh };
  window.addEventListener('cnc-cart-updated', function (e) { takeCart((e && e.detail) || window.__cncCartLines || []); });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
