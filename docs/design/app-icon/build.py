#!/usr/bin/env python3
"""Draws the app icon options and their preview sheets.

Usage: python3 build.py [path to Chrome]. Needs only Python 3 and Google Chrome.
Writes option-*.svg (1024 x 1024, full bleed) and sheet-*.png next to this file.
"""
import pathlib, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor

HERE = pathlib.Path(__file__).resolve().parent
CHROME = sys.argv[1] if len(sys.argv) > 1 else "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
ACC, ACC_DEEP, ACC_DARK = "#A84B24", "#8E3D1B", "#E8916A"
PAPER, INK, WHITE = "#FBF8F3", "#1A1714", "#FFFFFF"


def book(page, line):
    left = "M494 368 C440 318 340 300 236 316 V688 C340 672 440 690 494 738 Z"
    right = "M530 368 C584 318 684 300 788 316 V688 C684 672 584 690 530 738 Z"
    rules = "M600 440 C640 420 684 412 722 412 M600 524 C640 504 684 496 722 496"
    return (f'<g stroke-linejoin="round" stroke-linecap="round"><path d="{left}" fill="{page}" stroke="{page}" stroke-width="28"/>'
            f'<path d="{right}" fill="{page}" stroke="{page}" stroke-width="28"/>'
            f'<path d="{rules}" fill="none" stroke="{line}" stroke-width="30"/></g>')


def bubble(page, line):
    body = ("M340 268 H684 A108 108 0 0 1 792 376 V568 A108 108 0 0 1 684 676 H500 L376 784 "
            "C364 794 348 786 348 770 V676 H340 A108 108 0 0 1 232 568 V376 A108 108 0 0 1 340 268 Z")
    return (f'<path d="{body}" fill="{page}"/><g fill="{line}"><circle cx="352" cy="408" r="30"/><circle cx="352" cy="536" r="30"/></g>'
            f'<path d="M436 408 H680 M436 536 H604" stroke="{line}" stroke-width="44" stroke-linecap="round"/>')


def notebook(cover, spine, mark):
    talk = ("M500 372 H640 A48 48 0 0 1 688 420 V500 A48 48 0 0 1 640 548 H574 L516 600 "
            "C508 607 498 602 498 592 V548 A48 48 0 0 1 452 500 V420 A48 48 0 0 1 500 372 Z")
    return (f'<path d="M340 232 H700 A60 60 0 0 1 760 292 V732 A60 60 0 0 1 700 792 H340 A60 60 0 0 1 280 732 V292 A60 60 0 0 1 340 232 Z" fill="{cover}"/>'
            f'<path d="M340 232 H376 V792 H340 A60 60 0 0 1 280 732 V292 A60 60 0 0 1 340 232 Z" fill="{spine}"/>'
            f'<path d="{talk}" fill="{mark}"/>')


# name, idea, then the art for: icon, dark icon, one-colour (white on clear), splash light, splash dark
OPTIONS = {
    "a": ("Open notebook", ACC, book(PAPER, ACC), book(ACC_DARK, INK), book(WHITE, "KNOCK"), book(ACC, PAPER), book(ACC_DARK, INK)),
    "b": ("What they told you", ACC, bubble(PAPER, ACC), bubble(ACC_DARK, INK), bubble(WHITE, "KNOCK"), bubble(ACC, PAPER), bubble(ACC_DARK, INK)),
    "c": ("The notebook you keep", PAPER, notebook(ACC, ACC_DEEP, PAPER), notebook(ACC_DARK, "#C4704A", INK),
          notebook(WHITE, WHITE, "KNOCK") + '<path d="M376 232 V792" stroke="KNOCK" stroke-width="20"/>', notebook(ACC, ACC_DEEP, PAPER), notebook(ACC_DARK, "#C4704A", INK)),
}


def svg(art, bg=None):
    rect = f'<rect width="1024" height="1024" fill="{bg}"/>' if bg else ""
    # Drawn small, then enlarged around the centre: this still fits the circle Android guarantees to show.
    big = f'<g transform="translate(512 512) scale(1.2) translate(-512 -512)">{art}</g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">{rect}{big}</svg>'


