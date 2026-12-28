#!/usr/bin/env python3
"""Linux player. Uses GTK 3, which most desktops already have. Without it, only the sound plays."""
import json
import os
import shutil
import subprocess
import sys
import time


def play(sound):
    if not sound:
        return None
    for player in (["pw-play"], ["paplay"], ["aplay", "-q"], ["ffplay", "-nodisp", "-autoexit", "-loglevel", "quiet"]):
        if shutil.which(player[0]):
            return subprocess.Popen(player + [sound], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return None


def only_sound(spec, why=None):
    child = play(spec["sound"])
    if child:
        child.wait(timeout=5)
    if why:
        sys.exit(why)


def main():
    with open(sys.argv[1], encoding="utf-8") as f:
        spec = json.load(f)
    if not spec["show"]:
        return only_sound(spec)

    # Wayland doesn't let an app put a window on top of everything, but XWayland does.
    if os.environ.get("DISPLAY"):
        os.environ["GDK_BACKEND"] = "x11"
    try:
        import cairo
        import gi
        gi.require_version("Gtk", "3.0")
        gi.require_version("Gdk", "3.0")
        from gi.repository import Gdk, GLib, Gtk
    except (ImportError, ValueError):
        return only_sound(spec, "GTK 3 for Python is missing. On Ubuntu or Debian: sudo apt install python3-gi gir1.2-gtk-3.0 python3-gi-cairo")
    if not Gtk.init_check([])[0]:
        return only_sound(spec, "there is no screen to draw on")

    screen = Gdk.Screen.get_default()
    visual = screen.get_rgba_visual()
    if not visual or not screen.is_composited():
        # A see-through window would come out black and hide the user's work.
        return only_sound(spec, "this desktop can't draw see-through windows")

    display = Gdk.Display.get_default()
    pointer = display.get_default_seat().get_pointer().get_position()
    area = display.get_monitor_at_point(pointer.x, pointer.y).get_geometry()

    window = Gtk.Window(type=Gtk.WindowType.POPUP)
    window.set_visual(visual)
    window.set_app_paintable(True)
    window.set_accept_focus(False)
    window.set_keep_above(True)
    window.move(area.x, area.y)
    window.set_default_size(area.width, area.height)
    window.resize(area.width, area.height)

    sprites = [(cairo.ImageSurface.create_from_png(spec[k]["png"]), spec[k]["size"], spec[k]["frames"]) for k in ("burst", "object")]
    last = len(sprites[0][2]) - 1
    clock = {"start": None}

    def draw(_, ctx):
        if clock["start"] is None:
            clock["start"] = time.monotonic()
            play(spec["sound"])
        ctx.set_operator(cairo.OPERATOR_SOURCE)
        ctx.set_source_rgba(0, 0, 0, 0)
        ctx.paint()
        ctx.set_operator(cairo.OPERATOR_OVER)
        n = min(last, int((time.monotonic() - clock["start"]) * spec["fps"]))
        for image, size, frames in sprites:
            x, y, angle, scale, alpha = frames[n]
            if alpha <= 0:
                continue
            ctx.save()
            ctx.translate(x * area.width, y * area.height)
            ctx.rotate(angle * 3.141592653589793 / 180)
            k = size * scale * area.height / image.get_height()
            ctx.scale(k, k)
            ctx.set_source_surface(image, -image.get_width() / 2, -image.get_height() / 2)
            ctx.paint_with_alpha(alpha)
            ctx.restore()
        return True

    def tick():
        if clock["start"] is not None and time.monotonic() - clock["start"] > spec["seconds"]:
            Gtk.main_quit()
            return False
        window.queue_draw()
        return True

    window.connect("draw", draw)
    window.show_all()
    window.get_window().input_shape_combine_region(cairo.Region(), 0, 0)  # clicks go straight through
    GLib.timeout_add(16, tick)
    Gtk.main()


main()
