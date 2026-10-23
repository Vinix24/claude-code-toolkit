#!/usr/bin/env python3
"""Cursor logger for desktop screen recordings.

Polls the mouse position and the left button about 30 times per second, with the standard
library only (ctypes), and without asking for any permission:

- macOS: CoreGraphics. CGEventCreate + CGEventGetLocation for the position and
  CGEventSourceButtonState for the button. These read the current state; they are not an
  event tap, so they need no Accessibility permission.
- Windows: user32 GetCursorPos and GetAsyncKeyState, with the process marked DPI aware so
  positions are physical pixels, like the screen capture.
- Linux (X11): python-xlib when installed (position and button), else xdotool (position
  only). Wayland sessions are not supported.

    python3 cursor_logger.py probe
    python3 cursor_logger.py log --out cursor.ndjson [--hz 30] [--seconds 600]

`probe` prints one JSON object: the backend, whether position and button can be read, the
displays, and on macOS whether this terminal may record the screen and whether the screen
is locked. `log` writes one JSON
line of information, then one line per sample: [wall-clock seconds, x, y, button down 0/1].
It stops when its standard input closes or after --seconds. Exit code 3: no backend.
"""

import argparse
import json
import os
import platform
import shutil
import subprocess
import sys
import threading
import time


class MacBackend:
    name = "macos-coregraphics"

    def __init__(self):
        import ctypes

        self.ctypes = ctypes
        cg = ctypes.cdll.LoadLibrary("/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics")
        cf = ctypes.cdll.LoadLibrary("/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation")

        class CGPoint(ctypes.Structure):
            _fields_ = [("x", ctypes.c_double), ("y", ctypes.c_double)]

        class CGSize(ctypes.Structure):
            _fields_ = [("width", ctypes.c_double), ("height", ctypes.c_double)]

        class CGRect(ctypes.Structure):
            _fields_ = [("origin", CGPoint), ("size", CGSize)]

        cg.CGEventCreate.restype = ctypes.c_void_p
        cg.CGEventCreate.argtypes = [ctypes.c_void_p]
        cg.CGEventGetLocation.restype = CGPoint
        cg.CGEventGetLocation.argtypes = [ctypes.c_void_p]
        cg.CGEventSourceButtonState.restype = ctypes.c_bool
        cg.CGEventSourceButtonState.argtypes = [ctypes.c_int32, ctypes.c_uint32]
        cg.CGGetActiveDisplayList.argtypes = [ctypes.c_uint32, ctypes.POINTER(ctypes.c_uint32), ctypes.POINTER(ctypes.c_uint32)]
        cg.CGDisplayBounds.restype = CGRect
        cg.CGDisplayBounds.argtypes = [ctypes.c_uint32]
        cg.CGMainDisplayID.restype = ctypes.c_uint32
        cg.CGDisplayCopyDisplayMode.restype = ctypes.c_void_p
        cg.CGDisplayCopyDisplayMode.argtypes = [ctypes.c_uint32]
        cg.CGDisplayModeGetPixelWidth.restype = ctypes.c_size_t
        cg.CGDisplayModeGetPixelWidth.argtypes = [ctypes.c_void_p]
        cg.CGDisplayModeGetPixelHeight.restype = ctypes.c_size_t
        cg.CGDisplayModeGetPixelHeight.argtypes = [ctypes.c_void_p]
        cg.CGDisplayModeRelease.argtypes = [ctypes.c_void_p]
        cf.CFRelease.argtypes = [ctypes.c_void_p]
        self.cg = cg
        self.cf = cf

    def position(self):
        event = self.cg.CGEventCreate(None)
        point = self.cg.CGEventGetLocation(event)
        self.cf.CFRelease(event)
        return point.x, point.y

    def button(self):
        # kCGEventSourceStateCombinedSessionState = 0, kCGMouseButtonLeft = 0
        return bool(self.cg.CGEventSourceButtonState(0, 0))

    def displays(self):
        ctypes = self.ctypes
        ids = (ctypes.c_uint32 * 16)()
        count = ctypes.c_uint32(0)
        self.cg.CGGetActiveDisplayList(16, ids, ctypes.byref(count))
        main = self.cg.CGMainDisplayID()
        result = []
        for i in range(count.value):
            bounds = self.cg.CGDisplayBounds(ids[i])
            mode = self.cg.CGDisplayCopyDisplayMode(ids[i])
            pixel_width = self.cg.CGDisplayModeGetPixelWidth(mode) if mode else 0
            pixel_height = self.cg.CGDisplayModeGetPixelHeight(mode) if mode else 0
            if mode:
                self.cg.CGDisplayModeRelease(mode)
            result.append(
                {
                    "index": i,
                    "main": ids[i] == main,
                    "x": bounds.origin.x,
                    "y": bounds.origin.y,
                    "width": bounds.size.width,
                    "height": bounds.size.height,
                    "pixelWidth": pixel_width,
                    "pixelHeight": pixel_height,
                }
            )
        return result

    def screen_locked(self):
        """Whether the login session shows the lock screen; then a recording shows only that."""
        ctypes = self.ctypes
        self.cg.CGSessionCopyCurrentDictionary.restype = ctypes.c_void_p
        self.cf.CFStringCreateWithCString.restype = ctypes.c_void_p
        self.cf.CFStringCreateWithCString.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_uint32]
        self.cf.CFDictionaryGetValue.restype = ctypes.c_void_p
        self.cf.CFDictionaryGetValue.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
        self.cf.CFBooleanGetValue.restype = ctypes.c_bool
        self.cf.CFBooleanGetValue.argtypes = [ctypes.c_void_p]
        session = self.cg.CGSessionCopyCurrentDictionary()
        if not session:
            return None
        key = self.cf.CFStringCreateWithCString(None, b"CGSSessionScreenIsLocked", 0x08000100)
        value = self.cf.CFDictionaryGetValue(session, key)
        locked = bool(value) and bool(self.cf.CFBooleanGetValue(value))
        self.cf.CFRelease(key)
        self.cf.CFRelease(session)
        return locked

    def extra(self):
        info = {}
        try:
            info["screenLocked"] = self.screen_locked()
        except (AttributeError, OSError):
            info["screenLocked"] = None
        try:
            self.cg.CGPreflightScreenCaptureAccess.restype = self.ctypes.c_bool
            info["screenCapture"] = bool(self.cg.CGPreflightScreenCaptureAccess())
        except AttributeError:
            info["screenCapture"] = None
        try:
            services = self.ctypes.cdll.LoadLibrary("/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices")
            services.AXIsProcessTrusted.restype = self.ctypes.c_bool
            info["accessibility"] = bool(services.AXIsProcessTrusted())
        except (OSError, AttributeError):
            info["accessibility"] = None
        return info


