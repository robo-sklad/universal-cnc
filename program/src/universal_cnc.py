#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Универсал — система ЧПУ, версия 2.0.

Реконструкция исходного модуля universal_cnc.py из сборки PyInstaller
с исправлениями протокола GRBL, генерации G-кода и безопасности.
"""

from __future__ import annotations

import math
import os
import queue
import re
import sys
import threading
import time
import traceback
from typing import Dict, Iterable, List, Optional, Sequence, Tuple

import numpy as np

try:
    import serial
    from serial.tools import list_ports
except ImportError:  # pragma: no cover
    serial = None
    list_ports = None

try:
    from stl import mesh as stl_mesh
except ImportError:  # pragma: no cover
    stl_mesh = None

try:
    from PIL import Image
except ImportError:  # pragma: no cover
    Image = None

from PyQt5.QtCore import Qt, QThread, QTimer, pyqtSignal
from PyQt5.QtGui import QFont
from PyQt5.QtWidgets import (
    QApplication,
    QCheckBox,
    QComboBox,
    QDoubleSpinBox,
    QFileDialog,
    QGridLayout,
    QGroupBox,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QMainWindow,
    QMessageBox,
    QPushButton,
    QScrollArea,
    QSizePolicy,
    QSlider,
    QSplitter,
    QStackedWidget,
    QTabWidget,
    QTextEdit,
    QVBoxLayout,
    QWidget,
)

import matplotlib

matplotlib.use("Qt5Agg")
from matplotlib.backends.backend_qt5agg import FigureCanvasQTAgg as FigureCanvas
from matplotlib.backends.backend_qt5agg import NavigationToolbar2QT as NavigationToolbar
from matplotlib.figure import Figure
from mpl_toolkits.mplot3d.art3d import Poly3DCollection


APP_TITLE = "Универсал — система ЧПУ"
APP_VERSION = "2.0"
FILAMENT_DIAMETER_MM = 1.75
LINE_WIDTH_MM = 0.4
RETRACTION_MM = 1.0
SAFE_Z_MM = 5.0

WORD_RE = re.compile(r"([A-Za-z])\s*([-+]?(?:\d+\.?\d*|\.\d+))?")
PAREN_COMMENT_RE = re.compile(r"\([^)]*\)")
STATUS_RE = re.compile(r"<([^|>]+)\|([^>]*)>")
POS_RE = re.compile(r"(MPos|WPos):([^|>]+)")


def strip_gcode_comments(line: str) -> str:
    """Удаляет комментарии вида (... ) и ;..."""
    if not line:
        return ""
    text = PAREN_COMMENT_RE.sub("", line)
    if ";" in text:
        text = text.split(";", 1)[0]
    return text.strip()


def tokenize_gcode(line: str) -> List[Tuple[str, Optional[float]]]:
    cleaned = strip_gcode_comments(line)
    tokens: List[Tuple[str, Optional[float]]] = []
    for match in WORD_RE.finditer(cleaned):
        letter = match.group(1).upper()
        number = match.group(2)
        tokens.append((letter, float(number) if number is not None else None))
    return tokens


def parse_gcode_line(
    line: str,
    state: Optional[Dict[str, float]] = None,
) -> Dict[str, float]:
    """Разбирает строку G-кода и обновляет координаты.

    Поддерживает пробелы после букв осей, комментарии и дуги G2/G3.
    """
    if state is None:
        state = {
            "X": 0.0,
            "Y": 0.0,
            "Z": 0.0,
            "E": 0.0,
            "A": 0.0,
            "B": 0.0,
            "C": 0.0,
            "F": 0.0,
            "absolute": 1.0,
            "motion": 0.0,
        }
    tokens = tokenize_gcode(line)
    if not tokens:
        return state

    words: Dict[str, float] = {}
    g_codes: List[int] = []
    m_codes: List[int] = []
    for letter, value in tokens:
        if letter == "G" and value is not None:
            g_codes.append(int(value))
        elif letter == "M" and value is not None:
            m_codes.append(int(value))
        elif value is not None:
            words[letter] = value

    for code in g_codes:
        if code == 90:
            state["absolute"] = 1.0
        elif code == 91:
            state["absolute"] = 0.0
        elif code in (0, 1, 2, 3):
            state["motion"] = float(code)

    if "F" in words:
        state["F"] = words["F"]

    motion = int(state.get("motion", 0))
    has_axis = any(axis in words for axis in ("X", "Y", "Z", "E", "A", "B", "C"))
    if not has_axis:
        return state

    absolute = bool(state.get("absolute", 1.0))
    start = {axis: float(state.get(axis, 0.0)) for axis in ("X", "Y", "Z", "E", "A", "B", "C")}
    target = dict(start)
    for axis in ("X", "Y", "Z", "E", "A", "B", "C"):
        if axis not in words:
            continue
        target[axis] = words[axis] if absolute else start[axis] + words[axis]

    if motion in (2, 3) and ("I" in words or "J" in words or "R" in words):
        arc_points = interpolate_arc(start, target, words, clockwise=(motion == 2))
        if arc_points:
            last = arc_points[-1]
            target["X"], target["Y"] = last
            state["_arc_points"] = arc_points  # type: ignore[assignment]

    state.update(target)
    return state


def interpolate_arc(
    start: Dict[str, float],
    target: Dict[str, float],
    words: Dict[str, float],
    clockwise: bool,
    segments: int = 16,
) -> List[Tuple[float, float]]:
    x0, y0 = start["X"], start["Y"]
    x1, y1 = target["X"], target["Y"]
    if "R" in words:
        radius = abs(words["R"])
        dx, dy = x1 - x0, y1 - y0
        chord = math.hypot(dx, dy)
        if chord < 1e-9 or radius < chord / 2.0:
            return [(x1, y1)]
        mid_x, mid_y = (x0 + x1) / 2.0, (y0 + y1) / 2.0
        height = math.sqrt(max(radius * radius - (chord / 2.0) ** 2, 0.0))
        nx, ny = -dy / chord, dx / chord
        if clockwise:
            nx, ny = -nx, -ny
        cx, cy = mid_x + nx * height, mid_y + ny * height
    else:
        cx = x0 + words.get("I", 0.0)
        cy = y0 + words.get("J", 0.0)
        radius = math.hypot(x0 - cx, y0 - cy)
        if radius < 1e-9:
            return [(x1, y1)]

    start_ang = math.atan2(y0 - cy, x0 - cx)
    end_ang = math.atan2(y1 - cy, x1 - cx)
    if clockwise:
        while end_ang >= start_ang:
            end_ang -= 2.0 * math.pi
    else:
        while end_ang <= start_ang:
            end_ang += 2.0 * math.pi
    points = []
    for i in range(1, segments + 1):
        ang = start_ang + (end_ang - start_ang) * (i / segments)
        points.append((cx + radius * math.cos(ang), cy + radius * math.sin(ang)))
    return points


def extrusion_delta(
    length_mm: float,
    layer_height: float,
    line_width: float = LINE_WIDTH_MM,
    filament_diameter: float = FILAMENT_DIAMETER_MM,
    flow_rate: float = 1.0,
) -> float:
    if length_mm <= 0 or layer_height <= 0 or filament_diameter <= 0:
        return 0.0
    filament_area = math.pi * (filament_diameter / 2.0) ** 2
    volume = length_mm * layer_height * line_width * flow_rate
    return volume / filament_area


def list_serial_ports() -> List[str]:
    """Возвращает доступные последовательные порты.

    На Linux используются имена устройств из pyserial (`/dev/ttyUSB*`,
    `/dev/ttyACM*` и т.п.). Запасной список `COM*` строится только в Windows.
    """
    ports: List[str] = []
    seen = set()
    if list_ports is not None:
        try:
            for info in list_ports.comports():
                device = str(getattr(info, "device", "") or "").strip()
                if device and device not in seen:
                    ports.append(device)
                    seen.add(device)
        except Exception:
            ports = []
            seen = set()
    if not ports:
        if os.name == "nt":
            ports = [f"COM{i}" for i in range(1, 21)]
        else:
            import glob

            for pattern in ("/dev/ttyUSB*", "/dev/ttyACM*", "/dev/ttyAMA*"):
                for device in sorted(glob.glob(pattern)):
                    if device not in seen:
                        ports.append(device)
                        seen.add(device)
    return ports


def parse_grbl_status(line: str) -> Optional[Dict[str, object]]:
    match = STATUS_RE.search(line.strip())
    if not match:
        return None
    payload = match.group(2)
    result: Dict[str, object] = {"state": match.group(1)}
    pos_match = POS_RE.search(payload)
    if pos_match:
        coords = [float(v) for v in pos_match.group(2).split(",") if v]
        axes = ["X", "Y", "Z", "A", "B", "C"]
        result["position_type"] = pos_match.group(1)
        result["position"] = {axes[i]: coords[i] for i in range(min(len(coords), len(axes)))}
    return result


def slice_mesh_at_z(vectors: np.ndarray, z: float) -> List[Tuple[Tuple[float, float], Tuple[float, float]]]:
    segments = []
    for triangle in vectors:
        pts = []
        for i in range(3):
            p1 = triangle[i]
            p2 = triangle[(i + 1) % 3]
            z1, z2 = float(p1[2]), float(p2[2])
            if (z1 - z) * (z2 - z) > 0:
                continue
            if abs(z1 - z2) < 1e-12:
                continue
            t = (z - z1) / (z2 - z1)
            if 0.0 <= t <= 1.0:
                x = float(p1[0] + t * (p2[0] - p1[0]))
                y = float(p1[1] + t * (p2[1] - p1[1]))
                pts.append((x, y))
        if len(pts) >= 2:
            segments.append((pts[0], pts[1]))
    return segments


def chain_segments(
    segments: Sequence[Tuple[Tuple[float, float], Tuple[float, float]]],
    tol: float = 1e-4,
) -> List[List[Tuple[float, float]]]:
    unused = list(segments)
    polygons: List[List[Tuple[float, float]]] = []

    def close_enough(a, b) -> bool:
        return abs(a[0] - b[0]) <= tol and abs(a[1] - b[1]) <= tol

    while unused:
        start, end = unused.pop()
        poly = [start, end]
        changed = True
        while changed:
            changed = False
            for i, (a, b) in enumerate(unused):
                if close_enough(poly[-1], a):
                    poly.append(b)
                    unused.pop(i)
                    changed = True
                    break
                if close_enough(poly[-1], b):
                    poly.append(a)
                    unused.pop(i)
                    changed = True
                    break
                if close_enough(poly[0], b):
                    poly.insert(0, a)
                    unused.pop(i)
                    changed = True
                    break
                if close_enough(poly[0], a):
                    poly.insert(0, b)
                    unused.pop(i)
                    changed = True
                    break
        polygons.append(poly)
    return polygons


def polygon_bbox(points: Iterable[Tuple[float, float]]) -> Tuple[float, float, float, float]:
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    return min(xs), min(ys), max(xs), max(ys)


def generate_print_gcode(
    vectors: np.ndarray,
    *,
    layer_height: float = 0.2,
    feed_rate: float = 1000.0,
    print_speed: float = 50.0,
    infill_density: float = 20.0,
    extruder_temp: float = 200.0,
    bed_temp: float = 60.0,
    filament_diameter: float = FILAMENT_DIAMETER_MM,
    line_width: float = LINE_WIDTH_MM,
) -> List[str]:
    z_min = float(np.min(vectors[:, :, 2]))
    z_max = float(np.max(vectors[:, :, 2]))
    height = max(z_max - z_min, layer_height)
    num_layers = max(1, int(math.ceil(height / layer_height)))
    print_feed = max(100.0, feed_rate * (print_speed / 100.0))
    travel_feed = max(feed_rate, print_feed)
    flow = 1.0

    lines = [
        "; Generated G-code for 3D printing",
        f"; Layer height: {layer_height:.2f} mm",
        f"; Number of layers: {num_layers}",
        f"; Print speed: {print_speed:.0f}%",
        f"; Infill density: {infill_density:.0f}%",
        "G21 ; Set units to millimeters",
        "G90 ; Absolute positioning",
        "M82 ; Absolute extrusion",
        f"M104 S{int(extruder_temp)} ; Start heating extruder",
        f"M140 S{int(bed_temp)} ; Start heating bed",
        f"M109 S{int(extruder_temp)} ; Wait for extruder to reach temperature",
        f"M190 S{int(bed_temp)} ; Wait for bed to reach temperature",
        "G28 ; Home all axes",
        "G92 E0 ; Reset extruder position",
        f"G1 Z{SAFE_Z_MM:.2f} F200 ; Lift nozzle",
    ]

    e_pos = 0.0
    retracted = False
    x_cur = y_cur = 0.0

    def travel_to(x: float, y: float, z: Optional[float] = None) -> None:
        nonlocal e_pos, retracted, x_cur, y_cur
        if not retracted:
            e_pos -= RETRACTION_MM
            lines.append(f"G1 E{e_pos:.5f} F1800 ; Retract")
            retracted = True
        if z is None:
            lines.append(f"G0 X{x:.3f} Y{y:.3f} F{travel_feed:.0f}")
        else:
            lines.append(f"G0 X{x:.3f} Y{y:.3f} Z{z:.3f} F{travel_feed:.0f}")
        x_cur, y_cur = x, y

    def extrude_to(x: float, y: float, z: float) -> None:
        nonlocal e_pos, retracted, x_cur, y_cur
        if retracted:
            e_pos += RETRACTION_MM
            lines.append(f"G1 E{e_pos:.5f} F1800 ; Unretract")
            retracted = False
        length = math.hypot(x - x_cur, y - y_cur)
        e_pos += extrusion_delta(length, layer_height, line_width, filament_diameter, flow)
        lines.append(f"G1 X{x:.3f} Y{y:.3f} Z{z:.3f} E{e_pos:.5f} F{print_feed:.0f}")
        x_cur, y_cur = x, y

    for layer in range(num_layers):
        z = z_min + (layer + 1) * layer_height
        if z > z_max + 1e-6:
            z = z_max
        lines.append(f"; LAYER: {layer}")
        lines.append(f"G1 Z{z:.3f} F{print_feed:.0f}")
        segments = slice_mesh_at_z(vectors, min(z - layer_height * 0.5, z_max - 1e-6))
        polygons = chain_segments(segments)
        if not polygons:
            # запасной контур по проекции слоя
            band = []
            for tri in vectors:
                if np.any((tri[:, 2] >= z - layer_height) & (tri[:, 2] <= z + 1e-6)):
                    band.extend([(float(p[0]), float(p[1])) for p in tri])
            if band:
                xmin, ymin, xmax, ymax = polygon_bbox(band)
                polygons = [[(xmin, ymin), (xmax, ymin), (xmax, ymax), (xmin, ymax), (xmin, ymin)]]

        lines.append("; Printing outer perimeter")
        for poly in polygons:
            if len(poly) < 2:
                continue
            travel_to(poly[0][0], poly[0][1], z)
            for point in poly[1:]:
                extrude_to(point[0], point[1], z)

        if infill_density > 0 and polygons:
            all_pts = [pt for poly in polygons for pt in poly]
            xmin, ymin, xmax, ymax = polygon_bbox(all_pts)
            spacing = max(line_width, line_width * (100.0 / max(infill_density, 1.0)))
            lines.append("; Infill")
            y = ymin + spacing
            direction = 1
            while y < ymax - 1e-6:
                if direction > 0:
                    travel_to(xmin, y, z)
                    extrude_to(xmax, y, z)
                else:
                    travel_to(xmax, y, z)
                    extrude_to(xmin, y, z)
                direction *= -1
                y += spacing

    lines.extend(
        [
            "; Finishing",
            f"G1 Z{z_max + SAFE_Z_MM:.3f} F200 ; Lift nozzle",
            f"G1 X0 Y0 F{feed_rate:.0f} ; Move to front",
            "M104 S0 ; Turn off extruder",
            "M140 S0 ; Turn off bed",
            "M84 ; Disable steppers",
            "M30 ; End program",
        ]
    )
    return lines


def generate_milling_gcode(
    vectors: np.ndarray,
    *,
    spindle_speed: float = 10000.0,
    feed_rate: float = 1000.0,
    cut_depth: float = 0.5,
    step_over: float = 1.0,
    plunge_feed: float = 200.0,
    safe_z: float = SAFE_Z_MM,
) -> List[str]:
    z_min = float(np.min(vectors[:, :, 2]))
    z_max = float(np.max(vectors[:, :, 2]))
    x_min = float(np.min(vectors[:, :, 0]))
    y_min = float(np.min(vectors[:, :, 1]))
    x_max = float(np.max(vectors[:, :, 0]))
    y_max = float(np.max(vectors[:, :, 1]))
    stepdown = max(cut_depth, 0.05)
    lines = [
        "; Generated G-code for Milling",
        f"; Spindle speed: {int(spindle_speed)} RPM",
        f"; Feed rate: {feed_rate:.0f} mm/min",
        f"; Cut depth: {cut_depth:.1f} mm",
        f"; Step over: {step_over:.1f} mm",
        "G21 ; Set units to millimeters",
        "G90 ; Absolute positioning",
        f"G0 Z{safe_z:.3f}",
        f"M3 S{int(spindle_speed)} ; Start spindle",
        f"G0 X{x_min:.3f} Y{y_min:.3f}",
    ]

    z = z_max - stepdown
    pass_index = 0
    while z >= z_min - 1e-9:
        current_z = max(z, z_min)
        lines.append(f"; PASS {pass_index} Z{current_z:.3f}")
        segments = slice_mesh_at_z(vectors, current_z if current_z > z_min else z_min + 1e-4)
        polygons = chain_segments(segments)
        if not polygons:
            polygons = [[
                (x_min, y_min),
                (x_max, y_min),
                (x_max, y_max),
                (x_min, y_max),
                (x_min, y_min),
            ]]
        for poly in polygons:
            if len(poly) < 2:
                continue
            lines.append(f"G0 Z{safe_z:.3f}")
            lines.append(f"G0 X{poly[0][0]:.3f} Y{poly[0][1]:.3f}")
            lines.append(f"G1 Z{current_z:.3f} F{plunge_feed:.0f}")
            for point in poly[1:]:
                lines.append(f"G1 X{point[0]:.3f} Y{point[1]:.3f} F{feed_rate:.0f}")
        # параллельные проходы внутри габарита
        y = y_min
        direction = 1
        lines.append(f"G0 Z{safe_z:.3f}")
        while y <= y_max + 1e-9:
            x_start, x_end = (x_min, x_max) if direction > 0 else (x_max, x_min)
            lines.append(f"G0 X{x_start:.3f} Y{y:.3f}")
            lines.append(f"G1 Z{current_z:.3f} F{plunge_feed:.0f}")
            lines.append(f"G1 X{x_end:.3f} Y{y:.3f} F{feed_rate:.0f}")
            lines.append(f"G0 Z{safe_z:.3f}")
            y += max(step_over, 0.1)
            direction *= -1
        pass_index += 1
        if current_z <= z_min + 1e-9:
            break
        z -= stepdown

    lines.extend(
        [
            "; Finishing",
            f"G0 Z{safe_z:.3f} ; Lift tool",
            "G0 X0 Y0",
            "M5 ; Stop spindle",
            "M30 ; End program",
        ]
    )
    return lines


def generate_laser_gcode(
    image: "Image.Image",
    *,
    laser_power: float = 50.0,
    engraving_speed: float = 200.0,
    resolution: float = 0.10,
    s_max: float = 1000.0,
    safe_z: float = SAFE_Z_MM,
) -> List[str]:
    gray = image.convert("L")
    width_px, height_px = gray.size
    pixels = np.array(gray)
    width_mm = width_px * resolution
    height_mm = height_px * resolution
    power_scale = max(0.0, min(laser_power, 100.0)) / 100.0
    lines = [
        "; Generated G-code for Laser Engraving",
        f"; Laser power: {laser_power:.0f}%",
        f"; Engraving speed: {engraving_speed:.0f} mm/min",
        f"; Resolution: {resolution:.2f} mm",
        f"; Size: {width_mm:.2f} x {height_mm:.2f} mm",
        "G21 ; Set units to millimeters",
        "G90 ; Absolute positioning",
        "M5 ; Laser off",
        f"G0 Z{safe_z:.3f} ; Lift laser head",
        "G0 X0 Y0",
        "M4 ; Dynamic laser power",
    ]
    for row in range(height_px):
        y = (height_px - 1 - row) * resolution
        left_to_right = row % 2 == 0
        cols = range(width_px) if left_to_right else range(width_px - 1, -1, -1)
        first = True
        for col in cols:
            x = col * resolution
            darkness = 1.0 - (float(pixels[row, col]) / 255.0)
            s_value = int(round(darkness * power_scale * s_max))
            if first:
                lines.append(f"G0 X{x:.3f} Y{y:.3f}")
                lines.append("S0")
                first = False
            lines.append(f"G1 X{x:.3f} Y{y:.3f} S{s_value} F{engraving_speed:.0f}")
        lines.append("G1 S0")
    lines.extend(
        [
            "; Finishing",
            "M5 ; Laser off",
            f"G0 Z{safe_z:.3f}",
            "G0 X0 Y0",
            "M30 ; End program",
        ]
    )
    return lines


class GrblSerialClient:
    """Потокобезопасный клиент GRBL с ожиданием ok/error."""

    def __init__(self, serial_conn=None, timeout: float = 5.0):
        self.serial = serial_conn
        self.timeout = timeout
        self.lock = threading.RLock()
        self._write_lock = threading.Lock()
        self._pending_lines: List[str] = []
        self.last_status: Optional[Dict[str, object]] = None

    @property
    def is_open(self) -> bool:
        return bool(self.serial is not None and getattr(self.serial, "is_open", False))

    def connect(self, port: str, baudrate: int = 115200, timeout: float = 0.2):
        if serial is None:
            raise RuntimeError("pyserial не установлен")
        with self.lock:
            self._close_unlocked()
            self.serial = serial.Serial(port, baudrate, timeout=timeout)
            self._pending_lines.clear()
            self.drain_startup()
            return self.serial

    def close(self) -> None:
        with self.lock:
            self._close_unlocked()

    def _close_unlocked(self) -> None:
        if self.serial is not None:
            try:
                if getattr(self.serial, "is_open", False):
                    self.serial.close()
            finally:
                self.serial = None
                self._pending_lines.clear()

    def drain_startup(self, wait_s: float = 2.0) -> List[str]:
        lines: List[str] = []
        deadline = time.time() + wait_s
        with self.lock:
            while time.time() < deadline:
                line = self._readline()
                if line:
                    lines.append(line)
                    if "Grbl" in line or line.lower().startswith("ok"):
                        break
                else:
                    time.sleep(0.05)
        return lines

    def _readline(self) -> str:
        if self._pending_lines:
            return self._pending_lines.pop(0)
        if not self.is_open:
            return ""
        raw = self.serial.readline()
        if not raw:
            return ""
        if isinstance(raw, bytes):
            return raw.decode("utf-8", errors="replace").strip()
        return str(raw).strip()

    def _stash_line(self, line: str) -> None:
        if line:
            self._pending_lines.append(line)

    def write_raw(self, data: bytes) -> None:
        with self._write_lock:
            if not self.is_open:
                raise RuntimeError("Соединение не установлено.")
            self.serial.write(data)
            if hasattr(self.serial, "flush"):
                self.serial.flush()

    def send_realtime(self, command: bytes) -> None:
        # Real-time bytes must not wait for an in-flight send_line()/query_status().
        self.write_raw(command)

    def feed_hold(self) -> None:
        self.send_realtime(b"!")

    def resume(self) -> None:
        self.send_realtime(b"~")

    def soft_reset(self) -> None:
        self.send_realtime(b"\x18")

    def query_status(self) -> Optional[Dict[str, object]]:
        acquired = self.lock.acquire(blocking=False)
        if not acquired:
            return self.last_status
        try:
            if not self.is_open:
                return self.last_status
            self.write_raw(b"?")
            deadline = time.time() + 1.0
            while time.time() < deadline:
                line = self._readline()
                if not line:
                    time.sleep(0.01)
                    continue
                parsed = parse_grbl_status(line)
                if parsed:
                    self.last_status = parsed
                    return parsed
                # Preserve ok/error/ALARM and any other payload for the waiter.
                self._stash_line(line)
            return self.last_status
        finally:
            self.lock.release()

    def send_line(self, command: str, timeout: Optional[float] = None) -> str:
        timeout = self.timeout if timeout is None else timeout
        payload = command.strip()
        if not payload:
            return "ok"
        with self.lock:
            if not self.is_open:
                raise RuntimeError("Соединение не установлено.")
            self.write_raw((payload + "\n").encode("utf-8"))
            deadline = time.time() + timeout
            collected: List[str] = []
            while time.time() < deadline:
                line = self._readline()
                if not line:
                    time.sleep(0.01)
                    continue
                collected.append(line)
                parsed = parse_grbl_status(line)
                if parsed:
                    self.last_status = parsed
                    continue
                lower = line.lower()
                if lower.startswith("ok"):
                    return line
                if lower.startswith("error"):
                    raise RuntimeError(line)
                if line.startswith("ALARM"):
                    raise RuntimeError(line)
            raise TimeoutError(f"Нет ответа ok на команду: {payload}; получено: {collected}")

    def emergency_stop(self) -> None:
        try:
            self.soft_reset()
        except Exception:
            pass
        try:
            if self.is_open:
                self.send_line("M5", timeout=1.0)
        except Exception:
            try:
                self.write_raw(b"M5\n")
            except Exception:
                pass


class GrblWorker(QThread):
    connected = pyqtSignal(bool, str)
    log = pyqtSignal(str)
    status = pyqtSignal(dict)
    line_done = pyqtSignal(int)
    finished_stream = pyqtSignal()
    error = pyqtSignal(str)

    def __init__(self, client: GrblSerialClient, parent=None):
        super().__init__(parent)
        self.client = client
        self._port = ""
        self._baud = 115200
        self._commands: List[str] = []
        self._index = 0
        self._streaming = False
        self._paused = False
        self._stop = False
        self._connect_requested = False
        self._poll = True
        self._mutex = threading.Lock()

    def request_connect(self, port: str, baudrate: int = 115200) -> None:
        with self._mutex:
            self._port = port
            self._baud = baudrate
            self._connect_requested = True
            self._stop = False

    def start_stream(self, lines: Sequence[str], start_index: int = 0) -> None:
        with self._mutex:
            self._commands = list(lines)
            self._index = start_index
            self._streaming = True
            self._paused = False
            self._stop = False

    def pause_stream(self) -> None:
        with self._mutex:
            self._paused = True
        if not self.client.is_open:
            return
        try:
            self.client.feed_hold()
        except Exception as exc:
            self.error.emit(str(exc))

    def resume_stream(self) -> None:
        with self._mutex:
            self._paused = False
        if not self.client.is_open:
            return
        try:
            self.client.resume()
        except Exception as exc:
            self.error.emit(str(exc))

    def stop_stream(self) -> None:
        with self._mutex:
            self._streaming = False
            self._paused = False
            self._stop = True
            self._commands = []
        if not self.client.is_open:
            return
        try:
            self.client.feed_hold()
            self.client.send_line("M5", timeout=1.0)
            self.client.soft_reset()
        except Exception:
            try:
                self.client.soft_reset()
            except Exception:
                pass

    def emergency(self) -> None:
        with self._mutex:
            self._streaming = False
            self._paused = False
            self._stop = True
            self._commands = []
        if self.client.is_open:
            self.client.emergency_stop()

    def shutdown(self) -> None:
        self._poll = False
        self._stop = True
        self._streaming = False

    def run(self) -> None:
        last_poll = 0.0
        while self._poll:
            if self._connect_requested:
                port, baud = self._port, self._baud
                self._connect_requested = False
                try:
                    self.client.connect(port, baud)
                    self.connected.emit(True, f"Подключено к {port} на скорости {baud}")
                except Exception as exc:
                    self.connected.emit(False, str(exc))
            if self._streaming and not self._paused and not self._stop:
                with self._mutex:
                    index = self._index
                    commands = self._commands
                if index >= len(commands):
                    self._streaming = False
                    self.finished_stream.emit()
                else:
                    line = commands[index].strip()
                    try:
                        if line and not line.startswith(";"):
                            self.client.send_line(line)
                        self.line_done.emit(index)
                        with self._mutex:
                            self._index = index + 1
                    except Exception as exc:
                        self._streaming = False
                        self.error.emit(str(exc))
            now = time.time()
            if self.client.is_open and now - last_poll >= 0.25:
                try:
                    parsed = self.client.query_status()
                    if parsed:
                        self.status.emit(parsed)
                except Exception:
                    pass
                last_poll = now
            self.msleep(20)


class SerialCommandWorker(QThread):
    """Фоновая очередь ручных команд и jog, чтобы не блокировать GUI."""

    log = pyqtSignal(str)
    error = pyqtSignal(str)
    command_applied = pyqtSignal(str)
    jog_applied = pyqtSignal(str, float)

    def __init__(self, client: GrblSerialClient, parent=None):
        super().__init__(parent)
        self.client = client
        self._queue: queue.Queue = queue.Queue()
        self._alive = True
        self._state_lock = threading.Lock()
        self._pending = 0
        self._jog_active = False

    def is_idle(self) -> bool:
        with self._state_lock:
            return self._pending == 0

    def jog_busy(self) -> bool:
        with self._state_lock:
            return self._jog_active

    def submit_commands(self, commands: Sequence[str]) -> bool:
        payload = [str(command).strip() for command in commands if str(command).strip()]
        if not payload:
            return False
        with self._state_lock:
            self._pending += 1
        self._queue.put({"kind": "manual", "commands": payload})
        return True

    def submit_jog(self, commands: Sequence[str], axis: str, distance: float) -> bool:
        payload = [str(command).strip() for command in commands if str(command).strip()]
        if not payload:
            return False
        with self._state_lock:
            if self._jog_active:
                return False
            self._jog_active = True
            self._pending += 1
        self._queue.put(
            {
                "kind": "jog",
                "commands": payload,
                "axis": axis,
                "distance": float(distance),
            }
        )
        return True

    def shutdown(self) -> None:
        self._alive = False
        self._queue.put(None)

    def run(self) -> None:
        while self._alive:
            item = self._queue.get()
            if item is None:
                break
            kind = item.get("kind", "manual")
            try:
                for command in item.get("commands", []):
                    response = self.client.send_line(command)
                    self.log.emit(f"Ответ: {response}")
                    self.command_applied.emit(command)
                if kind == "jog":
                    self.jog_applied.emit(str(item.get("axis", "")), float(item.get("distance", 0.0)))
            except Exception as exc:
                self.error.emit(str(exc))
            finally:
                with self._state_lock:
                    self._pending = max(0, self._pending - 1)
                    if kind == "jog":
                        self._jog_active = False


def button_style(color: str, hover: str, pressed: str, text: str = "white") -> str:
    return f"""
        QPushButton {{
            background-color: {color};
            color: {text};
            font-size: 14px;
            font-weight: bold;
            border: none;
            padding: 8px 16px;
            border-radius: 4px;
        }}
        QPushButton:hover {{ background-color: {hover}; }}
        QPushButton:pressed {{ background-color: {pressed}; }}
    """


SLIDER_STYLE = """
    QSlider::groove:horizontal {{
        height: 8px;
        background: #ddd;
        border-radius: 4px;
    }}
    QSlider::handle:horizontal {{
        width: 16px;
        margin: -4px 0;
        border-radius: 8px;
        background: {color};
    }}
