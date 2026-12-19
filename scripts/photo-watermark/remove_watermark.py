#!/usr/bin/env python3
"""Замазывание надписи фоном: маска по глифам + восстановление панели.

    python3 scripts/photo-watermark/remove_watermark.py --plan plan.json
    python3 scripts/photo-watermark/remove_watermark.py --plan plan.json --out-dir /tmp/preview

Два режима в плане:
  glyph — маска строится по светлым глифам внутри бокса OCR (фон панели с градиентом, бликом);
  flat  — заливка прямоугольника медианным цветом окружения (однородная металлическая табличка).

Размер кадра не меняется, обрезания нет. Нужен python3-opencv.
"""
import argparse
import json
import os

import cv2
import numpy as np


def glyph_mask(gray):
    """Светлые глифы на более тёмном фоне: разница с оценкой фона по opening."""
    h = gray.shape[0]
    k = max(5, (int(h * 0.9) // 2) * 2 + 1)
    bg = cv2.morphologyEx(gray, cv2.MORPH_OPEN,
                          cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    diff = cv2.subtract(gray, bg)
    thr = max(8, int(0.18 * int(diff.max())))
    return (diff > thr).astype(np.uint8) * 255


def clean_glyphs(img, box, radius=4):
    """Маска только по строке надписи, вертикально ограничена боксом OCR."""
    H, W = img.shape[:2]
    x, y, w, h = box
    ypad, xpad = max(4, h // 2), max(45, w)
    x0, y0 = max(0, x - xpad), max(0, y - ypad)
    x1, y1 = min(W, x + w + xpad), min(H, y + h + ypad)
    roi = img[y0:y1, x0:x1]
    m = glyph_mask(cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY))
    by0, by1 = max(0, y - y0 + 1), min(m.shape[0], y - y0 + h + 2)
    line = np.zeros_like(m)
    line[by0:by1] = m[by0:by1]
    # бокс OCR часто обрезан: тянем маску влево и вправо до конца строки
    cols = (line > 0).sum(axis=0)
    gap = max(5, h)
    left = x - x0
    while left > 0 and (cols[left - 1] > 0 or cols[max(0, left - gap):left].sum() > 0):
        left -= 1
    right = min(m.shape[1] - 1, x - x0 + w)
    while right < m.shape[1] - 1 and (cols[right + 1] > 0 or cols[right + 1:right + 1 + gap].sum() > 0):
        right += 1
    keep = np.zeros_like(m)
    keep[by0:by1, max(0, left - 1):min(m.shape[1], right + 2)] = line[by0:by1, max(0, left - 1):min(m.shape[1], right + 2)]
    keep = cv2.dilate(keep, np.ones((3, 3), np.uint8), iterations=1)
    if not keep.any():
        return img
    fixed = cv2.inpaint(roi, keep, radius, cv2.INPAINT_TELEA)
    out = img.copy()
    out[y0:y1, x0:x1] = fixed
    return out


def flat_fill(img, rect, margin=6, feather=3):
    x0, y0, x1, y1 = rect
    H, W = img.shape[:2]
    x0, y0, x1, y1 = max(0, x0), max(0, y0), min(W, x1), min(H, y1)
    X0, Y0 = max(0, x0 - margin * 3), max(0, y0 - margin * 3)
    X1, Y1 = min(W, x1 + margin * 3), min(H, y1 + margin * 3)
    ring_mask = np.ones((Y1 - Y0, X1 - X0), bool)
    ring_mask[(y0 - Y0):(y1 - Y0), (x0 - X0):(x1 - X0)] = False
    color = np.median(img[Y0:Y1, X0:X1][ring_mask], axis=0)
    out = img.copy()
    hh, ww = y1 - y0, x1 - x0
    rng = np.random.default_rng(0)
    patch = np.clip(color[None, None, :] + rng.normal(0, 3, (hh, ww, 3)), 0, 255).astype(np.uint8)
    alpha = np.ones((hh, ww), np.float32)
    for i in range(feather):
        v = (i + 1) / (feather + 1)
        alpha[i, :] *= v
        alpha[-1 - i, :] *= v
        alpha[:, i] *= v
        alpha[:, -1 - i] *= v
    a = alpha[:, :, None]
    out[y0:y1, x0:x1] = (img[y0:y1, x0:x1] * (1 - a) + patch * a).astype(np.uint8)
    return out


def process(img, item):
    if item.get('mode') == 'flat':
        return flat_fill(img, item['rect'])
    for box in item.get('boxes', []):
        img = clean_glyphs(img, box)
    return img


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--plan', required=True)
    ap.add_argument('--out-dir', help='куда писать результат (по умолчанию — поверх исходников)')
    ap.add_argument('--quality', type=int, default=90)
    args = ap.parse_args()

    plan = json.load(open(args.plan))['photos']
    for item in plan:
        path = item['file']
        img = cv2.imread(path)
        if img is None:
            raise SystemExit(f'не читается {path}')
        out = process(img, item)
        assert out.shape == img.shape, path
        if args.out_dir:
            dst = os.path.join(args.out_dir, path)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
        else:
            dst = path
        cv2.imwrite(dst, out, [int(cv2.IMWRITE_JPEG_QUALITY), args.quality])
        print('ok', dst)


if __name__ == '__main__':
    main()