class WindowsBackend:
    name = "windows-user32"

    def __init__(self):
        import ctypes
        from ctypes import wintypes

        self.ctypes = ctypes
        self.wintypes = wintypes
        try:
            ctypes.windll.shcore.SetProcessDpiAwareness(2)
        except (AttributeError, OSError):
            try:
                ctypes.windll.user32.SetProcessDPIAware()
            except (AttributeError, OSError):
                pass
        self.user32 = ctypes.windll.user32

    def position(self):
        point = self.wintypes.POINT()
        self.user32.GetCursorPos(self.ctypes.byref(point))
        return float(point.x), float(point.y)

    def button(self):
        return bool(self.user32.GetAsyncKeyState(0x01) & 0x8000)

    def displays(self):
        metric = self.user32.GetSystemMetrics
        primary = {"index": 0, "main": True, "x": 0, "y": 0, "width": metric(0), "height": metric(1), "pixelWidth": metric(0), "pixelHeight": metric(1)}
        virtual = {"x": metric(76), "y": metric(77), "width": metric(78), "height": metric(79)}
        primary["virtual"] = virtual
        return [primary]

    def extra(self):
        return {}


class XlibBackend:
    name = "linux-xlib"

    def __init__(self):
        from Xlib import X, display

        self.X = X
        self.display = display.Display()
        self.root = self.display.screen().root

    def position(self):
        pointer = self.root.query_pointer()
        return float(pointer.root_x), float(pointer.root_y)

    def button(self):
        return bool(self.root.query_pointer().mask & self.X.Button1Mask)

    def displays(self):
        screen = self.display.screen()
        width, height = screen.width_in_pixels, screen.height_in_pixels
        return [{"index": 0, "main": True, "x": 0, "y": 0, "width": width, "height": height, "pixelWidth": width, "pixelHeight": height}]

    def extra(self):
        return {}


