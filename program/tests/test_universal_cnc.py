# -*- coding: utf-8 -*-
"""Headless tests for Универсал — система ЧПУ v2.0."""

from __future__ import annotations

import os
import sys
import tempfile
import threading
import time
from pathlib import Path

import numpy as np
import pytest

os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")

ROOT = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(ROOT))

from PyQt5.QtWidgets import QApplication  # noqa: E402

import universal_cnc as cnc  # noqa: E402


@pytest.fixture(scope="module")
def qapp():
    app = QApplication.instance() or QApplication([])
    yield app


class FakeSerial:
    def __init__(self, responses=None):
        self.is_open = True
        self.written = []
        self._inbox = list(responses or [b"Grbl 1.1 ['$' for help]\r\n"])
        self.timeout = 0.1

    def write(self, data):
        if isinstance(data, str):
            data = data.encode("utf-8")
        self.written.append(data)
        if data == b"?":
            self._inbox.append(b"<Idle|MPos:1.250,2.500,3.750|FS:0,0>\r\n")
        elif data in (b"!", b"~", b"\x18"):
            return
        elif data.endswith(b"\n") or data.endswith(b"\r\n"):
            self._inbox.append(b"ok\r\n")

    def readline(self):
        if self._inbox:
            return self._inbox.pop(0)
        return b""

    def flush(self):
        pass

    def close(self):
        self.is_open = False


def make_cube_stl(path: Path, size: float = 10.0) -> None:
    """Write a minimal ASCII STL cube."""
    s = size
    faces = [
        ((0, 0, 0), (s, 0, 0), (s, s, 0)),
        ((0, 0, 0), (s, s, 0), (0, s, 0)),
        ((0, 0, s), (s, s, s), (s, 0, s)),
        ((0, 0, s), (0, s, s), (s, s, s)),
        ((0, 0, 0), (0, 0, s), (s, 0, s)),
        ((0, 0, 0), (s, 0, s), (s, 0, 0)),
        ((0, s, 0), (s, s, 0), (s, s, s)),
        ((0, s, 0), (s, s, s), (0, s, s)),
        ((0, 0, 0), (0, s, 0), (0, s, s)),
        ((0, 0, 0), (0, s, s), (0, 0, s)),
        ((s, 0, 0), (s, 0, s), (s, s, s)),
        ((s, 0, 0), (s, s, s), (s, s, 0)),
    ]
    lines = ["solid cube"]
    for a, b, c in faces:
        lines.append("  facet normal 0 0 0")
        lines.append("    outer loop")
        for v in (a, b, c):
            lines.append(f"      vertex {v[0]} {v[1]} {v[2]}")
        lines.append("    endloop")
        lines.append("  endfacet")
    lines.append("endsolid cube")
    path.write_text("\n".join(lines), encoding="utf-8")


def cube_vectors(size: float = 10.0) -> np.ndarray:
    with tempfile.TemporaryDirectory() as tmp:
        stl_path = Path(tmp) / "cube.stl"
        make_cube_stl(stl_path, size)
        from stl import mesh as stl_mesh

        loaded = stl_mesh.Mesh.from_file(str(stl_path))
        return np.array(loaded.vectors)


def test_parse_gcode_spaces_comments_and_arcs():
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
    cnc.parse_gcode_line("G1 X 30 Y 30 ; move", state)
    assert state["X"] == 30
    assert state["Y"] == 30

    cnc.parse_gcode_line("G1 X10 (inline) Y15", state)
    assert state["X"] == 10
    assert state["Y"] == 15

    cnc.parse_gcode_line("G2 X20 Y15 I5 J0", state)
    assert abs(state["X"] - 20) < 1e-6
    assert abs(state["Y"] - 15) < 1e-6
    assert "_arc_points" in state

    cnc.parse_gcode_line("G01 X12Y18", state)
    assert state["X"] == 12
    assert state["Y"] == 18