def tile(art, bg, size, shape, label=""):
    # Android masks the middle 72 of the 108 layer; the art is drawn to fill the same share there as on iOS.
    radius = {"ios": "22.5%", "circle": "50%", "squircle": "34%"}[shape]
    cap = f"<figcaption>{label}</figcaption>" if label else ""
    return f'<figure><div class="t" style="width:{size}px;height:{size}px;border-radius:{radius};background:{bg}">{svg(art)}</div>{cap}</figure>'


def splash(art, bg, label):
    return f'<figure><div class="s" style="background:{bg}"><div style="width:150px">{svg(art)}</div></div><figcaption>{label}</figcaption></figure>'


CSS = """*{box-sizing:border-box}body{margin:0;padding:40px;background:#fff;font:15px -apple-system,Helvetica,Arial;color:#2A2622}
h1{font-size:26px;margin:0 0 24px}h2{font-size:15px;margin:28px 0 12px;color:#655D54}.r{display:flex;gap:28px;align-items:flex-end}
figure{margin:0;text-align:center}figcaption{margin-top:10px;color:#655D54;font-size:13px}.t{overflow:hidden;box-shadow:0 0 0 1px #0000001a;margin:auto}
.t svg,.s svg{display:block;width:100%}.s{width:190px;height:400px;border-radius:26px;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 1px #0002}
.w{padding:20px;border-radius:18px;display:flex;gap:18px}"""


def shoot(name, body, w, h):
    out = HERE / name
    out.unlink(missing_ok=True)
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        page = pathlib.Path(tmp, "p.html")
        page.write_text(f"<!doctype html><meta charset=utf-8><style>{CSS}</style>{body}")
        run = subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=2", "--no-first-run",
                        f"--user-data-dir={tmp}/profile", f"--window-size={w},{h}", f"--screenshot={out}", page.as_uri()],
                             capture_output=True, timeout=60)
    # Chrome sometimes exits with an error after writing a good picture, so check the picture.
    if not out.exists() or not out.read_bytes().endswith(b"IEND\xaeB`\x82"):
        sys.exit(f"{name} was not drawn: {run.stderr.decode()[-500:]}")


def main():
    over, jobs = "", []
    for key, (name, bg, icon, dark, mono, sl, sd) in OPTIONS.items():
        (HERE / f"option-{key}.svg").write_text(svg(icon, bg) + "\n")
        tint = lambda ground, ink: mono.replace("KNOCK", ground).replace(WHITE, ink)
        title = f"{key.upper()}. {name}"
        jobs.append((f"sheet-{key}.png", f"<h1>{title}</h1><div class=r>"
              + tile(icon, bg, 220, "ios", "iOS") + tile(dark, INK, 150, "ios", "iOS dark") + tile(tint("#1c1c1e", "#d8d8dc"), "#1c1c1e", 150, "ios", "iOS tinted")
              + tile(icon, bg, 150, "circle", "Android") + tile(tint("#DCE3F9", "#3B4664"), "#DCE3F9", 150, "circle", "Android themed") + "</div>"
              + "<h2>Real sizes</h2><div class=r>" + "".join(tile(icon, bg, s, "ios", f"{s}") for s in (60, 40, 29, 20))
              + f'<div class=w style="background:#7f97a8">{tile(icon, bg, 60, "ios")}{tile(icon, bg, 60, "circle")}</div>'
              + f'<div class=w style="background:#14181c">{tile(icon, bg, 60, "ios")}{tile(dark, INK, 60, "ios")}</div></div>'
              + "<h2>Splash</h2><div class=r>" + splash(sl, PAPER, "Light") + splash(sd, INK, "Dark") + "</div>", 1000, 1010))
        over += tile(icon, bg, 260, "ios", f"<b>{title}</b>")
    jobs.append(("options.png", f'<div class=r style="gap:50px">{over}</div>', 960, 380))
    with ThreadPoolExecutor(2) as pool:
        list(pool.map(lambda job: shoot(*job), jobs))


main()
