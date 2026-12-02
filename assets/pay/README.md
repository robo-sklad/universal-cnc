# Оплата по QR и счёт в PDF (assets/pay)

Всё работает в браузере покупателя, без сторонних сервисов.

- `pay.js` — блок «Оплата и счёт» на карточках товаров (подключается из `scripts/build-spindles.js`).
- `vendor/qrcode.js` — qrcode-generator 2.0.4 (Kazuhiko Arase, MIT) + модуль UTF-8.
- `vendor/jspdf.umd.min.js` — jsPDF 4.2.1 (MIT). Подгружается только при нажатии «Скачать счёт».
- `fonts/DejaVuSans*.ttf` — шрифт DejaVu Sans (свободная лицензия Bitstream Vera/DejaVu), урезан до латиницы, кириллицы и знаков (₽, №, «»).
- Реквизиты продавца — `data/requisites.json` (правятся в админке, вкладка «Реквизиты»).