def test_print_gcode_has_real_e_and_interpolated_temps():
    vectors = cube_vectors(10)
    lines = cnc.generate_print_gcode(
        vectors,
        layer_height=0.2,
        feed_rate=1000,
        print_speed=50,
        infill_density=20,
        extruder_temp=215,
        bed_temp=65,
    )
    text = "\n".join(lines)
    assert "M109 S{self.parent.extruder_temp}" not in text
    assert "M190 S{self.parent.bed_temp}" not in text
    assert "M109 S215" in text
    assert "M190 S65" in text
    e_moves = [ln for ln in lines if " E" in ln and ln.startswith("G1 X")]
    assert e_moves, "ожидались перемещения с экструзией E"
    assert any(float(ln.split("E")[1].split()[0]) > 0 for ln in e_moves)
    assert any("Retract" in ln for ln in lines)


def test_milling_gcode_multipass_from_stl():
    vectors = cube_vectors(8)
    lines = cnc.generate_milling_gcode(
        vectors,
        spindle_speed=12000,
        feed_rate=800,
        cut_depth=0.5,
        step_over=1.0,
    )
    text = "\n".join(lines)
    assert "Milling operations would be generated here" not in text
    assert "M3 S12000" in text
    assert "M5" in text
    assert any(ln.startswith("; PASS ") for ln in lines)
    z_cuts = [ln for ln in lines if ln.startswith("G1 Z") and "F200" in ln]
    assert len(z_cuts) >= 2
    assert any("G0 Z" in ln for ln in lines)


def test_laser_gcode_from_image(tmp_path):
    from PIL import Image

    image_path = tmp_path / "mark.png"
    img = Image.new("L", (8, 4), color=255)
    for x in range(8):
        img.putpixel((x, 1), 0)
    img.save(image_path)
    loaded = Image.open(image_path)
    lines = cnc.generate_laser_gcode(
        loaded,
        laser_power=80,
        engraving_speed=300,
        resolution=0.2,
    )
    text = "\n".join(lines)
    assert "Laser engraving operations would be generated here" not in text
    assert "M4" in text
    assert "M5" in text
    assert any(ln.startswith("G1 X") and "S" in ln for ln in lines)
    # bidirectional: second row starts from the right
    g0_rows = [ln for ln in lines if ln.startswith("G0 X")]
    assert len(g0_rows) >= 2


def test_grbl_ok_handshake_pause_resume_estop():
    fake = FakeSerial()
    client = cnc.GrblSerialClient(fake, timeout=1.0)
    client.drain_startup(wait_s=0.2)
    assert client.send_line("G21") == "ok"
    assert any(item.startswith(b"G21") for item in fake.written)

    client.feed_hold()
    client.resume()
    assert b"!" in fake.written
    assert b"~" in fake.written

    status = client.query_status()
    assert status is not None
    assert status["position"]["X"] == 1.25
    assert status["position"]["Y"] == 2.5

    client.emergency_stop()
    assert b"\x18" in fake.written


def test_grbl_error_and_alarm():
    fake = FakeSerial()

    def write_error(data):
        if isinstance(data, str):
            data = data.encode("utf-8")
        fake.written.append(data)
        if data.startswith(b"G999"):
            fake._inbox = [b"error: Unsupported command\r\n"]
        elif data.endswith(b"\n"):
            fake._inbox.append(b"ok\r\n")

    fake.write = write_error  # type: ignore[method-assign]
    client = cnc.GrblSerialClient(fake, timeout=1.0)
    with pytest.raises(RuntimeError):
        client.send_line("G999")


def test_list_serial_ports_uses_enumeration(monkeypatch):
    class Port:
        def __init__(self, device):
            self.device = device

    monkeypatch.setattr(
        cnc.list_ports,
        "comports",
        lambda: [Port("COM12"), Port("/dev/ttyUSB0"), Port("/dev/ttyACM0")],
    )
    ports = cnc.list_serial_ports()
    assert "COM12" in ports
    assert "/dev/ttyUSB0" in ports
    assert "/dev/ttyACM0" in ports
    assert ports != [f"COM{i}" for i in range(1, 10)]


def test_simulation_checkbox_synced_at_startup(qapp):
    window = cnc.RoboSkladUniversalCNC()
    try:
        assert window.simulation_checkbox.isChecked() is True
        assert window.simulation_mode is True
        assert "Симуляция" in window.connection_status_label.text()
        assert window.estop_button.text() == "Аварийный стоп (E-STOP)"
    finally:
        window.close()


