#!/usr/bin/env node
/*
 * Уменьшает фото, загруженные через админку: длинная сторона не больше 1600 px, поворот по EXIF
 * (фото с телефона не «лежат на боку»), разумное сжатие. Вызывается из .github/workflows/build-site.yml
 * для файлов, добавленных/изменённых в images/ (нужен пакет sharp: npm i --no-save sharp).
 *   node scripts/optimize-images.js images/a.jpg images/b.png
 */
'use strict';
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const MAX = 1600;
(async () => {
  for (const file of process.argv.slice(2)) {
    const ext = path.extname(file).toLowerCase();
    if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext) || !fs.existsSync(file)) continue;
    try {
      const input = fs.readFileSync(file);
      const meta = await sharp(input).metadata();
      const rotated = meta.orientation && meta.orientation !== 1;
      const big = meta.width > MAX || meta.height > MAX;
      if (!big && !rotated && input.length < 800 * 1024) continue;
      let img = sharp(input).rotate().resize({ width: MAX, height: MAX, fit: 'inside', withoutEnlargement: true });
      if (ext === '.png') img = img.png({ compressionLevel: 9 });
      else if (ext === '.webp') img = img.webp({ quality: 85 });
      else img = img.jpeg({ quality: 85, mozjpeg: true });
      const out = await img.toBuffer();
      if (out.length < input.length || big || rotated) {
        fs.writeFileSync(file, out);
        console.log(`${file}: ${meta.width}×${meta.height}, ${Math.round(input.length / 1024)} КБ → ${Math.round(out.length / 1024)} КБ`);
      }
    } catch (e) {
      console.log(`${file}: пропущен (${e.message})`);
    }
  }
})();
