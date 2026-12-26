/*
 * Поиск товаров на marketplace.html и языковых витринах.
 * Нормализация: регистр, ё=е, 2,2=2.2, единицы мощности (кВт/kw/kvt/կվտ/კვტ),
 * размеры 80×213 / 80x213 / 80-213, все слова запроса должны найтись (И).
 */
(function (root) {
  'use strict';

  var UNIT_TO_CANON = [
    // более длинные формы первыми
    [/киловатт(?:а|ов)?/g, 'kw'],
    [/kilowatts?/g, 'kw'],
    [/կիլովատտ/g, 'kw'],
    [/квт/g, 'kw'],
    [/\bkvt\b/g, 'kw'],
    [/\bkw\b/g, 'kw'],
    [/կվտ/g, 'kw'],
    [/კვტ/g, 'kw'],
    [/ватт(?:а|ов)?/g, 'w'],
    [/\bwatts?\b/g, 'w'],
    [/\bвт\b/g, 'w'],
    [/вольт(?:а|ов)?/g, 'v'],
    [/\bvolts?\b/g, 'v'],
    [/герц(?:а|ев)?/g, 'hz'],
    [/\bhertz\b/g, 'hz'],
    [/\bгц\b/g, 'hz'],
    [/\bhz\b/g, 'hz'],
    [/\bмм\b/g, 'mm'],
    [/\bmm\b/g, 'mm']
  ];

  var POWER_UNIT = 'kw|w|v|hz|mm|a|rpm';

  function stripArticlePrefix(s) {
    return String(s || '').replace(/^(?:арт(?:икул)?|sku|article)\.?\s+/i, '');
  }

  function normalizeRaw(s) {
    s = String(s || '').toLowerCase().replace(/ё/g, 'е');
    s = s.replace(/[øφ⌀]/g, ' ');
    s = s.replace(/(\d),(\d)/g, '$1.$2');
    for (var i = 0; i < UNIT_TO_CANON.length; i++) {
      s = s.replace(UNIT_TO_CANON[i][0], UNIT_TO_CANON[i][1]);
    }
    // «220 в» / «220в» / «220 ვ» / «220 վ» после цифры — вольты
    s = s.replace(/(\d+(?:\.\d+)?)\s*(?:в|ვ|վ)\b/g, '$1 v');
    s = s.replace(/(\d+(?:\.\d+)?)\s*v\b/g, '$1 v');
    // размеры: ×, x, кириллическая х, *
    s = s.replace(/(\d+(?:\.\d+)?)\s*[×xх*]\s*(\d+(?:\.\d+)?)/gi, '$1x$2');
    // дефис между дву-четырёхзначными размерами (80-213), не трогая GDZ-80-2.2
    s = s.replace(/(\d{2,4})\s*[-–—]\s*(\d{2,4})(?!\.\d)/g, '$1x$2');
    // число и единица без пробела: «3kw», «3.0 kw»
    s = s.replace(new RegExp('(\\d+(?:\\.\\d+)?)\\s*(' + POWER_UNIT + ')\\b', 'g'), '$1$2');
    return s;
  }

  // Адрес страницы (slug) — не текст товара: десятичная запятая записана в нём дефисом,
  // «shpindel-48mm-0-3kw» — это 0,3 кВт. Склеиваем цифры через дефис, иначе запрос «3 кВт»
  // находил бы шпиндель на 0,3 кВт, «2 кВт» — на 2,2 кВт.
  function slugForSearch(slug) {
    return String(slug || '').replace(/\d(?:-\d)+/g, function (m) { return m.replace(/-/g, ''); });
  }

  function parseQty(tok) {
    var m = String(tok).match(new RegExp('^(\\d+)(\\.\\d+)?(' + POWER_UNIT + ')?$'));
    if (!m) return null;
    var frac = m[2] || '';
    var isIntLike = !frac || /^\.0+$/.test(frac);
    var slim = isIntLike ? m[1] : m[1] + '.' + frac.slice(1).replace(/0+$/, '');
    return { slim: slim, unit: m[3] || '', isIntLike: isIntLike };
  }

  // Эквиваленты одной величины: 3kw ↔ 3.0kw, 2.2 ↔ 2.20. Без «голой» цифры у единиц
  // (иначе запрос «3 квт» совпадал бы с «3 мм» и «3 фазы»).
  function qtyEquivalents(tok) {
    var out = [tok];
    var p = parseQty(tok);
    if (p) {
      if (p.unit) {
        out.push(p.slim + p.unit);
        if (p.isIntLike) out.push(p.slim + '.0' + p.unit);
      } else {
        out.push(p.slim);
        if (p.isIntLike) out.push(p.slim + '.0');
      }
    }
    return out;
  }

  function tokenize(s) {
    s = normalizeRaw(s);
    var parts = s.split(/[^\p{L}\p{N}.]+/u).filter(Boolean);
    var aliases = [];
    var seen = {};
    function add(t) {
      if (!t || seen[t]) return;
      seen[t] = true;
      aliases.push(t);
    }
    for (var i = 0; i < parts.length; i++) {
      add(parts[i]);
      var exp = qtyEquivalents(parts[i]);
      for (var j = 0; j < exp.length; j++) add(exp[j]);
      var p = parseQty(parts[i]);
      if (p && p.unit) {
        add(p.slim);
        if (p.isIntLike) add(p.slim + '.0');
      }
      var size = parts[i].match(/^(\d+)x(\d+)(?:x(\d+))?$/);
      if (size) {
        add(size[1]); add(size[2]);
        if (size[3]) add(size[3]);
      }
    }
    return aliases;
  }

  function isNumLike(w) {
    return new RegExp('^\\d+(?:\\.\\d+)?(?:' + POWER_UNIT + ')?$').test(w) || /^\d+x\d+(?:x\d+)?$/.test(w);
  }

  function queryWords(query) {
    var s = normalizeRaw(stripArticlePrefix(query)).trim();
    if (!s) return [];
    return s.split(/[^\p{L}\p{N}.]+/u).filter(Boolean);
  }

  function productSearchMatch(query, text) {
    var words = queryWords(query);
    if (!words.length) return true;
    var aliases = tokenize(text);
    var set = {};
    for (var i = 0; i < aliases.length; i++) set[aliases[i]] = true;
    return words.every(function (w) {
      var cands = isNumLike(w) ? qtyEquivalents(w) : null;
      if (cands) {
        for (var k = 0; k < cands.length; k++) {
          if (set[cands[k]]) return true;
        }
        return false;
      }
      for (var a = 0; a < aliases.length; a++) {
        if (aliases[a].indexOf(w) !== -1) return true;
      }
      return false;
    });
  }

  var api = {
    productSearchMatch: productSearchMatch,
    normalizeProductSearch: normalizeRaw,
    productSearchQueryWords: queryWords,
    productSearchTokens: tokenize,
    productSearchSlug: slugForSearch,
    stripArticlePrefix: stripArticlePrefix
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.productSearchMatch = productSearchMatch;
  root.productSearchSlug = slugForSearch;
})(typeof globalThis !== 'undefined' ? globalThis : this);