def test_coordinate_update_across_modes_no_keyerror(qapp):
    window = cnc.RoboSkladUniversalCNC()
    try:
        window.switch_mode("milling")
        window.update_coordinates()
        window.switch_mode("laser")
        window.update_coordinates()
        window.switch_mode("3d_printer")
        window.parse_gcode("G1 X1 Y2 Z3 E4")
        assert window.e_pos == 4
        window.update_coordinates()
    finally:
        window.close()


def test_jog_restores_g90(qapp):
    window = cnc.RoboSkladUniversalCNC()
    sent = []
    try:
        window.simulation_mode = False
        window.simulation_checkbox.setChecked(False)
        window.grbl.serial = FakeSerial()
        window.grbl.serial.is_open = True

        def fake_send(command):
            sent.append(command)
            return "ok"

        window.grbl.send_line = fake_send  # type: ignore[method-assign]
        window.switch_mode("milling")
        window.safe_move("X", 1.0)
        _wait_until(qapp, lambda: window.command_worker.is_idle() and sent)
        assert "G91" in sent
        assert sent[-1] == "G90"
        window.switch_mode("laser")
        sent.clear()
        window.safe_move("Y", -1.0)
        _wait_until(qapp, lambda: window.command_worker.is_idle() and sent)
        assert "G91" in sent
        assert sent[-1] == "G90"
    finally:
        window.simulation_mode = True
        window.close()


def test_pause_resume_keeps_line_index(qapp):
    window = cnc.RoboSkladUniversalCNC()
    try:
        window.set_gcode_lines(["G21", "G90", "G1 X10 Y10", "G1 X20 Y20"])
        window.start_execution()
        window.execute_next_command()
        window.execute_next_command()
        index_before_pause = window.current_line_index
        assert index_before_pause >= 2
        window.pause_execution()
        window.start_execution()
        assert window.current_line_index == index_before_pause
        assert window.execution_paused is False
    finally:
        window.execution_timer.stop()
        window.close()


def test_stop_and_estop_reset_queue(qapp):
    window = cnc.RoboSkladUniversalCNC()
    try:
        window.set_gcode_lines(["G1 X1", "G1 X2"])
        window.start_execution()
        window.execute_next_command()
        window.stop_execution()
        assert window.current_line_index == 0
        assert window.execution_running is False
        window.emergency_stop()
        assert "Аварийный стоп" in window.output_text.toPlainText()
    finally:
        window.close()


def test_save_gcode_changes_writes_utf8(qapp, tmp_path):
    window = cnc.RoboSkladUniversalCNC()
    try:
        path = tmp_path / "saved.gcode"
        window.gcode_file_path = str(path)
        window.gcode_display.setPlainText("G21\nG1 X10 Y10\n; комментарий")
        window.save_gcode_changes()
        saved = path.read_text(encoding="utf-8")
        assert "G1 X10 Y10" in saved
        assert "комментарий" in saved
    finally:
        window.close()


def test_preview_autoscale_not_hardcoded_200(qapp):
    window = cnc.RoboSkladUniversalCNC()
    try:
        window.preview_gcode(["G0 X0 Y0 Z0", "G1 X12 Y8 Z3"])
        xlim = window.canvas.axes.get_xlim()
        ylim = window.canvas.axes.get_ylim()
        assert xlim[1] < 50
        assert ylim[1] < 50
        assert not (xlim == (0, 200) or xlim == (0.0, 200.0))
    finally:
        window.close()


def test_switch_mode_stops_continuous_jog(qapp):
    window = cnc.RoboSkladUniversalCNC()
    try:
        window.start_continuous_move("X", 1)
        assert window.jog_timers
        window.switch_mode("laser")
        assert window.jog_timers == {}
    finally:
        window.close()


