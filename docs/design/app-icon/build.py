#!/usr/bin/env python3
"""Draws the app icon, Android layers, splash and notification icon into assets/images/.

Usage: python3 build.py [path to Chrome]. Needs macOS, Python 3 and Google Chrome.
"""
import pathlib, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor

OUT = pathlib.Path(__file__).resolve().parents[3] / "assets" / "images"
CHROME = sys.argv[1] if len(sys.argv) > 1 else "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

# Colours are the app's own: accent, accentPressed and background in src/theme/tokens.ts.
ACCENT, SPINE, PAPER = "#A84B24", "#8E3D1B", "#FBF8F3"
ACCENT_DARK, SPINE_DARK, INK = "#E8916A", "#C4704A", "#1A1714"

COVER = "M340 232 H700 A60 60 0 0 1 760 292 V732 A60 60 0 0 1 700 792 H340 A60 60 0 0 1 280 732 V292 A60 60 0 0 1 340 232 Z"
SPINE_SHAPE = "M340 232 H376 V792 H340 A60 60 0 0 1 280 732 V292 A60 60 0 0 1 340 232 Z"
BUBBLE = ("M500 372 H640 A48 48 0 0 1 688 420 V500 A48 48 0 0 1 640 548 H574 L516 600 "
          "C508 607 498 602 498 592 V548 A48 48 0 0 1 452 500 V420 A48 48 0 0 1 500 372 Z")


def coloured(cover, spine, bubble):
    return f'<path d="{COVER}" fill="{cover}"/><path d="{SPINE_SHAPE}" fill="{spine}"/><path d="{BUBBLE}" fill="{bubble}"/>'


def one_colour(gap):
    """White, with the bubble and a line beside the spine cut right through."""
    return (f'<mask id="m"><path d="{COVER}" fill="#fff"/><path d="{BUBBLE}" fill="#000"/>'
            f'<path d="M376 200 V824" stroke="#000" stroke-width="{gap}"/></mask><rect width="1024" height="1024" fill="#fff" mask="url(#m)"/>')


APP = 1.2                # notebook is 66% of the icon's height
LAYER = APP * 72 / 108   # Android shows only the middle 72 of a layer's 108
SMALL = 1.65             # a notification icon nearly fills its square

# file: (art, background or None for transparent, scale, pixels)
FILES = {
    "icon.png": (coloured(ACCENT, SPINE, PAPER), PAPER, APP, 1024),
    "icon-dark.png": (coloured(ACCENT_DARK, SPINE_DARK, INK), INK, APP, 1024),
    "icon-tinted.png": (one_colour(20), "#000000", APP, 1024),
    "android-icon-foreground.png": (coloured(ACCENT, SPINE, PAPER), None, LAYER, 1024),
    "android-icon-monochrome.png": (one_colour(20), None, LAYER, 1024),
    "splash-icon.png": (coloured(ACCENT, SPINE, PAPER), None, APP, 1024),
    "splash-icon-dark.png": (coloured(ACCENT_DARK, SPINE_DARK, INK), None, APP, 1024),
    "notification-icon.png": (one_colour(44), None, SMALL, 96),
}


def draw(name):
    art, ground, scale, pixels = FILES[name]
    out = OUT / name
    out.unlink(missing_ok=True)
    rect = f'<rect width="1024" height="1024" fill="{ground}"/>' if ground else ""
    # The notebook's own centre is (520, 512).
    page = (f'<!doctype html><style>html,body{{margin:0;background:transparent}}svg{{display:block}}</style>'
            f'<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">{rect}'
            f'<g transform="translate(512 512) scale({scale}) translate(-520 -512)">{art}</g></svg>')
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        html = pathlib.Path(tmp, "p.html")
        html.write_text(page)
        run = subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
                              "--no-first-run", "--default-background-color=00000000", f"--user-data-dir={tmp}/profile",
                              "--window-size=1024,1024", f"--screenshot={out}", html.as_uri()], capture_output=True, timeout=60)
    # Chrome sometimes exits with an error after writing a good picture, so check the picture.
    if not out.exists() or not out.read_bytes().endswith(b"IEND\xaeB`\x82"):
        sys.exit(f"{name} was not drawn: {run.stderr.decode()[-500:]}")
    if pixels != 1024:
        subprocess.run(["sips", "-z", str(pixels), str(pixels), str(out)], check=True, capture_output=True)


with ThreadPoolExecutor(2) as pool:
    list(pool.map(draw, FILES))
