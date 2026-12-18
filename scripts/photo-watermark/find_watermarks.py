#!/usr/bin/env python3
"""Поиск адреса сайта производителя на фото (OCR в увеличенном масштабе).

    python3 scripts/photo-watermark/find_watermarks.py --scale 3 --out scan.json <файлы...>
    find equipment-data -name '*.jpg' | python3 scripts/photo-watermark/find_watermarks.py --scale 5 --out scan.json --stdin

Результат: JSON {путь: {"boxes": [[x, y, w, h], ...], "words": [...]}}.
Нужен tesseract (пакет tesseract-ocr) и python3-opencv.
"""
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile

import cv2

PATTERN = re.compile(r'(AHCTJX|HCTJX|WWW\.|\.COM\b|\.CN\b)', re.I)


def ocr_tsv(image, psm='11', min_conf=25):
    fd, tmp = tempfile.mkstemp(suffix='.png', prefix='wm_')
    os.close(fd)
    cv2.imwrite(tmp, image)
    try:
        out = subprocess.run(['tesseract', tmp, 'stdout', '--psm', psm, 'tsv'],
                             capture_output=True, text=True, timeout=240).stdout
    finally:
        os.unlink(tmp)
    for line in out.splitlines()[1:]:
        f = line.split('\t')
        if len(f) < 12:
            continue
        word = f[11].strip()
        try:
            conf = float(f[10])
        except ValueError:
            continue
        if word and conf >= min_conf and PATTERN.search(word):
            yield word, int(f[6]), int(f[7]), int(f[8]), int(f[9])


def merge_boxes(boxes, gap=6):
    merged = []
    for box in sorted(boxes, key=lambda b: (b[1], b[0])):
        x, y, w, h = box
        for m in merged:
            if not (x > m[0] + m[2] + gap or x + w + gap < m[0]
                    or y > m[1] + m[3] + gap or y + h + gap < m[1]):
                x0, y0 = min(m[0], x), min(m[1], y)
                x1, y1 = max(m[0] + m[2], x + w), max(m[1] + m[3], y + h)
                m[0], m[1], m[2], m[3] = x0, y0, x1 - x0, y1 - y0
                break
        else:
            merged.append([x, y, w, h])
    return merged


def scan(path, scale):
    img = cv2.imread(path)
    if img is None:
        return path, {'boxes': [], 'words': [], 'error': 'cannot read'}
    h, w = img.shape[:2]
    up = cv2.resize(img, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_CUBIC)
    boxes, words = [], []
    for word, x, y, bw, bh in ocr_tsv(up):
        boxes.append([int(x / scale), int(y / scale), max(1, int(bw / scale)), max(1, int(bh / scale))])
        words.append(word)
    return path, {'boxes': merge_boxes(boxes), 'words': words}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('files', nargs='*')
    ap.add_argument('--stdin', action='store_true', help='читать список файлов из stdin')
    ap.add_argument('--scale', type=float, default=3.0, help='увеличение перед OCR (3 для всех фото, 5 для мелких надписей)')
    ap.add_argument('--out', required=True)
    args = ap.parse_args()

    files = list(args.files)
    if args.stdin:
        files += [line.strip() for line in sys.stdin if line.strip()]

    result = {}
    for i, path in enumerate(files, 1):
        _, info = scan(path, args.scale)
        result[path] = info
        if i % 20 == 0:
            json.dump(result, open(args.out, 'w'), ensure_ascii=False)
            hits = sum(1 for v in result.values() if v['boxes'])
            print(f'{i}/{len(files)} найдено {hits}', flush=True)
    json.dump(result, open(args.out, 'w'), ensure_ascii=False, indent=1)
    print('проверено', len(result), 'фото, с надписью', sum(1 for v in result.values() if v['boxes']))


if __name__ == '__main__':
    main()