def _wait_until(qapp, predicate, timeout=2.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        qapp.processEvents()
        if predicate():
            return
        time.sleep(0.01)
    raise AssertionError("условие не выполнилось за отведённое время")


class ThreadSafeSerial(FakeSerial):
    def __init__(self, responses=None, ok_delay=0.0):
        super().__init__(responses=responses)
        self._io_lock = threading.Lock()
        self.ok_delay = ok_delay

    def write(self, data):
        if isinstance(data, str):
            data = data.encode("utf-8")
        with self._io_lock:
            self.written.append(data)
            if data == b"?":
                self._inbox.append(b"<Idle|MPos:1.250,2.500,3.750|FS:0,0>\r\n")
            elif data in (b"!", b"~", b"\x18"):
                return
            elif data.endswith(b"\n") or data.endswith(b"\r\n"):
                if self.ok_delay:
                    timer = threading.Timer(self.ok_delay, self._enqueue_ok)
                    timer.daemon = True
                    timer.start()
                else:
                    self._inbox.append(b"ok\r\n")

    def _enqueue_ok(self):
        with self._io_lock:
            self._inbox.append(b"ok\r\n")

    def readline(self):
        with self._io_lock:
            if self._inbox:
                return self._inbox.pop(0)
            return b""


def test_query_status_does_not_swallow_ok_during_send_line():
    fake = ThreadSafeSerial(ok_delay=0.25)
    client = cnc.GrblSerialClient(fake, timeout=2.0)
    client.drain_startup(wait_s=0.2)
    result = {}
    errors = []

    def sender():
        try:
            result["response"] = client.send_line("G1 X1")
        except Exception as exc:  # pragma: no cover
            errors.append(exc)

    thread = threading.Thread(target=sender)
    thread.start()
    time.sleep(0.05)
    status = client.query_status()
    thread.join(timeout=2.0)
    assert not thread.is_alive()
    assert not errors
    assert result.get("response", "").lower().startswith("ok")
    assert status is None or "position" in status or status == client.last_status


def test_pause_resume_estop_send_realtime_once(qapp):
    window = cnc.RoboSkladUniversalCNC()
    fake = ThreadSafeSerial()
    try:
        window.simulation_mode = False
        window.simulation_checkbox.setChecked(False)
        window.grbl.serial = fake
        window.set_gcode_lines(["G21", "G90", "G1 X1"])
        window.execution_running = True
        window.pause_execution()
        assert fake.written.count(b"!") == 1
        window.start_execution()
        assert fake.written.count(b"~") == 1
        window.emergency_stop()
        assert fake.written.count(b"\x18") == 1
        assert sum(1 for item in fake.written if item.startswith(b"M5")) == 1
    finally:
        window.simulation_mode = True
        window.close()


def test_jog_runs_off_ui_thread_and_keeps_g91_g90_order(qapp):
    window = cnc.RoboSkladUniversalCNC()
    sent = []
    send_threads = []
    ui_thread = threading.get_ident()
    try:
        window.simulation_mode = False
        window.simulation_checkbox.setChecked(False)
        window.grbl.serial = ThreadSafeSerial()
        window.grbl.serial.is_open = True

        def fake_send(command, timeout=None):
            send_threads.append(threading.get_ident())
            time.sleep(0.12)
            sent.append(command)
            return "ok"

        window.grbl.send_line = fake_send  # type: ignore[method-assign]
        window.switch_mode("milling")
        started = time.time()
        window.safe_move("X", 1.0)
        elapsed = time.time() - started
        assert elapsed < 0.1
        window.safe_move("Y", 1.0)
        _wait_until(qapp, lambda: window.command_worker.is_idle() and len(sent) >= 3, timeout=3.0)
        assert send_threads
        assert all(thread_id != ui_thread for thread_id in send_threads)
        assert sent[:3] == ["G91", "G1 X1.000 F1000", "G90"]
        assert sent.count("G91") == 1
        assert sent[-1] == "G90"
    finally:
        window.simulation_mode = True
        window.close()


def test_linux_serial_fallback_lists_usb_and_acm(monkeypatch):
    monkeypatch.setattr(cnc.list_ports, "comports", lambda: [])
    monkeypatch.setattr(cnc.os, "name", "posix")
    monkeypatch.setattr(
        "glob.glob",
        lambda pattern: {
            "/dev/ttyUSB*": ["/dev/ttyUSB0"],
            "/dev/ttyACM*": ["/dev/ttyACM1"],
            "/dev/ttyAMA*": [],
        }.get(pattern, []),
    )
    ports = cnc.list_serial_ports()
    assert "/dev/ttyUSB0" in ports
    assert "/dev/ttyACM1" in ports
    assert not any(port.startswith("COM") for port in ports)