class XdotoolBackend:
    name = "linux-xdotool"
    has_button = False

    def __init__(self):
        self.program = shutil.which("xdotool")
        if not self.program:
            raise RuntimeError("xdotool not found")
        self.position()

    def position(self):
        out = subprocess.run([self.program, "getmouselocation", "--shell"], capture_output=True, text=True, check=True).stdout
        values = dict(line.split("=", 1) for line in out.split() if "=" in line)
        return float(values["X"]), float(values["Y"])

    def button(self):
        return False

    def displays(self):
        out = subprocess.run([self.program, "getdisplaygeometry"], capture_output=True, text=True, check=True).stdout.split()
        width, height = int(out[0]), int(out[1])
        return [{"index": 0, "main": True, "x": 0, "y": 0, "width": width, "height": height, "pixelWidth": width, "pixelHeight": height}]

    def extra(self):
        return {}


def backend():
    """The first backend that works here, or (None, reason)."""
    system = platform.system()
    if system == "Darwin":
        try:
            return MacBackend(), None
        except OSError as err:
            return None, f"CoreGraphics could not be loaded: {err}"
    if system == "Windows":
        try:
            return WindowsBackend(), None
        except (AttributeError, OSError) as err:
            return None, f"user32 could not be loaded: {err}"
    if os.environ.get("XDG_SESSION_TYPE", "").lower() == "wayland" and not os.environ.get("DISPLAY"):
        return None, "this is a Wayland session; the cursor can only be read in an X11 session"
    try:
        return XlibBackend(), None
    except Exception as err:  # python-xlib missing or no X display
        first = str(err)
    try:
        return XdotoolBackend(), None
    except Exception as err:
        return None, f"no X11 cursor access (python-xlib: {first}; xdotool: {err}). Install python-xlib (pip install python-xlib) or xdotool"


def probe():
    found, reason = backend()
    if not found:
        print(json.dumps({"backend": None, "reason": reason, "position": False, "buttons": False, "displays": []}))
        return 3
    report = {"backend": found.name, "position": False, "buttons": getattr(found, "has_button", True), "displays": []}
    try:
        x, y = found.position()
        report["position"] = True
        report["sample"] = [x, y]
        found.button()
    except Exception as err:
        report["reason"] = f"reading the cursor failed: {err}"
        report["position"] = False
        report["buttons"] = False
    try:
        report["displays"] = found.displays()
    except Exception as err:
        report["displayError"] = str(err)
    report.update(found.extra())
    print(json.dumps(report))
    return 0 if report["position"] else 3


def log(out_path, hz, seconds):
    found, reason = backend()
    if not found:
        print(json.dumps({"backend": None, "reason": reason}), file=sys.stderr)
        return 3
    stop = threading.Event()

    def watch_stdin():
        try:
            while sys.stdin.read(1):
                pass
        except (OSError, ValueError):
            pass
        stop.set()

    threading.Thread(target=watch_stdin, daemon=True).start()
    interval = 1.0 / hz
    began = time.time()
    with open(out_path, "w", encoding="utf-8") as out:
        info = {"kind": "info", "backend": found.name, "buttons": getattr(found, "has_button", True), "hz": hz, "displays": found.displays(), "started": began}
        out.write(json.dumps(info) + "\n")
        out.flush()
        tick = began
        while not stop.is_set() and time.time() - began < seconds:
            now = time.time()
            try:
                x, y = found.position()
                down = 1 if found.button() else 0
            except Exception:
                x = y = None
                down = 0
            if x is not None:
                out.write(json.dumps([round(now, 4), round(x, 2), round(y, 2), down]) + "\n")
                out.flush()
            tick += interval
            delay = tick - time.time()
            if delay > 0:
                stop.wait(delay)
            else:
                tick = time.time()
    return 0


def main():
    parser = argparse.ArgumentParser(description="Cursor logger for desktop screen recordings.")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("probe")
    log_parser = sub.add_parser("log")
    log_parser.add_argument("--out", required=True)
    log_parser.add_argument("--hz", type=float, default=30.0)
    log_parser.add_argument("--seconds", type=float, default=600.0)
    args = parser.parse_args()
    if args.command == "probe":
        return probe()
    return log(args.out, max(5.0, min(60.0, args.hz)), max(1.0, args.seconds))


if __name__ == "__main__":
    sys.exit(main())
