/*
 * Увеличение фото товара при наведении курсора в списках товаров
 * (marketplace.html, языковые витрины /<lang>/marketplace.html, spindle-changsheng.html).
 * Превью раскрывается прямо поверх фото, на которое наведён курсор, после ~300 мс наведения.
 * Только для устройств с мышью: @media (hover: hover) and (pointer: fine).
 * На сенсорных экранах ничего не меняется.
 */
(function () {
  'use strict';
  if (!window.matchMedia) return;
  var mq = window.matchMedia('(hover: hover) and (pointer: fine)');
  if (!mq.matches) return;

  var SELECTOR = '.products-grid .product-card .product-image, .variant-list .variant-card > a > img';
  var MARGIN = 12, DELAY = 300, MAX = 520, SCALE = 2;
  var box = null, pic = null;
  var current = null;      // зона фото, для которой открыто или открывается превью
  var visible = false;
  var showTimer = null, hideTimer = null;
  var link = null;

  function ensureBox() {
    if (box) return;
    var style = document.createElement('style');
    style.textContent =
      '.hover-zoom-preview{position:fixed;z-index:900;box-sizing:border-box;padding:10px;background:#fff;' +
      'border:1px solid rgba(0,0,0,.06);border-radius:14px;box-shadow:0 14px 40px rgba(0,0,0,.20),0 2px 8px rgba(0,0,0,.08);' +
      'opacity:0;visibility:hidden;transform:scale(.94);transform-origin:center center;' +
      'transition:opacity .12s ease-out,transform .12s ease-out,visibility 0s linear .12s;' +
      'display:flex;align-items:center;justify-content:center;cursor:default}' +
      '.hover-zoom-preview.is-visible{opacity:1;visibility:visible;transform:scale(1);transition:opacity .12s ease-out,transform .12s ease-out,visibility 0s}' +
      '.hover-zoom-preview.has-link{cursor:pointer}' +
      '.hover-zoom-preview img{display:block;width:100%;height:100%;object-fit:contain;border-radius:8px;background:#fff;pointer-events:none}';
    document.head.appendChild(style);
    box = document.createElement('div');
    box.className = 'hover-zoom-preview';
    box.setAttribute('aria-hidden', 'true');
    pic = document.createElement('img');
    pic.alt = '';
    box.appendChild(pic);
    box.addEventListener('mouseenter', function () { clearTimeout(hideTimer); });
    box.addEventListener('mouseleave', function (e) {
      if (current && e.relatedTarget && current.contains(e.relatedTarget)) return;
      scheduleHide();
    });
    box.addEventListener('click', function () {
      if (!link) return;
      if (link.target === '_blank') window.open(link.href, '_blank', 'noopener');
      else window.location.href = link.href;
    });
    document.body.appendChild(box);
  }

  function targetOf(el) {
    if (!el || !el.closest) return null;
    if (box && box.contains(el)) return null;
    var t = el.closest(SELECTOR);
    if (!t) return null;
    var img = t.tagName === 'IMG' ? t : t.querySelector('img');
    if (!img || img.style.display === 'none' || !img.complete || !img.naturalWidth) return null;
    return { zone: t, img: img };
  }

  function linkOf(zone) {
    var a = zone.closest('a[href]');
    if (a) return a;
    var card = zone.closest('.product-card, .variant-card');
    if (!card) return null;
    return card.querySelector('.product-actions a[href], .variant-actions a[href], a[href]');
  }

  function place(zone) {
    var r = zone.getBoundingClientRect();
    var vw = document.documentElement.clientWidth, vh = window.innerHeight;
    var w = Math.min(r.width * SCALE, MAX, vw - 2 * MARGIN);
    var h = Math.min(r.height * SCALE, MAX, vh - 2 * MARGIN);
    // не меньше исходного фото
    w = Math.max(w, Math.min(r.width, vw - 2 * MARGIN));
    h = Math.max(h, Math.min(r.height, vh - 2 * MARGIN));
    var left = r.left + r.width / 2 - w / 2;
    var top = r.top + r.height / 2 - h / 2;
    left = Math.min(Math.max(MARGIN, left), vw - MARGIN - w);
    top = Math.min(Math.max(MARGIN, top), vh - MARGIN - h);
    box.style.width = Math.round(w) + 'px';
    box.style.height = Math.round(h) + 'px';
    box.style.left = Math.round(left) + 'px';
    box.style.top = Math.round(top) + 'px';
  }

  function show(t) {
    ensureBox();
    current = t.zone;
    var src = t.img.currentSrc || t.img.src;
    if (pic.getAttribute('src') !== src) pic.src = src;
    link = linkOf(t.zone);
    box.classList.toggle('has-link', !!link);
    place(t.zone);
    box.classList.add('is-visible');
    visible = true;
  }

  function hideNow() {
    clearTimeout(showTimer); clearTimeout(hideTimer);
    showTimer = hideTimer = null;
    current = null;
    visible = false;
    if (box) box.classList.remove('is-visible');
  }

  function scheduleHide() {
    clearTimeout(hideTimer);
    // небольшая задержка, чтобы переход между фото и превью не мигал
    hideTimer = setTimeout(function () {
      if (box && box.matches(':hover')) return;
      if (current && current.matches(':hover')) return;
      hideNow();
    }, 80);
  }

  function enter(t) {
    clearTimeout(hideTimer);
    if (t.zone === current) return;
    clearTimeout(showTimer);
    if (visible) {
      // превью уже открыто для другого фото: переключаем только если курсор действительно
      // на новом фото (а не под открытым превью), и тоже с задержкой
      showTimer = setTimeout(function () { if (t.zone.matches(':hover')) show(t); }, DELAY);
      current = t.zone;
      return;
    }
    current = t.zone;
    showTimer = setTimeout(function () {
      if (current === t.zone && t.zone.matches(':hover')) show(t);
      else if (!visible) current = null;
    }, DELAY);
  }

  document.addEventListener('mouseover', function (e) {
    if (box && box.contains(e.target)) { clearTimeout(hideTimer); return; }
    var t = targetOf(e.target);
    if (t) enter(t);
  });

  document.addEventListener('mouseout', function (e) {
    if (!current) return;
    var from = e.target;
    if (!(current.contains(from) || from === current)) return;
    var to = e.relatedTarget;
    if (to && (current.contains(to) || (box && box.contains(to)))) return;
    clearTimeout(showTimer);
    if (!visible) { current = null; return; }
    scheduleHide();
  });

  // фото могло ещё не загрузиться в момент наведения — учесть после загрузки
  document.addEventListener('load', function (e) {
    if (e.target && e.target.tagName === 'IMG' && e.target.matches(':hover')) {
      var t = targetOf(e.target);
      if (t && t.zone !== current) enter(t);
    }
  }, true);

  window.addEventListener('scroll', hideNow, { passive: true, capture: true });
  window.addEventListener('resize', hideNow);
  document.addEventListener('mouseleave', hideNow);
  if (mq.addEventListener) mq.addEventListener('change', function () { if (!mq.matches) hideNow(); });
})();
