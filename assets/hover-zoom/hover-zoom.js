/*
 * Увеличение фото товара при наведении курсора в списках товаров
 * (marketplace.html, языковые витрины /<lang>/marketplace.html, spindle-changsheng.html).
 * Только для устройств с мышью: @media (hover: hover) and (pointer: fine).
 * На сенсорных экранах ничего не меняется. Превью не перехватывает клики (pointer-events: none).
 */
(function () {
  'use strict';
  if (!window.matchMedia) return;
  var mq = window.matchMedia('(hover: hover) and (pointer: fine)');
  if (!mq.matches) return;

  var SELECTOR = '.products-grid .product-card .product-image, .variant-list .variant-card > a > img';
  var GAP = 14, MARGIN = 12;
  var box = null, pic = null, current = null, hideTimer = null;

  function ensureBox() {
    if (box) return;
    var style = document.createElement('style');
    style.textContent =
      '.hover-zoom-preview{position:fixed;z-index:900;box-sizing:border-box;padding:10px;background:#fff;' +
      'border:1px solid rgba(0,0,0,.06);border-radius:14px;box-shadow:0 12px 36px rgba(0,0,0,.18),0 2px 8px rgba(0,0,0,.08);' +
      'pointer-events:none;opacity:0;transform:scale(.97);transition:opacity .1s ease-out,transform .1s ease-out;' +
      'display:flex;align-items:center;justify-content:center}' +
      '.hover-zoom-preview.is-visible{opacity:1;transform:scale(1)}' +
      '.hover-zoom-preview img{display:block;width:100%;height:100%;object-fit:contain;border-radius:8px;background:#fff}';
    document.head.appendChild(style);
    box = document.createElement('div');
    box.className = 'hover-zoom-preview';
    box.setAttribute('aria-hidden', 'true');
    pic = document.createElement('img');
    pic.alt = '';
    box.appendChild(pic);
    document.body.appendChild(box);
  }

  function targetOf(el) {
    if (!el || !el.closest) return null;
    var t = el.closest(SELECTOR);
    if (!t) return null;
    var img = t.tagName === 'IMG' ? t : t.querySelector('img');
    if (!img || img.style.display === 'none' || !img.complete || !img.naturalWidth) return null;
    return { zone: t, img: img };
  }

  function place(zone) {
    var r = zone.getBoundingClientRect();
    var vw = document.documentElement.clientWidth, vh = window.innerHeight;
    var size = Math.min(500, Math.max(320, Math.round(vw * 0.36)), vw - 2 * MARGIN, vh - 2 * MARGIN);
    box.style.width = size + 'px';
    box.style.height = size + 'px';
    var left;
    if (r.right + GAP + size <= vw - MARGIN) left = r.right + GAP;          // справа от карточки
    else if (r.left - GAP - size >= MARGIN) left = r.left - GAP - size;      // слева от карточки
    else left = Math.min(Math.max(MARGIN, r.left + r.width / 2 - size / 2), vw - MARGIN - size);
    var top = r.top + r.height / 2 - size / 2;
    top = Math.min(Math.max(MARGIN, top), vh - MARGIN - size);
    box.style.left = Math.round(left) + 'px';
    box.style.top = Math.round(top) + 'px';
  }

  function show(t) {
    ensureBox();
    clearTimeout(hideTimer);
    current = t.zone;
    var src = t.img.currentSrc || t.img.src;
    if (pic.getAttribute('src') !== src) pic.src = src;
    place(t.zone);
    box.classList.add('is-visible');
  }

  function hide() {
    current = null;
    if (box) box.classList.remove('is-visible');
  }

  document.addEventListener('mouseover', function (e) {
    var t = targetOf(e.target);
    if (t) { if (t.zone !== current) show(t); }
    else if (current) hide();
  });
  document.addEventListener('mouseout', function (e) {
    if (!current) return;
    var to = e.relatedTarget;
    if (to && current.contains(to)) return;
    if (to && targetOf(to)) return;
    hide();
  });
  // фото могло ещё не загрузиться в момент наведения — показать после загрузки
  document.addEventListener('load', function (e) {
    if (e.target && e.target.tagName === 'IMG' && e.target.matches(':hover')) {
      var t = targetOf(e.target);
      if (t && t.zone !== current) show(t);
    }
  }, true);
  window.addEventListener('scroll', hide, { passive: true, capture: true });
  window.addEventListener('resize', hide);
  document.addEventListener('click', hide, true);
  document.addEventListener('mouseleave', hide);
  if (mq.addEventListener) mq.addEventListener('change', function () { if (!mq.matches) hide(); });
})();
