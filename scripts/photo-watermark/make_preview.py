#!/usr/bin/env python3
"""Страница предпросмотра: было / стало / увеличение x3 для каждого фото из плана.

    python3 scripts/photo-watermark/make_preview.py --plan plan.json --out-dir preview --from-git origin/main
    python3 -m http.server 12000 --directory preview

--from-git берёт исходники из указанной ветки: после коммита правок в рабочем дереве
уже лежит результат, а «было» нужно показывать из git.
"""
import argparse
import html
import os
import subprocess

import cv2
import numpy as np

from remove_watermark import process


def read_original(rel, ref):
    if not ref:
        return cv2.imread(rel)
    data = subprocess.run(['git', 'show', f'{ref}:{rel}'], capture_output=True).stdout
    if not data:
        raise SystemExit(f'нет файла {rel} в {ref}')
    return cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)


def anchor(item):
    if item.get('mode') == 'flat':
        x0, y0, x1, y1 = item['rect']
        return x0, y0, x1 - x0, y1 - y0
    return item['boxes'][0]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--plan', required=True)
    ap.add_argument('--out-dir', required=True)
    ap.add_argument('--from-git', help='ветка/коммит с исходными фото, например origin/main')
    args = ap.parse_args()

    plan = __import__('json').load(open(args.plan))['photos']
    os.makedirs(args.out_dir, exist_ok=True)
    cards = []
    for item in plan:
        rel = item['file']
        img = read_original(rel, args.from_git)
        out = process(img.copy(), item)
        name = rel.replace('/', '_')
        cv2.imwrite(f'{args.out_dir}/{name}.before.jpg', img, [int(cv2.IMWRITE_JPEG_QUALITY), 88])
        cv2.imwrite(f'{args.out_dir}/{name}.after.jpg', out, [int(cv2.IMWRITE_JPEG_QUALITY), 88])
        x, y, w, h = anchor(item)
        X0, Y0 = max(0, x - 90), max(0, y - 70)
        X1, Y1 = min(img.shape[1], x + w + 90), min(img.shape[0], y + h + 60)
        zoom = lambda im: cv2.resize(im[Y0:Y1, X0:X1], None, fx=3, fy=3, interpolation=cv2.INTER_NEAREST)
        cv2.imwrite(f'{args.out_dir}/{name}.zoom.jpg', np.vstack([zoom(img), zoom(out)]),
                    [int(cv2.IMWRITE_JPEG_QUALITY), 90])
        cards.append(f"""
<section>
  <h2>{html.escape(rel)}</h2>
  <div class="row">
    <figure><img src="{name}.before.jpg"><figcaption>было</figcaption></figure>
    <figure><img src="{name}.after.jpg"><figcaption>стало</figcaption></figure>
    <figure><img src="{name}.zoom.jpg" class="zoom"><figcaption>x3: было / стало</figcaption></figure>
  </div>
</section>""")

    page = f"""<!doctype html><html lang="ru"><meta charset="utf-8"><title>Фото: убран адрес производителя</title>
<style>
 body{{font:16px/1.55 system-ui,-apple-system,sans-serif;margin:28px auto;max-width:1400px;padding:0 20px;background:#0f1115;color:#e8eaed}}
 h1{{font-size:22px;margin:0 0 6px}} h2{{font-size:13px;font-weight:600;color:#8ab4f8;margin:28px 0 8px;font-family:ui-monospace,monospace}}
 .row{{display:flex;gap:14px;flex-wrap:wrap}} figure{{margin:0}}
 img{{width:330px;border:1px solid #2a2f3a;border-radius:8px;display:block}}
 img.zoom{{width:430px}} figcaption{{font-size:12px;color:#9aa0a6;margin-top:5px}}
 p{{color:#9aa0a6;margin:6px 0 0}}
</style>
<h1>Фото: убран адрес сайта производителя</h1>
<p>Обработано {len(plan)} фото. Слева исходник, в центре результат, справа увеличение x3.</p>
{''.join(cards)}
</html>"""
    open(f'{args.out_dir}/index.html', 'w').write(page)
    print('готово:', args.out_dir, 'фото:', len(plan))


if __name__ == '__main__':
    main()
