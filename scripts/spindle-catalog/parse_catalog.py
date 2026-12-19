#!/usr/bin/env python3
"""Разбор каталога LUSINTUN (PDF) в JSON: по странице — одна модель.

Запуск: python3 scripts/spindle-catalog/parse_catalog.py путь/к/каталогу.pdf
Результат: scripts/spindle-catalog/catalog-models.json

Габариты в JSON не попадают: в PDF они лежат на чертеже вперемешку с подписями
осей графиков, надёжно вытащить их из текстового слоя не получается.
"""
import json
import re
import sys
from pathlib import Path

import pymupdf

CODE_RE = re.compile(r'\b([BCPSX]\d{2,3}-[\d.]+-[\d.]+K-\d+-\d(?:/\d)?)')
HZ_RPM_RE = re.compile(r'(\d+)Hz\n(\d+)RPM')


def parse_page(text: str) -> dict | None:
    codes = CODE_RE.findall(text)
    if not codes:
        return None
    after_labels = text[text.find('Rated'):] if 'Rated' in text else ''
    hz_rpm = HZ_RPM_RE.findall(after_labels)[:2]
    power = re.findall(r'([\d.]+)KW', text)
    torque = re.findall(r'([\d.]+)NM', text)
    speeds = re.findall(r'(\d+)RPM', text)
    poles = re.search(r'Poles\n(\d+)', text)
    bearing = re.search(r'(高精度[\u4e00-\u9fff]+|高精密[\u4e00-\u9fff]+)\n', text)
    front = re.search(r'Front\n([\w*]+)', text)
    back = re.search(r'Back\n([\w*]+)', text)
    lube = re.search(r'Grease|Oil', text)
    iface = re.search(r'类型\nModel\n([\w ]+)', text)
    monitor = re.search(r'Monitoring\n(\S+)\n(\S+)', text)
    return {
        'code': codes[-1],
        'series': codes[-1][0],
        'power_kw': float(power[0]) if power else None,
        'torque_nm': float(torque[0]) if torque else None,
        'speed_rpm': int(speeds[0]) if speeds else None,
        'rated_hz_rpm': [int(hz_rpm[0][0]), int(hz_rpm[0][1])] if hz_rpm else None,
        'max_hz_rpm': [int(hz_rpm[1][0]), int(hz_rpm[1][1])] if len(hz_rpm) > 1 else None,
        'poles': int(poles.group(1)) if poles else None,
        'bearing_type_cn': bearing.group(1) if bearing else None,
        'front_bearing': front.group(1) if front else None,
        'back_bearing': back.group(1) if back else None,
        'lubrication': lube.group(0) if lube else None,
        'tool_interface': iface.group(1).strip() if iface else None,
        'monitoring_cn': monitor.group(1) if monitor else None,
        'monitoring_en': monitor.group(2) if monitor else None,
    }


def main(pdf_path: str) -> None:
    doc = pymupdf.open(pdf_path)
    models = []
    for page in doc:
        m = parse_page(page.get_text())
        if m:
            models.append(m)
    out = Path(__file__).with_name('catalog-models.json')
    out.write_text(json.dumps(models, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'{len(models)} моделей -> {out}')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'catalog.pdf')