"""

GROUP_STYLE = """
    QGroupBox {
        font-size: 14px;
        font-weight: bold;
        border: 1px solid #ccc;
        border-radius: 4px;
        margin-top: 10px;
        padding-top: 15px;
    }
"""


class MplCanvas(FigureCanvas):
    def __init__(self, parent=None, width=5, height=4, dpi=100):
        fig = Figure(figsize=(width, height), dpi=dpi)
        self.axes = fig.add_subplot(111, projection="3d")
        super().__init__(fig)
        self.setParent(parent)
        self.setMinimumSize(240, 180)
        self.setSizePolicy(QSizePolicy.Expanding, QSizePolicy.Expanding)
        self.path_x: List[float] = []
        self.path_y: List[float] = []
        self.path_z: List[float] = []
        self._autoscale_axes([0, 1], [0, 1], [0, 1])
        self.axes.set_xlabel("X (мм)")
        self.axes.set_ylabel("Y (мм)")
        self.axes.set_zlabel("Z (мм)")
        self.axes.grid(True)

    def _autoscale_axes(self, xs, ys, zs) -> None:
        def limits(values):
            if not values:
                return -1.0, 1.0
            vmin, vmax = float(min(values)), float(max(values))
            if abs(vmax - vmin) < 1e-6:
                vmin -= 1.0
                vmax += 1.0
            pad = max((vmax - vmin) * 0.08, 1.0)
            return vmin - pad, vmax + pad

        self.axes.set_xlim(*limits(list(xs)))
        self.axes.set_ylim(*limits(list(ys)))
        self.axes.set_zlim(*limits(list(zs)))

    def update_path(self, x, y, z) -> None:
        self.path_x.append(x)
        self.path_y.append(y)
        self.path_z.append(z)

    def draw_path(self) -> None:
        self.axes.cla()
        self.axes.set_xlabel("X (мм)")
        self.axes.set_ylabel("Y (мм)")
        self.axes.set_zlabel("Z (мм)")
        self.axes.grid(True)
        if self.path_x:
            self.axes.plot(self.path_x, self.path_y, self.path_z, color="blue", linewidth=1, alpha=0.7)
            self.axes.scatter(self.path_x[-1], self.path_y[-1], self.path_z[-1], color="red", s=50)
            self._autoscale_axes(self.path_x, self.path_y, self.path_z)
        else:
            self._autoscale_axes([0, 1], [0, 1], [0, 1])
        self.draw()

    def reset_path(self) -> None:
        self.path_x, self.path_y, self.path_z = [], [], []
        self.draw_path()

    def set_preview_path(self, path_x, path_y, path_z) -> None:
        self.path_x = list(path_x)
        self.path_y = list(path_y)
        self.path_z = list(path_z)
        self.draw_path()

    def plot_3d_model(self, mesh) -> None:
        self.axes.cla()
        self.axes.set_xlabel("X (мм)")
        self.axes.set_ylabel("Y (мм)")
        self.axes.set_zlabel("Z (мм)")
        self.axes.grid(True)
        collection = Poly3DCollection(mesh.vectors, alpha=0.7, linewidths=0.5, edgecolor="k")
        collection.set_facecolor((0.5, 0.7, 1.0, 0.7))
        self.axes.add_collection3d(collection)
        points = np.array(mesh.vectors).reshape(-1, 3)
        self._autoscale_axes(points[:, 0], points[:, 1], points[:, 2])
        self.draw()


class BaseModeWidget(QWidget):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.parent = parent
        self.layout = QVBoxLayout()
        self.setLayout(self.layout)

    def init_ui(self) -> None:
        pass

    def update_coordinates(self) -> None:
        if hasattr(self.parent, "update_coordinates"):
            self.parent.update_coordinates()


class Printer3DWidget(BaseModeWidget):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.init_printer_ui()

    def _add_slider(self, grid, row, title, minimum, maximum, value, color, callback):
        label = QLabel(title)
        label.setStyleSheet("font-size: 14px;")
        label.setWordWrap(True)
        label.setSizePolicy(QSizePolicy.Preferred, QSizePolicy.Preferred)
        slider = QSlider(Qt.Horizontal)
        slider.setMinimum(minimum)
        slider.setMaximum(maximum)
        slider.setValue(value)
        slider.setStyleSheet(SLIDER_STYLE.format(color=color))
        slider.setSizePolicy(QSizePolicy.Expanding, QSizePolicy.Fixed)
        slider.valueChanged.connect(callback)
        value_label = QLabel()
        value_label.setStyleSheet("font-size: 14px;")
        value_label.setWordWrap(True)
        value_label.setMinimumWidth(180)
        value_label.setSizePolicy(QSizePolicy.Expanding, QSizePolicy.Preferred)
        grid.addWidget(label, row, 0)
        grid.addWidget(slider, row, 1)
        grid.addWidget(value_label, row + 1, 0, 1, 2)
        grid.setColumnStretch(0, 1)
        grid.setColumnStretch(1, 2)
        return slider, value_label

    def init_printer_ui(self) -> None:
        self.printer_parameters_group = QGroupBox("Параметры 3D-печати")
        self.printer_parameters_group.setStyleSheet(GROUP_STYLE)
        grid = QGridLayout()
        p = self.parent
        self.feed_rate_slider, self.feed_rate_value_label = self._add_slider(
            grid, 0, "Скорость перемещения (мм/мин):", 100, 2000, int(p.feed_rate), "#2196F3", self.update_feed_rate
        )
        self.update_feed_rate(int(p.feed_rate))
        self.extruder_temp_slider, self.extruder_temp_value_label = self._add_slider(
            grid, 2, "Температура экструдера (°C):", 180, 260, int(p.extruder_temp), "#FF5722", self.update_extruder_temp
        )
        self.update_extruder_temp(int(p.extruder_temp))
        self.bed_temp_slider, self.bed_temp_value_label = self._add_slider(
            grid, 4, "Температура стола (°C):", 0, 120, int(p.bed_temp), "#795548", self.update_bed_temp
        )
        self.update_bed_temp(int(p.bed_temp))
        self.layer_height_slider, self.layer_height_value_label = self._add_slider(
            grid, 6, "Высота слоя (мм):", 5, 300, int(p.layer_height * 100), "#9C27B0", self.update_layer_height
        )
        self.update_layer_height(int(p.layer_height * 100))
        self.print_speed_slider, self.print_speed_value_label = self._add_slider(
            grid, 8, "Скорость печати (%):", 10, 150, int(p.print_speed), "#4CAF50", self.update_print_speed
        )
        self.update_print_speed(int(p.print_speed))
        self.infill_density_slider, self.infill_density_value_label = self._add_slider(
            grid, 10, "Плотность заполнения (%):", 0, 100, int(p.infill_density), "#FFC107", self.update_infill_density
        )
        self.update_infill_density(int(p.infill_density))
        self.printer_parameters_group.setLayout(grid)
        self.layout.addWidget(self.printer_parameters_group)

        self.load_3d_model_button = QPushButton("Загрузить 3D-модель")
        self.load_3d_model_button.setStyleSheet(button_style("#009688", "#008374", "#007062"))
        self.load_3d_model_button.setFixedHeight(40)
        self.load_3d_model_button.clicked.connect(self.load_3d_model)
        self.layout.addWidget(self.load_3d_model_button)

        self.generate_gcode_button = QPushButton("Сгенерировать G-код из 3D-модели")
        self.generate_gcode_button.setStyleSheet(button_style("#00BCD4", "#0097A7", "#00838F"))
        self.generate_gcode_button.setFixedHeight(40)
        self.generate_gcode_button.clicked.connect(self.generate_gcode_from_model)
        self.layout.addWidget(self.generate_gcode_button)
        self.layout.addStretch()

    def load_3d_model(self) -> None:
        file_path, _ = QFileDialog.getOpenFileName(
            self, "Выберите 3D-модель для печати", "", "STL Files (*.stl);;All Files (*)"
        )
        if file_path:
            self.parent.output_text.append(f"Загружаю 3D-модель для печати: {file_path}")
            self.load_stl_file(file_path)

    def load_stl_file(self, file_path: str) -> None:
        try:
            if stl_mesh is None:
                raise ImportError("numpy-stl")
            mesh = stl_mesh.Mesh.from_file(file_path)
            self.parent.mesh = mesh
            self.parent.output_text.append(f"STL файл загружен: {file_path}")
            self.parent.output_text.append(f"Количество граней: {len(mesh.vectors)}")
            self.parent.canvas.plot_3d_model(mesh)
            self.parent.switch_to_model_view()
        except ImportError:
            self.parent.output_text.append(
                "Для работы с STL файлами установите библиотеку numpy-stl: pip install numpy-stl"
            )
        except Exception as exc:
            self.parent.output_text.append(f"Ошибка при чтении STL файла: {exc}")
            traceback.print_exc()

    def generate_gcode_from_model(self) -> None:
        if self.parent.mesh is None:
            self.parent.output_text.append("Сначала загрузите 3D-модель.")
            return
        try:
            self.parent.output_text.append("Начало генерации G-кода из 3D-модели...")
            lines = generate_print_gcode(
                self.parent.mesh.vectors,
                layer_height=self.parent.layer_height,
                feed_rate=self.parent.feed_rate,
                print_speed=self.parent.print_speed,
                infill_density=self.parent.infill_density,
                extruder_temp=self.parent.extruder_temp,
                bed_temp=self.parent.bed_temp,
            )
            self.parent.set_gcode_lines(lines)
            self.parent.output_text.append("Генерация G-кода завершена.")
        except Exception as exc:
            self.parent.output_text.append(f"Ошибка при генерации G-кода: {exc}")
            traceback.print_exc()

    def update_feed_rate(self, value: int) -> None:
        self.parent.feed_rate = value
        self.feed_rate_value_label.setText(f"Текущая скорость: {value} мм/мин")

    def update_extruder_temp(self, value: int) -> None:
        self.parent.extruder_temp = value
        self.extruder_temp_value_label.setText(f"Текущая температура экструдера: {value} °C")

    def update_bed_temp(self, value: int) -> None:
        self.parent.bed_temp = value
        self.bed_temp_value_label.setText(f"Текущая температура стола: {value} °C")

    def update_layer_height(self, value: int) -> None:
        self.parent.layer_height = value / 100.0
        self.layer_height_value_label.setText(f"Текущая высота слоя: {self.parent.layer_height:.2f} мм")

    def update_print_speed(self, value: int) -> None:
        self.parent.print_speed = value
        self.print_speed_value_label.setText(f"Текущая скорость печати: {value} %")

    def update_infill_density(self, value: int) -> None:
        self.parent.infill_density = value
        self.infill_density_value_label.setText(f"Текущая плотность заполнения: {value} %")


class MillingWidget(BaseModeWidget):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.spindle_speed = 10000
        self.cut_depth = 0.5
        self.step_over = 1.0
        self.init_milling_ui()

    def init_milling_ui(self) -> None:
        group = QGroupBox("Параметры фрезеровки")
        group.setStyleSheet(GROUP_STYLE)
        grid = QGridLayout()
        p = self.parent

        self.feed_rate_label = QLabel("Скорость перемещения (мм/мин):")
        self.feed_rate_slider = QSlider(Qt.Horizontal)
        self.feed_rate_slider.setMinimum(100)
        self.feed_rate_slider.setMaximum(2000)
        self.feed_rate_slider.setValue(int(p.feed_rate))
        self.feed_rate_slider.setStyleSheet(SLIDER_STYLE.format(color="#2196F3"))
        self.feed_rate_slider.valueChanged.connect(self.update_feed_rate)
        self.feed_rate_value_label = QLabel(f"Текущая скорость: {int(p.feed_rate)} мм/мин")
        self.feed_rate_label.setWordWrap(True)
        self.feed_rate_value_label.setWordWrap(True)
        grid.addWidget(self.feed_rate_label, 0, 0)
        grid.addWidget(self.feed_rate_slider, 0, 1)
        grid.addWidget(self.feed_rate_value_label, 1, 0, 1, 2)

        self.spindle_speed_label = QLabel("Скорость шпинделя (об/мин):")
        self.spindle_speed_slider = QSlider(Qt.Horizontal)
        self.spindle_speed_slider.setMinimum(1000)
        self.spindle_speed_slider.setMaximum(24000)
        self.spindle_speed_slider.setValue(10000)
        self.spindle_speed_slider.setStyleSheet(SLIDER_STYLE.format(color="#4CAF50"))
        self.spindle_speed_slider.valueChanged.connect(self.update_spindle_speed)
        self.spindle_speed_value_label = QLabel("Текущая скорость шпинделя: 10000 об/мин")
        self.spindle_speed_label.setWordWrap(True)
        self.spindle_speed_value_label.setWordWrap(True)
        grid.addWidget(self.spindle_speed_label, 2, 0)
        grid.addWidget(self.spindle_speed_slider, 2, 1)
        grid.addWidget(self.spindle_speed_value_label, 3, 0, 1, 2)

        self.cut_depth_label = QLabel("Глубина резания (мм):")
        self.cut_depth_slider = QSlider(Qt.Horizontal)
        self.cut_depth_slider.setMinimum(1)
        self.cut_depth_slider.setMaximum(20)
        self.cut_depth_slider.setValue(5)
        self.cut_depth_slider.setStyleSheet(SLIDER_STYLE.format(color="#FF5722"))
        self.cut_depth_slider.valueChanged.connect(self.update_cut_depth)
        self.cut_depth_value_label = QLabel("Текущая глубина резания: 0.5 мм")
        self.cut_depth_label.setWordWrap(True)
        self.cut_depth_value_label.setWordWrap(True)
        grid.addWidget(self.cut_depth_label, 4, 0)
        grid.addWidget(self.cut_depth_slider, 4, 1)
        grid.addWidget(self.cut_depth_value_label, 5, 0, 1, 2)

        self.step_over_label = QLabel("Шаг между проходами (мм):")
        self.step_over_slider = QSlider(Qt.Horizontal)
        self.step_over_slider.setMinimum(1)
        self.step_over_slider.setMaximum(50)
        self.step_over_slider.setValue(10)
        self.step_over_slider.setStyleSheet(SLIDER_STYLE.format(color="#9C27B0"))
        self.step_over_slider.valueChanged.connect(self.update_step_over)
        self.step_over_value_label = QLabel("Текущий шаг между проходами: 1.0 мм")
        self.step_over_label.setWordWrap(True)
        self.step_over_value_label.setWordWrap(True)
        grid.addWidget(self.step_over_label, 6, 0)
        grid.addWidget(self.step_over_slider, 6, 1)
        grid.addWidget(self.step_over_value_label, 7, 0, 1, 2)
        grid.setColumnStretch(0, 1)
        grid.setColumnStretch(1, 2)

        group.setLayout(grid)
        self.layout.addWidget(group)

        self.load_milling_model_button = QPushButton("Загрузить модель для фрезеровки")
        self.load_milling_model_button.setStyleSheet(button_style("#009688", "#008374", "#007062"))
        self.load_milling_model_button.setFixedHeight(40)
        self.load_milling_model_button.clicked.connect(self.load_milling_model)
        self.layout.addWidget(self.load_milling_model_button)

        self.generate_milling_gcode_button = QPushButton("Сгенерировать G-код для фрезеровки")
        self.generate_milling_gcode_button.setStyleSheet(button_style("#00BCD4", "#0097A7", "#00838F"))
        self.generate_milling_gcode_button.setFixedHeight(40)
        self.generate_milling_gcode_button.clicked.connect(self.generate_milling_gcode)
        self.layout.addWidget(self.generate_milling_gcode_button)
        self.layout.addStretch()

    def load_milling_model(self) -> None:
        file_path, _ = QFileDialog.getOpenFileName(
            self, "Выберите 3D-модель для фрезеровки", "", "STL Files (*.stl);;All Files (*)"
        )
        if file_path:
            self.parent.output_text.append(f"Загружаю 3D-модель для фрезеровки: {file_path}")
            self.load_stl_file(file_path)

    def load_stl_file(self, file_path: str) -> None:
        try:
            mesh = stl_mesh.Mesh.from_file(file_path)
            self.parent.mesh = mesh
            self.parent.canvas.plot_3d_model(mesh)
            self.parent.switch_to_model_view()
            self.parent.output_text.append(f"STL файл загружен: {file_path}")
        except Exception as exc:
            self.parent.output_text.append(f"Ошибка при чтении STL файла: {exc}")

    def generate_milling_gcode(self) -> None:
        if self.parent.mesh is None:
            self.parent.output_text.append("Сначала загрузите 3D-модель для фрезеровки.")
            return
        try:
            self.parent.output_text.append("Начало генерации G-кода для фрезеровки...")
            lines = generate_milling_gcode(
                self.parent.mesh.vectors,
                spindle_speed=self.spindle_speed,
                feed_rate=self.parent.feed_rate,
                cut_depth=self.cut_depth,
                step_over=self.step_over,
            )
            self.parent.set_gcode_lines(lines)
            self.parent.output_text.append("Генерация G-кода для фрезеровки завершена.")
        except Exception as exc:
            self.parent.output_text.append(f"Ошибка при генерации G-кода для фрезеровки: {exc}")
            traceback.print_exc()

    def update_feed_rate(self, value: int) -> None:
        self.parent.feed_rate = value
        self.feed_rate_value_label.setText(f"Текущая скорость: {value} мм/мин")

    def update_spindle_speed(self, value: int) -> None:
        self.spindle_speed = value
        self.spindle_speed_value_label.setText(f"Текущая скорость шпинделя: {value} об/мин")

    def update_cut_depth(self, value: int) -> None:
        self.cut_depth = value / 10.0
        self.cut_depth_value_label.setText(f"Текущая глубина резания: {self.cut_depth:.1f} мм")

    def update_step_over(self, value: int) -> None:
        self.step_over = value / 10.0
        self.step_over_value_label.setText(f"Текущий шаг между проходами: {self.step_over:.1f} мм")


class LaserWidget(BaseModeWidget):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.laser_power = 50
        self.engraving_speed = 200
        self.resolution = 0.10
        self.laser_image = None
        self.laser_image_path = None
        self.init_laser_ui()

    def init_laser_ui(self) -> None:
        group = QGroupBox("Параметры лазерной гравировки")
        group.setStyleSheet(GROUP_STYLE)
        grid = QGridLayout()

        self.laser_power_label = QLabel("Мощность лазера (%):")
        self.laser_power_slider = QSlider(Qt.Horizontal)
        self.laser_power_slider.setMinimum(10)
        self.laser_power_slider.setMaximum(100)
        self.laser_power_slider.setValue(50)
        self.laser_power_slider.valueChanged.connect(self.update_laser_power)
        self.laser_power_value_label = QLabel("Текущая мощность лазера: 50 %")
        self.laser_power_label.setWordWrap(True)
        self.laser_power_value_label.setWordWrap(True)
        grid.addWidget(self.laser_power_label, 0, 0)
        grid.addWidget(self.laser_power_slider, 0, 1)
        grid.addWidget(self.laser_power_value_label, 1, 0, 1, 2)

        self.engraving_speed_label = QLabel("Скорость гравировки (мм/мин):")
        self.engraving_speed_slider = QSlider(Qt.Horizontal)
        self.engraving_speed_slider.setMinimum(50)
        self.engraving_speed_slider.setMaximum(1000)
        self.engraving_speed_slider.setValue(200)
        self.engraving_speed_slider.valueChanged.connect(self.update_engraving_speed)
        self.engraving_speed_value_label = QLabel("Текущая скорость гравировки: 200 мм/мин")
        self.engraving_speed_label.setWordWrap(True)
        self.engraving_speed_value_label.setWordWrap(True)
        grid.addWidget(self.engraving_speed_label, 2, 0)
        grid.addWidget(self.engraving_speed_slider, 2, 1)
        grid.addWidget(self.engraving_speed_value_label, 3, 0, 1, 2)

        self.resolution_label = QLabel("Разрешение (мм):")
        self.resolution_slider = QSlider(Qt.Horizontal)
        self.resolution_slider.setMinimum(1)
        self.resolution_slider.setMaximum(20)
        self.resolution_slider.setValue(10)
        self.resolution_slider.valueChanged.connect(self.update_resolution)
        self.resolution_value_label = QLabel("Текущее разрешение: 0.10 мм")
        self.resolution_label.setWordWrap(True)
        self.resolution_value_label.setWordWrap(True)
        grid.addWidget(self.resolution_label, 4, 0)
        grid.addWidget(self.resolution_slider, 4, 1)
        grid.addWidget(self.resolution_value_label, 5, 0, 1, 2)
        grid.setColumnStretch(0, 1)
        grid.setColumnStretch(1, 2)

        group.setLayout(grid)
        self.layout.addWidget(group)

        self.load_laser_image_button = QPushButton("Загрузить изображение для гравировки")
        self.load_laser_image_button.setStyleSheet(button_style("#009688", "#008374", "#007062"))
        self.load_laser_image_button.setFixedHeight(40)
        self.load_laser_image_button.clicked.connect(self.load_laser_image)
        self.layout.addWidget(self.load_laser_image_button)

        self.generate_laser_gcode_button = QPushButton("Сгенерировать G-код для гравировки")
        self.generate_laser_gcode_button.setStyleSheet(button_style("#00BCD4", "#0097A7", "#00838F"))
        self.generate_laser_gcode_button.setFixedHeight(40)
        self.generate_laser_gcode_button.clicked.connect(self.generate_laser_gcode)
        self.layout.addWidget(self.generate_laser_gcode_button)
        self.layout.addStretch()

    def load_laser_image(self) -> None:
        file_path, _ = QFileDialog.getOpenFileName(
            self, "Выберите изображение для гравировки", "", "Image Files (*.png *.jpg *.bmp);;All Files (*)"
        )
        if file_path:
            self.load_laser_image_from_path(file_path)

    def load_laser_image_from_path(self, file_path: str) -> None:
        try:
            self.parent.output_text.append(f"Загружаю изображение для гравировки: {file_path}")
            if Image is None:
                raise RuntimeError("Pillow не установлен")
            self.laser_image = Image.open(file_path).convert("L")
            self.laser_image_path = file_path
            self.parent.output_text.append(
                f"Изображение загружено: {file_path} ({self.laser_image.size[0]}x{self.laser_image.size[1]})"
            )
        except Exception as exc:
            self.parent.output_text.append(f"Ошибка при загрузке изображения: {exc}")
            traceback.print_exc()

    def generate_laser_gcode(self) -> None:
        if self.laser_image is None:
            self.parent.output_text.append("Сначала загрузите изображение для гравировки.")
            return
        try:
            self.parent.output_text.append("Начало генерации G-кода для лазерной гравировки...")
            lines = generate_laser_gcode(
                self.laser_image,
                laser_power=self.laser_power,
                engraving_speed=self.engraving_speed,
                resolution=self.resolution,
            )
            self.parent.set_gcode_lines(lines)
            self.parent.output_text.append("Генерация G-кода для лазерной гравировки завершена.")
        except Exception as exc:
            self.parent.output_text.append(f"Ошибка при генерации G-кода для лазерной гравировки: {exc}")
            traceback.print_exc()

    def update_laser_power(self, value: int) -> None:
        self.laser_power = value
        self.laser_power_value_label.setText(f"Текущая мощность лазера: {value} %")

    def update_engraving_speed(self, value: int) -> None:
        self.engraving_speed = value
        self.engraving_speed_value_label.setText(f"Текущая скорость гравировки: {value} мм/мин")

    def update_resolution(self, value: int) -> None:
        self.resolution = value / 100.0
        self.resolution_value_label.setText(f"Текущее разрешение: {self.resolution:.2f} мм")


class RoboSkladUniversalCNC(QMainWindow):
    def __init__(self):
        super().__init__()
        self.setWindowTitle(APP_TITLE)
        self.setMinimumSize(800, 600)
        self.resize(1200, 800)
        font = QFont("Arial")
        QApplication.setFont(font)

        self.port = None
        self.baudrate = 115200
        self.serial_connection = None
        self.grbl = GrblSerialClient()
        self.worker = GrblWorker(self.grbl)
        self.worker.connected.connect(self._on_worker_connected)
        self.worker.log.connect(self._append_log)
        self.worker.status.connect(self._on_status)
        self.worker.line_done.connect(self._on_line_done)
        self.worker.finished_stream.connect(self._on_stream_finished)
        self.worker.error.connect(self._on_worker_error)
        self.worker.start()
        self.command_worker = SerialCommandWorker(self.grbl)
        self.command_worker.log.connect(self._append_log)
        self.command_worker.error.connect(self._on_manual_command_error)
        self.command_worker.command_applied.connect(self._on_manual_command_applied)
        self.command_worker.jog_applied.connect(self._on_jog_applied)
        self.command_worker.start()

        self.simulation_mode = True
        self.execution_paused = False
        self.execution_running = False
        self.execution_timer = QTimer()
        self.execution_timer.timeout.connect(self.execute_next_command)
        self.gcode_lines: List[str] = []
        self.gcode_file_path: Optional[str] = None
        self.current_line_index = 0
        self.x_pos = self.y_pos = self.z_pos = 0.0
        self.e_pos = self.a_pos = self.b_pos = self.c_pos = 0.0
        self.feed_rate = 1000
        self.extruder_temp = 200
        self.bed_temp = 60
        self.layer_height = 0.2
        self.print_speed = 50
        self.infill_density = 20
        self.mesh = None
        self.current_mode = "3d_printer"
        self.current_view_mode = "gcode"
        self.jog_steps = {
            "3d_printer": {"X": 1.0, "Y": 1.0, "Z": 1.0, "E": 1.0},
            "milling": {"X": 1.0, "Y": 1.0, "Z": 1.0, "A": 1.0, "B": 1.0, "C": 1.0},
            "laser": {"X": 1.0, "Y": 1.0, "Z": 1.0},
        }
        self.jog_timers: Dict[str, QTimer] = {}
        self.coord_labels: Dict[str, QLabel] = {}
        self.init_ui()

    def init_ui(self) -> None:
        central = QWidget()
        self.setCentralWidget(central)
        layout = QHBoxLayout(central)

        left = QWidget()
        left_layout = QVBoxLayout(left)
        self.connection_status_label = QLabel("Состояние: Симуляция")
        self.connection_status_label.setStyleSheet("color: orange; font-weight: bold; font-size: 14px;")
        left_layout.addWidget(self.connection_status_label)

        self.simulation_checkbox = QCheckBox("Режим симуляции")
        self.simulation_checkbox.setStyleSheet("font-size: 14px;")
        self.simulation_checkbox.stateChanged.connect(self.toggle_simulation_mode)
        self.simulation_checkbox.setChecked(True)
        left_layout.addWidget(self.simulation_checkbox)

        self.port_label = QLabel("Выберите порт:")
        left_layout.addWidget(self.port_label)
        self.port_combo = QComboBox()
        self.update_com_ports()
        left_layout.addWidget(self.port_combo)
        refresh_ports = QPushButton("Обновить порты")
        refresh_ports.clicked.connect(self.update_com_ports)
        left_layout.addWidget(refresh_ports)

        self.connect_button = QPushButton("Подключиться")
        self.connect_button.setStyleSheet(button_style("#4CAF50", "#45a049", "#3e8e41"))
        self.connect_button.clicked.connect(self.connect)
        self.disconnect_button = QPushButton("Отключиться")
        self.disconnect_button.setStyleSheet(button_style("#f44336", "#da190b", "#b71c1c"))
        self.disconnect_button.clicked.connect(self.disconnect)
        left_layout.addWidget(self.connect_button)
        left_layout.addWidget(self.disconnect_button)

        self.estop_button = QPushButton("Аварийный стоп (E-STOP)")
        self.estop_button.setStyleSheet(
            button_style("#b71c1c", "#d32f2f", "#7f0000")
            + "QPushButton { font-size: 16px; min-height: 48px; }"
        )
        self.estop_button.clicked.connect(self.emergency_stop)
        left_layout.addWidget(self.estop_button)

        self.printer_mode_button = QPushButton("3D-печать")
        self.milling_mode_button = QPushButton("Фрезеровка")
        self.laser_mode_button = QPushButton("Лазерная гравировка")
        self.printer_mode_button.clicked.connect(lambda: self.switch_mode("3d_printer"))
        self.milling_mode_button.clicked.connect(lambda: self.switch_mode("milling"))
        self.laser_mode_button.clicked.connect(lambda: self.switch_mode("laser"))
        left_layout.addWidget(self.printer_mode_button)
        left_layout.addWidget(self.milling_mode_button)
        left_layout.addWidget(self.laser_mode_button)

        load_btn = QPushButton("Загрузить G-code файл")
        load_btn.setStyleSheet(button_style("#2196F3", "#0b7dda", "#0a6ebd"))
        load_btn.clicked.connect(self.load_gcode_file)
        save_btn = QPushButton("Сохранить изменения")
        save_btn.setStyleSheet(button_style("#FF9800", "#e68a00", "#cc7a00"))
        save_btn.clicked.connect(self.save_gcode_changes)
        left_layout.addWidget(load_btn)
        left_layout.addWidget(save_btn)
        left_layout.addStretch()

        middle = QWidget()
        middle_layout = QVBoxLayout(middle)
        self.tab_widget = QTabWidget()
        self.gcode_display = QTextEdit()
        self.gcode_display.setStyleSheet(
            "QTextEdit { background-color: #1e1e1e; color: #d3d3d3; font-size: 14px; font-family: Consolas; }"
        )
        self.output_text = QTextEdit()
        self.output_text.setReadOnly(True)
        self.tab_widget.addTab(self.gcode_display, "G-code файл")
        self.tab_widget.addTab(self.output_text, "Выполнение")
        middle_layout.addWidget(self.tab_widget)

        self.mode_specific_container = QStackedWidget()
        self.printer_widget = Printer3DWidget(self)
        self.milling_widget = MillingWidget(self)
        self.laser_widget = LaserWidget(self)
        self.mode_specific_container.addWidget(self.printer_widget)
        self.mode_specific_container.addWidget(self.milling_widget)
        self.mode_specific_container.addWidget(self.laser_widget)
        middle_layout.addWidget(self.mode_specific_container)

        command_group = QGroupBox("Ручной ввод команд")
        command_group.setStyleSheet(GROUP_STYLE)
        command_layout = QHBoxLayout()
        self.command_input = QLineEdit()
        self.command_input.setPlaceholderText("Введите команду G-кода (например, G0 X50 Y50)")
        execute_btn = QPushButton("Выполнить команду")
        execute_btn.setStyleSheet(button_style("#4CAF50", "#45a049", "#3e8e41"))
        execute_btn.clicked.connect(self.execute_single_command)
        command_layout.addWidget(self.command_input)
        command_layout.addWidget(execute_btn)
        command_group.setLayout(command_layout)
        middle_layout.addWidget(command_group)

        controls = QHBoxLayout()
        self.start_button = QPushButton("Старт")
        self.start_button.setStyleSheet(button_style("#4CAF50", "#45a049", "#3e8e41"))
        self.start_button.clicked.connect(self.start_execution)
        self.pause_button = QPushButton("Пауза")
        self.pause_button.setStyleSheet(button_style("#FFC107", "#ffb300", "#ffa000", "black"))
        self.pause_button.clicked.connect(self.pause_execution)
        self.stop_button = QPushButton("Стоп")
        self.stop_button.setStyleSheet(button_style("#f44336", "#da190b", "#b71c1c"))
        self.stop_button.clicked.connect(self.stop_execution)
        controls.addWidget(self.start_button)
        controls.addWidget(self.pause_button)
        controls.addWidget(self.stop_button)
        middle_layout.addLayout(controls)

        right = QWidget()
        right_layout = QVBoxLayout(right)
        coords = QGroupBox("Текущие координаты")
        coords.setStyleSheet(GROUP_STYLE)
        coords_layout = QGridLayout()
        labels = [
            ("X", "X: 0.00 мм", 0, 0),
            ("Y", "Y: 0.00 мм", 0, 1),
            ("Z", "Z: 0.00 мм", 1, 0),
            ("E", "E: 0.00 мм", 1, 1),
            ("A", "A: 0.00 °", 2, 0),
            ("B", "B: 0.00 °", 2, 1),
            ("C", "C: 0.00 °", 3, 0),
        ]
        for axis, text, row, col in labels:
            label = QLabel(text)
            label.setWordWrap(True)
            label.setMinimumWidth(90)
            self.coord_labels[axis] = label
            coords_layout.addWidget(label, row, col)
        self.x_coord_label = self.coord_labels["X"]
        self.y_coord_label = self.coord_labels["Y"]
        self.z_coord_label = self.coord_labels["Z"]
        self.e_coord_label = self.coord_labels["E"]
        self.a_coord_label = self.coord_labels["A"]
        self.b_coord_label = self.coord_labels["B"]
        self.c_coord_label = self.coord_labels["C"]
        coords.setLayout(coords_layout)
        right_layout.addWidget(coords)

        self.jog_group = QGroupBox("Ручное управление осями")
        self.jog_group.setStyleSheet(GROUP_STYLE)
        self.jog_group.setSizePolicy(QSizePolicy.Preferred, QSizePolicy.Minimum)
        self.jog_layout = QGridLayout()
        self.jog_layout.setHorizontalSpacing(8)
        self.jog_layout.setVerticalSpacing(6)
        self.jog_group.setLayout(self.jog_layout)
        right_layout.addWidget(self.jog_group)

        self.homing_button = QPushButton("Возврат в ноль (Homing)")
        self.homing_button.setStyleSheet(button_style("#FFC107", "#ffb300", "#ffa000", "black"))
        self.homing_button.clicked.connect(self.homing)
        self.unlock_button = QPushButton("Разблокировать")
        self.unlock_button.setStyleSheet(button_style("#9C27B0", "#8e24aa", "#7b1fa2"))
        self.unlock_button.clicked.connect(self.unlock)
        right_layout.addWidget(self.homing_button)
        right_layout.addWidget(self.unlock_button)

        self.canvas = MplCanvas(self, width=5, height=4, dpi=100)
        self.nav_toolbar = NavigationToolbar(self.canvas, self)
        right_layout.addWidget(self.nav_toolbar)
        right_layout.addWidget(self.canvas)
        view_layout = QHBoxLayout()
        gcode_view = QPushButton("Режим G-code")
        gcode_view.setStyleSheet(button_style("#2196F3", "#0b7dda", "#0a6ebd"))
        gcode_view.clicked.connect(self.switch_to_gcode_view)
        model_view = QPushButton("Режим 3D-модели")
        model_view.setStyleSheet(button_style("#009688", "#008374", "#007062"))
        model_view.clicked.connect(self.switch_to_model_view)
        view_layout.addWidget(gcode_view)
        view_layout.addWidget(model_view)
        right_layout.addLayout(view_layout)

        splitter = QSplitter(Qt.Horizontal)
        splitter.addWidget(self._scrollable_panel(left))
        splitter.addWidget(self._scrollable_panel(middle))
        splitter.addWidget(self._scrollable_panel(right))
        splitter.setStretchFactor(0, 2)
        splitter.setStretchFactor(1, 3)
        splitter.setStretchFactor(2, 4)
        splitter.setSizes([260, 420, 520])
        splitter.setChildrenCollapsible(False)
        layout.addWidget(splitter)

        self.switch_mode("3d_printer")
        self.update_coordinates()
        self.output_text.append(f"{APP_TITLE} {APP_VERSION}")
        self.output_text.append("Режим симуляции включен.")

    def _scrollable_panel(self, widget: QWidget) -> QScrollArea:
        scroll = QScrollArea()
        scroll.setWidgetResizable(True)
        scroll.setFrameShape(QScrollArea.NoFrame)
        scroll.setHorizontalScrollBarPolicy(Qt.ScrollBarAsNeeded)
        scroll.setVerticalScrollBarPolicy(Qt.ScrollBarAsNeeded)
        scroll.setWidget(widget)
        return scroll

    def _append_log(self, text: str) -> None:
        self.output_text.append(text)

    def set_gcode_lines(self, lines: Sequence[str]) -> None:
        self.gcode_lines = list(lines)
        self.gcode_display.setPlainText("\n".join(self.gcode_lines))
        self.preview_gcode(self.gcode_lines)
        self.current_line_index = 0

    def switch_mode(self, mode: str) -> None:
        self.stop_continuous_move()
        self.current_mode = mode
        index = {"3d_printer": 0, "milling": 1, "laser": 2}[mode]
        self.mode_specific_container.setCurrentIndex(index)
        self.printer_mode_button.setStyleSheet(
            button_style("#007062", "#008374", "#009688") if mode == "3d_printer" else button_style("#009688", "#008374", "#007062")
        )
        self.milling_mode_button.setStyleSheet(
            button_style("#3e8e41", "#45a049", "#4CAF50") if mode == "milling" else button_style("#4CAF50", "#45a049", "#3e8e41")
        )
        self.laser_mode_button.setStyleSheet(
            button_style("#c2185b", "#d81b60", "#E91E63") if mode == "laser" else button_style("#E91E63", "#d81b60", "#c2185b")
        )
        self.e_coord_label.setVisible(mode == "3d_printer")
        for axis in ("A", "B", "C"):
            self.coord_labels[axis].setVisible(mode == "milling")
        self.clear_axis_controls()
        self.create_axis_controls()
        self.update_coordinates()

    def clear_axis_controls(self) -> None:
        while self.jog_layout.count():
            item = self.jog_layout.takeAt(0)
            widget = item.widget()
            if widget is not None:
                widget.hide()
                widget.setParent(None)
                widget.deleteLater()

    def create_axis_controls(self) -> None:
        axes = list(self.jog_steps.get(self.current_mode, {"X": 1.0, "Y": 1.0, "Z": 1.0}).keys())
        colors = {
            "X": "#FF9800",
            "Y": "#9C27B0",
            "Z": "#4CAF50",
            "E": "#FF5722",
            "A": "#E91E63",
            "B": "#00BCD4",
            "C": "#8BC34A",
        }
        for row, axis in enumerate(axes):
            label = QLabel(f"{axis}:")
            label.setMinimumWidth(28)
            label.setAlignment(Qt.AlignRight | Qt.AlignVCenter)
            spin = QDoubleSpinBox()
            spin.setRange(0.01, 100.0)
            spin.setSingleStep(0.1)
            spin.setValue(self.jog_steps[self.current_mode][axis])
            spin.setSuffix(" мм" if axis not in ("A", "B", "C") else " °")
            spin.setMinimumWidth(90)
            spin.valueChanged.connect(lambda value, a=axis: self.update_jog_step(a, value))
            minus = QPushButton("-")
            plus = QPushButton("+")
            color = colors.get(axis, "#607D8B")
            minus.setStyleSheet(button_style(color, color, color))
            plus.setStyleSheet(button_style(color, color, color))
            minus.setMinimumWidth(36)
            plus.setMinimumWidth(36)
            minus.pressed.connect(lambda a=axis: self.start_continuous_move(a, -1))
            plus.pressed.connect(lambda a=axis: self.start_continuous_move(a, 1))
            minus.released.connect(self.stop_continuous_move)
            plus.released.connect(self.stop_continuous_move)
            self.jog_layout.addWidget(label, row, 0)
            self.jog_layout.addWidget(spin, row, 1)
            self.jog_layout.addWidget(minus, row, 2)
            self.jog_layout.addWidget(plus, row, 3)
        self.jog_layout.setColumnStretch(1, 1)

    def update_jog_step(self, axis: str, value: float) -> None:
        if self.current_mode in self.jog_steps and axis in self.jog_steps[self.current_mode]:
            self.jog_steps[self.current_mode][axis] = float(value)

    def start_continuous_move(self, axis: str, direction: int) -> None:
        self.stop_continuous_move()
        timer = QTimer(self)
        timer.timeout.connect(lambda: self.safe_move(axis, direction * self.jog_steps[self.current_mode].get(axis, 1.0)))
        timer.start(150)
        self.jog_timers[axis] = timer
        self.safe_move(axis, direction * self.jog_steps[self.current_mode].get(axis, 1.0))

    def stop_continuous_move(self) -> None:
        for timer in list(self.jog_timers.values()):
            timer.stop()
        self.jog_timers.clear()

    def axis_value(self, axis: str) -> float:
        return float(getattr(self, f"{axis.lower()}_pos", 0.0))

    def set_axis_value(self, axis: str, value: float) -> None:
        setattr(self, f"{axis.lower()}_pos", float(value))

    def update_coordinates(self) -> None:
        units = {"A": "°", "B": "°", "C": "°"}
        for axis, label in self.coord_labels.items():
            unit = units.get(axis, "мм")
            label.setText(f"{axis}: {self.axis_value(axis):.2f} {unit}")

    def toggle_simulation_mode(self, state: int) -> None:
        self.simulation_mode = state == Qt.Checked
        if not hasattr(self, "connection_status_label"):
            return
        if self.simulation_mode:
            if hasattr(self, "output_text"):
                self.output_text.append("Режим симуляции включен.")
            self.connection_status_label.setText("Состояние: Симуляция")
            self.connection_status_label.setStyleSheet("color: orange; font-weight: bold; font-size: 14px;")
        else:
            if hasattr(self, "output_text"):
                self.output_text.append("Режим симуляции выключен.")
            self.connection_status_label.setText("Состояние: Отключено")
            self.connection_status_label.setStyleSheet("color: red; font-weight: bold; font-size: 14px;")

    def update_com_ports(self) -> None:
        current = self.port_combo.currentText() if hasattr(self, "port_combo") else ""
        self.port_combo.clear()
        ports = list_serial_ports()
        if not ports:
            ports = ["(порты не найдены)"]
        self.port_combo.addItems(ports)
        if current in ports:
            self.port_combo.setCurrentText(current)

    def connect(self) -> None:
        if self.simulation_mode:
            self.output_text.append("В режиме симуляции подключение не требуется.")
            return
        port = self.port_combo.currentText()
        if not port or port.startswith("("):
            self.output_text.append("Порт не выбран.")
            return
        self.port = port
        self.output_text.append(f"Подключение к {port}...")
        self.worker.request_connect(port, self.baudrate)

    def _on_worker_connected(self, ok: bool, message: str) -> None:
        if ok:
            self.serial_connection = self.grbl.serial
            self.output_text.append(message)
            self.connection_status_label.setText("Состояние: Подключено")
            self.connection_status_label.setStyleSheet("color: green; font-weight: bold; font-size: 14px;")
        else:
            self.output_text.append(f"Ошибка подключения: {message}")
            self.connection_status_label.setText("Состояние: Ошибка подключения")
            self.connection_status_label.setStyleSheet("color: red; font-weight: bold; font-size: 14px;")

    def disconnect(self) -> None:
        if self.simulation_mode:
            self.output_text.append("В режиме симуляции отключение не требуется.")
            return
        try:
            self.stop_continuous_move()
            self.grbl.close()
            self.serial_connection = None
            self.output_text.append("Соединение закрыто.")
            self.connection_status_label.setText("Состояние: Отключено")
            self.connection_status_label.setStyleSheet("color: red; font-weight: bold; font-size: 14px;")
        except Exception as exc:
            self.output_text.append(f"Ошибка при отключении: {exc}")

    def switch_to_gcode_view(self) -> None:
        self.current_view_mode = "gcode"
        self.preview_gcode(self.gcode_lines)

    def switch_to_model_view(self) -> None:
        self.current_view_mode = "model"
        if self.mesh is not None:
            self.canvas.plot_3d_model(self.mesh)
        else:
            self.output_text.append("Модель не загружена.")

    def execute_single_command(self) -> None:
        command = self.command_input.text().strip()
        if not command:
            return
        self.output_text.append(f"Выполнение команды: {command}")
        try:
            if self.simulation_mode:
                self.parse_gcode(command)
            else:
                self.safe_send_command(command)
        except Exception as exc:
            self.output_text.append(f"Ошибка при выполнении команды: {exc}")

    def safe_move(self, axis: str, distance: float) -> None:
        try:
            step = self.jog_steps.get(self.current_mode, {}).get(axis, abs(distance))
            signed = distance if distance != 0 else step
            if self.simulation_mode:
                self.set_axis_value(axis, self.axis_value(axis) + signed)
                if self.current_view_mode == "gcode":
                    self.canvas.update_path(self.x_pos, self.y_pos, self.z_pos)
                    self.canvas.draw_path()
                self.update_coordinates()
                return
            if not self.grbl.is_open:
                raise RuntimeError("Соединение не установлено.")
            feed = self.feed_rate
            if self.current_mode == "3d_printer":
                commands = [f"$J=G91 {axis}{signed:.3f} F{feed:.0f}", "G90"]
            else:
                commands = ["G91", f"G1 {axis}{signed:.3f} F{feed:.0f}", "G90"]
            self.command_worker.submit_jog(commands, axis, signed)
        except Exception as exc:
            self.output_text.append(f"Ошибка при перемещении оси {axis}: {exc}")
            traceback.print_exc()

    def safe_send_command(self, command: str) -> None:
        if self.simulation_mode:
            self.output_text.append(f"Симуляция команды: {command}")
            self.parse_gcode(command)
            return
        if not self.grbl.is_open:
            raise RuntimeError("Соединение не установлено.")
        self.command_worker.submit_commands([command])

    def _on_manual_command_applied(self, command: str) -> None:
        self.parse_gcode(command)

    def _on_jog_applied(self, axis: str, distance: float) -> None:
        if axis:
            self.set_axis_value(axis, self.axis_value(axis) + float(distance))
            self.update_coordinates()

    def _on_manual_command_error(self, message: str) -> None:
        self.output_text.append(f"Ошибка ручной команды: {message}")

    def parse_gcode(self, line: str) -> Dict[str, float]:
        state = {
            "X": self.x_pos,
            "Y": self.y_pos,
            "Z": self.z_pos,
            "E": self.e_pos,
            "A": self.a_pos,
            "B": self.b_pos,
            "C": self.c_pos,
            "F": float(self.feed_rate),
            "absolute": 1.0,
            "motion": 1.0,
        }
        parse_gcode_line(line, state)
        for axis in ("X", "Y", "Z", "E", "A", "B", "C"):
            self.set_axis_value(axis, state[axis])
        if self.current_view_mode == "gcode":
            self.canvas.update_path(self.x_pos, self.y_pos, self.z_pos)
            self.canvas.draw_path()
        self.update_coordinates()
        return state

    def preview_gcode(self, lines: Sequence[str]) -> None:
        state = {
            "X": 0.0,
            "Y": 0.0,
            "Z": 0.0,
            "E": 0.0,
            "A": 0.0,
            "B": 0.0,
            "C": 0.0,
            "F": 0.0,
            "absolute": 1.0,
            "motion": 0.0,
        }
        xs, ys, zs = [0.0], [0.0], [0.0]
        for line in lines:
            parse_gcode_line(line, state)
            arc_points = state.pop("_arc_points", None)
            if arc_points:
                for x, y in arc_points:
                    xs.append(x)
                    ys.append(y)
                    zs.append(state["Z"])
            else:
                xs.append(state["X"])
                ys.append(state["Y"])
                zs.append(state["Z"])
        self.canvas.set_preview_path(xs, ys, zs)

    def load_gcode_file(self) -> None:
        file_path, _ = QFileDialog.getOpenFileName(
            self, "Выберите файл с G-кодом", "", "G-code Files (*.nc *.gcode *.cnc *.txt);;All Files (*)"
        )
        if not file_path:
            return
        self.load_gcode_from_path(file_path)

    def load_gcode_from_path(self, file_path: str) -> None:
        try:
            self.output_text.append(f"Загружаю файл: {file_path}")
            with open(file_path, "r", encoding="utf-8", errors="replace") as handle:
                lines = [line.rstrip("\n") for line in handle.readlines()]
            self.gcode_file_path = file_path
            self.set_gcode_lines(lines)
            self.output_text.append("Файл загружен. Нажмите 'Старт' для начала выполнения.")
        except Exception as exc:
            self.output_text.append(f"Ошибка при чтении файла: {exc}")

    def save_gcode_changes(self) -> None:
        try:
            text = self.gcode_display.toPlainText()
            self.gcode_lines = text.split("\n")
            path = self.gcode_file_path
            if not path:
                path, _ = QFileDialog.getSaveFileName(
                    self, "Сохранить G-код", "program.gcode", "G-code Files (*.nc *.gcode *.cnc *.txt);;All Files (*)"
                )
            if not path:
                self.output_text.append("Сохранение отменено.")
                return
            with open(path, "w", encoding="utf-8") as handle:
                handle.write(text)
            self.gcode_file_path = path
            self.preview_gcode(self.gcode_lines)
            self.output_text.append("Изменения в G-коде сохранены.")
        except Exception as exc:
            self.output_text.append(f"Ошибка при сохранении изменений: {exc}")
            traceback.print_exc()

    def start_execution(self) -> None:
        text = self.gcode_display.toPlainText().strip()
        if text:
            self.gcode_lines = text.split("\n")
        if not self.gcode_lines:
            self.output_text.append("Нет загруженного G-кода для выполнения.")
            return
        if self.execution_paused:
            self.execution_paused = False
            self.execution_running = True
            self.output_text.append("Продолжение выполнения.")
            if self.simulation_mode:
                self.execution_timer.start(50)
            else:
                self.worker.resume_stream()
            return
        self.execution_paused = False
        self.execution_running = True
        self.current_line_index = 0
        self.output_text.append("Начало выполнения.")
        if self.simulation_mode:
            self.execution_timer.start(50)
        else:
            self.worker.start_stream(self.gcode_lines, 0)

    def pause_execution(self) -> None:
        self.execution_paused = True
        self.execution_running = False
        self.execution_timer.stop()
        if not self.simulation_mode and self.grbl.is_open:
            self.worker.pause_stream()
        self.output_text.append("Выполнение приостановлено.")

    def stop_execution(self) -> None:
        self.execution_timer.stop()
        self.execution_paused = False
        self.execution_running = False
        self.stop_continuous_move()
        if not self.simulation_mode and self.grbl.is_open:
            self.worker.stop_stream()
        self.current_line_index = 0
        self.output_text.append("Выполнение остановлено.")

    def execute_next_command(self) -> None:
        if self.execution_paused or not self.execution_running:
            return
        if self.current_line_index >= len(self.gcode_lines):
            self.execution_timer.stop()
            self.execution_running = False
            self.output_text.append("Выполнение завершено.")
            return
        line = self.gcode_lines[self.current_line_index].strip()
        self.current_line_index += 1
        if not line or line.startswith(";"):
            return
        try:
            self.output_text.append(f"Выполнение команды: {line}")
            if self.simulation_mode:
                self.parse_gcode(line)
            else:
                self.safe_send_command(line)
        except Exception as exc:
            self.execution_timer.stop()
            self.execution_running = False
            self.output_text.append(f"Ошибка при выполнении команды: {exc}")

    def _on_line_done(self, index: int) -> None:
        self.current_line_index = index + 1
        if 0 <= index < len(self.gcode_lines):
            self.parse_gcode(self.gcode_lines[index])

    def _on_stream_finished(self) -> None:
        self.execution_running = False
        self.output_text.append("Выполнение завершено.")

    def _on_worker_error(self, message: str) -> None:
        self.execution_running = False
        self.output_text.append(f"Ошибка: {message}")

    def _on_status(self, status: dict) -> None:
        position = status.get("position") or {}
        for axis, value in position.items():
            if axis in self.coord_labels:
                self.set_axis_value(axis, float(value))
        self.update_coordinates()

    def homing(self) -> None:
        try:
            if self.simulation_mode:
                self.reset_coordinates()
                self.output_text.append("Возврат в ноль (Homing) выполнен в режиме симуляции.")
            else:
                self.safe_send_command("$H")
                self.reset_coordinates()
        except Exception as exc:
            self.output_text.append(f"Ошибка при выполнении Homing: {exc}")

    def unlock(self) -> None:
        try:
            if self.simulation_mode:
                self.output_text.append("Разблокировка в режиме симуляции.")
            else:
                self.safe_send_command("$X")
        except Exception as exc:
            self.output_text.append(f"Ошибка разблокировки: {exc}")

    def reset_coordinates(self) -> None:
        for axis in ("X", "Y", "Z", "E", "A", "B", "C"):
            self.set_axis_value(axis, 0.0)
        self.update_coordinates()
        if self.current_view_mode == "gcode":
            self.canvas.reset_path()
        self.output_text.append("Координаты сброшены в ноль.")

    def emergency_stop(self) -> None:
        self.execution_timer.stop()
        self.execution_paused = False
        self.execution_running = False
        self.stop_continuous_move()
        self.worker.emergency()
        self.output_text.append("Аварийный стоп! Выполнение остановлено.")

    def closeEvent(self, event) -> None:  # noqa: N802
        self.stop_continuous_move()
        self.execution_timer.stop()
        self.worker.shutdown()
        self.worker.wait(1000)
        self.command_worker.shutdown()
        self.command_worker.wait(1000)
        self.grbl.close()
        super().closeEvent(event)


def main() -> int:
    app = QApplication(sys.argv)
    window = RoboSkladUniversalCNC()
    window.show()
    return app.exec_()


if __name__ == "__main__":
    sys.exit(main())
