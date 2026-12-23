"""Hand-drawn marks, each one swappable for a scan.

Drop a scan into hand/ with the file name below and rebuild. Black ink in
the scan is recoloured to the ink shown and the paper becomes transparent.
The scan is scaled to fit the same box the stand-in uses, keeping its shape.
Until a scan exists, a stand-in is drawn: Caveat lettering or an uneven
hand-like stroke.

Easiest way to make the scans: print the handwriting sheet
(build_handwriting_sheet.py), write in its boxes, photograph it, then run
    python3 import_handwriting.py photo.jpg
which cuts out every filled-in box and saves it here under the right name.

    mark                 file                         ink    where it goes
    -------------------  ---------------------------  -----  ------------------------------------
    ab                   hand/ab.png                  navy   rulebook vote strip, slot 1
    x                    hand/x.png                   navy   rulebook vote strip, slot 2
    fold_it_back         hand/fold_it_back.png        red    rulebook vote strip, off the right end
                                                             (label and curved arrow together)
    fills_right_to_left  hand/fills_right_to_left.png navy   rulebook vote strip, above it
                                                             (label and arrow together)
    circle               hand/circle.png              red    rulebook TWIST example, round "emus"
    underline            hand/underline.png           red    rulebook TWIST example, under "army"
    exact_noun           hand/exact_noun.png          red    rulebook TWIST example, above "emus"
    one_more             hand/one_more.png            red    rulebook TWIST example, above "army"
    arrow_short          hand/arrow_short.png         navy   rulebook round loop, 5 times
    arrow_return         hand/arrow_return.png        red    rulebook round loop, step 6 back to 1
    round_the_table      hand/round_the_table.png     red    rulebook round loop, over step 3
                                                             (label and loop arrow together)
    next_round           hand/next_round.png          red    rulebook round loop, on the return arrow
    strike               hand/strike.png              red    rulebook quote, through MARK TWAIN
    never_said_it        hand/never_said_it.png       red    rulebook quote, note line 1
    swift_did            hand/swift_did.png           red    rulebook quote, note line 2
    not_taylor           hand/not_taylor.png          red    rulebook quote, note line 3
                                                             (the strike and each line can come
                                                             from different people)
    scribble             hand/scribble.png            navy   rulebook fold diagram, Round 1 strip
    stamp_unverified     hand/stamp_unverified.png    red    rulebook masthead, the UNVERIFIED stamp
    map_slash            hand/map_slash.png           red    play sheet and score sheet map logo

Photo slot (placed as supplied: never recoloured, only scaled to fit):

    slot                 file                         ink    where it goes
    -------------------  ---------------------------  -----  ------------------------------------
    real_game            hand/real_game.png or .jpg   none   rulebook page 2, FROM A REAL GAME panel
                                                             (a scan of an opened-out played sheet;
                                                             until one exists, a grey placeholder)
"""
import math
import os
import random

from PIL import Image
from reportlab.lib.utils import ImageReader

from common import HANDF, HERE, LABEL, NAVY, RED, arrowhead, text, width

HAND_DIR = os.path.join(HERE, "hand")

HAND_MARKS = {
    "ab": ("ab.png", NAVY),
    "x": ("x.png", NAVY),
    "fold_it_back": ("fold_it_back.png", RED),
    "fills_right_to_left": ("fills_right_to_left.png", NAVY),
    "circle": ("circle.png", RED),
    "underline": ("underline.png", RED),
    "exact_noun": ("exact_noun.png", RED),
    "one_more": ("one_more.png", RED),
    "arrow_short": ("arrow_short.png", NAVY),
    "arrow_return": ("arrow_return.png", RED),
    "round_the_table": ("round_the_table.png", RED),
    "next_round": ("next_round.png", RED),
    "strike": ("strike.png", RED),
    "never_said_it": ("never_said_it.png", RED),
    "swift_did": ("swift_did.png", RED),
    "not_taylor": ("not_taylor.png", RED),
    "scribble": ("scribble.png", NAVY),
    "stamp_unverified": ("stamp_unverified.png", RED),
    "map_slash": ("map_slash.png", RED),
}

PHOTOS = {"real_game": ("real_game.png", "real_game.jpg")}

# marks left off the page so they can be written on a print by hand
LEAVE_OFF = set()
# the note under MARK TWAIN, one person correcting the last
NOTE = {"never_said_it": "never said it.", "swift_did": "Swift did, sort of, in 1710.",
        "not_taylor": "(Jonathan, not Taylor!)"}
BY_HAND = {"ab", "x", "fold_it_back", "fills_right_to_left", "circle", "underline", "exact_noun",
           "one_more", "arrow_return", "round_the_table", "next_round", "strike", *NOTE}

# scans are cropped to the ink, so these need breathing room inside their slot
# hand/map_slash.png is a square covering the map plus this much each side, so
# a cross, scribble or strike lands on the map exactly where it was drawn
MAP_PAD = 0.08

SCAN_FIT = {"ab": 0.78, "x": 0.72, "never_said_it": 0.92, "swift_did": 0.96, "not_taylor": 0.96}

USED = {}          # mark -> "scan" or "stand-in", filled in as pages are drawn
_cache = {}


def _scan(key):
    fname, ink = HAND_MARKS[key]
    path = os.path.join(HAND_DIR, fname)
    if not os.path.exists(path):
        return None
    if key not in _cache:
        src = Image.open(path).convert("RGBA")
        lum = src.convert("L")
        a = src.split()[3]
        # ink strength: dark pixels become opaque, paper becomes clear
        alpha = Image.eval(lum, lambda v: 255 - v)
        alpha = Image.composite(alpha, Image.new("L", src.size, 0), a)
        r, g, b = (int(round(v * 255)) for v in (ink.red, ink.green, ink.blue))
        out = Image.new("RGBA", src.size, (r, g, b, 255))
        out.putalpha(alpha)
        bbox = alpha.getbbox()
        if bbox and key != "map_slash":    # keeps its place on the map, see MAP_PAD
            out = out.crop(bbox)
        _cache[key] = out
    return _cache[key]


def mark(c, key, x, y, w, h, rotate=0.0, alpha=1.0, **opts):
    """Draw mark `key` in the box with lower-left corner (x, y), size w x h."""
    if key in LEAVE_OFF:
        return
    ink = HAND_MARKS[key][1]
    c.saveState()
    c.translate(x + w / 2, y + h / 2)
    if rotate:
        c.rotate(rotate)
    if alpha < 1:
        c.setFillAlpha(alpha)
        c.setStrokeAlpha(alpha)
    img = _scan(key)
    if img is not None:
        USED[key] = "scan"
        iw, ih = img.size
        s = min(w / iw, h / ih) * SCAN_FIT.get(key, 1)
        if key == "map_slash":             # slot is 1.12 map widths, centred across the map
            size = w / 1.12
            side = size * (1 + 2 * MAP_PAD)
            c.drawImage(ImageReader(img), -side / 2, -side / 2, side, side, mask="auto")
            c.restoreState()
            return
        if key in NOTE:                    # note lines start at the left
            c.translate((iw * s - w) / 2, 0)
        c.drawImage(ImageReader(img), -iw * s / 2, -ih * s / 2, iw * s, ih * s, mask="auto")
    else:
        USED[key] = "stand-in"
        c.translate(-w / 2, -h / 2)
        STAND_INS[key](c, w, h, ink, **opts)
    c.restoreState()


# ---------------------------------------------------------------- stand-ins

def _rng(seed):
    return random.Random(seed)


def stroke(c, pts, color, lw=1.1, seed=1, wobble=0.4, close=False):
    """Smooth uneven pen stroke through pts (Catmull-Rom to Bezier)."""
    r = _rng(seed)
    pts = [(px + r.uniform(-wobble, wobble), py + r.uniform(-wobble, wobble)) for px, py in pts]
    if close:
        pts = pts + pts[:3]
    c.saveState()
    c.setStrokeColor(color)
    c.setLineWidth(lw)
    c.setLineCap(1)
    c.setLineJoin(1)
    p = c.beginPath()
    p.moveTo(*pts[0])
    ext = [pts[0]] + pts + [pts[-1]]
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        p.curveTo(c1[0], c1[1], c2[0], c2[1], p2[0], p2[1])
    c.drawPath(p, stroke=1, fill=0)
    c.restoreState()
    return pts


def hand_head(c, x, y, angle, color, size=4.0, lw=1.0):
    """Open, pen-drawn arrowhead (two strokes) with its tip at (x, y)."""
    for da, s in ((2.6, 1.0), (-2.5, 0.9)):
        ex = x + size * s * math.cos(angle + da)
        ey = y + size * s * math.sin(angle + da)
        stroke(c, [(ex, ey), ((ex + x) / 2, (ey + y) / 2 + 0.2), (x, y)], color, lw, seed=int(size * 10), wobble=0.1)


def hand_text(c, s, w, h, color, size=None, anchor="left", y=None, x=None, rotate=0.0):
    """Caveat lettering. Fits the box height unless a size is given."""
    size = size or h * 1.15
    size = min(size, w / max(width(s, HANDF, 1), 0.01))
    yy = y if y is not None else (h - size * 0.62) / 2
    xx = {"left": 0, "centre": w / 2, "right": w}[anchor] if x is None else x
    if rotate:
        c.saveState()
        c.translate(xx, yy)
        c.rotate(rotate)
        text(c, 0, 0, s, HANDF, size, color, anchor=anchor)
        c.restoreState()
    else:
        text(c, xx, yy, s, HANDF, size, color, anchor=anchor)
    return size


def _ab(c, w, h, ink, size=None, **o):
    hand_text(c, "AB", w, h, ink, size=size, anchor="centre", rotate=3)


def _x(c, w, h, ink, size=None, **o):
    hand_text(c, "X", w, h, ink, size=size, anchor="centre", rotate=-4)


def _fold_it_back(c, w, h, ink, size=11, **o):
    # label across the top, curved arrow underneath bending back to the left
    hand_text(c, "fold it back", w, h, ink, size=size, y=h - size * 0.7, x=w * 0.12, rotate=3)
    top = h - size * 0.95
    pts = [(w * 0.18, top - 2), (w * 0.62, top - 3), (w * 0.8, top * 0.55),
           (w * 0.6, top * 0.16), (w * 0.12, top * 0.12)]
    stroke(c, pts, ink, 1.1, seed=3)
    hand_head(c, w * 0.1, top * 0.12, math.pi + 0.08, ink, 4.2)


def _fills(c, w, h, ink, size=10, **o):
    hand_text(c, "fills right to left", w, h, ink, size=size, anchor="centre", y=h - size * 0.62)
    y = h * 0.18
    stroke(c, [(w * 0.96, y + 1.2), (w * 0.6, y + 1.8), (w * 0.25, y + 0.6), (w * 0.04, y)], ink, 1.0, seed=5)
    hand_head(c, w * 0.02, y, math.pi + 0.03, ink, 4.0)


def _circle(c, w, h, ink, **o):
    n = 16
    pts = []
    for i in range(n + 3):
        a = math.radians(200) - 2 * math.pi * i / n
        rx = w / 2 * (0.97 + 0.04 * math.sin(i * 1.7))
        ry = h / 2 * (0.95 + 0.06 * math.cos(i * 1.3))
        pts.append((w / 2 + rx * math.cos(a), h / 2 + ry * math.sin(a)))
    pts[-1] = (pts[-1][0] + 2.5, pts[-1][1] + 1.2)   # overshoot where the pen ends
    stroke(c, pts, ink, 1.1, seed=7, wobble=0.25)


def _underline(c, w, h, ink, **o):
    stroke(c, [(0, h * 0.55), (w * 0.35, h * 0.35), (w * 0.7, h * 0.3), (w, h * 0.55)], ink, 1.2, seed=9)


def _label(s, tilt=0):
    def draw(c, w, h, ink, size=None, base=None, **o):
        hand_text(c, s, w + 20, h, ink, size=size, y=base, rotate=tilt)
    return draw


def _arrow_short(c, w, h, ink, seed=11, **o):
    y = h / 2
    stroke(c, [(0, y - 1.2), (w * 0.45, y + 1.2), (w * 0.97, y + 0.6)], ink, 1.0, seed=seed)
    hand_head(c, w, y + 0.5, -0.04, ink, 4.0)


def _arrow_return(c, w, h, ink, gap=None, **o):
    """From the right end (top) down, back along the bottom, up into the
    left end with the head pointing up. `gap` = (x0, x1) left open for the
    next_round label."""
    b = h * 0.18
    right = [(w * 0.995, h * 0.92), (w * 0.985, h * 0.45), (w * 0.95, b + 2), (w * 0.8, b - 0.5)]
    left = [(w * 0.2, b + 0.5), (w * 0.05, b + 2.5), (w * 0.012, h * 0.55), (w * 0.01, h * 0.94)]
    if gap:
        g0, g1 = gap
        stroke(c, right + [(w * 0.6, b + 0.8), (g1, b)], ink, 1.1, seed=13)
        stroke(c, [(g0, b + 0.6), (w * 0.35, b - 0.6)] + left, ink, 1.1, seed=14)
    else:
        stroke(c, right + [(w * 0.5, b + 0.5)] + left, ink, 1.1, seed=13)
    hand_head(c, w * 0.01, h * 0.97, math.pi / 2 + 0.05, ink, 4.2)


def _round_the_table(c, w, h, ink, size=10, **o):
    # small loop arrow on the left, label to its right
    lw_ = h * 1.25
    pts = [(lw_ * 0.15, h * 0.2), (lw_ * 0.2, h * 0.75), (lw_ * 0.55, h * 0.95),
           (lw_ * 0.9, h * 0.7), (lw_ * 0.92, h * 0.25)]
    stroke(c, pts, ink, 1.0, seed=15)
    hand_head(c, lw_ * 0.93, h * 0.12, -math.pi / 2 - 0.2, ink, 3.6)
    hand_text(c, "round the table", w - lw_ - 3, h, ink, size=size, x=lw_ + 3, y=h * 0.3)


def _strike(c, w, h, ink, **o):
    stroke(c, [(-2, h * 0.42), (w * 0.3, h * 0.55), (w * 0.7, h * 0.5), (w + 3, h * 0.62)], ink, 1.3, seed=17)


def _scribble(c, w, h, ink, **o):
    r = _rng(19)
    pts, x = [], 0.0
    while x <= w:
        pts.append((x, h / 2 + r.uniform(-h * 0.45, h * 0.45)))
        x += r.uniform(2.4, 4.2)
    stroke(c, pts, ink, 0.8, seed=19, wobble=0.2)


def _stamp(c, w, h, ink, **o):
    r = _rng(21)
    c.saveState()
    c.setStrokeColor(ink)
    for inset, lw in ((0, 2.0), (3.6, 0.8)):
        p = c.beginPath()
        corners = [(inset, inset), (w - inset, inset), (w - inset, h - inset), (inset, h - inset)]
        p.moveTo(corners[0][0] + r.uniform(-0.4, 0.4), corners[0][1] + r.uniform(-0.4, 0.4))
        for cx, cy in corners[1:] + corners[:1]:
            p.lineTo(cx + r.uniform(-0.6, 0.6), cy + r.uniform(-0.6, 0.6))
        c.setLineWidth(lw)
        c.drawPath(p, stroke=1, fill=0)
    c.restoreState()
    size = h * 0.5
    sp = size * 0.28
    s = "UNVERIFIED"
    while width(s, LABEL, size, sp) > w - 14:
        size -= 0.5
        sp = size * 0.28
    text(c, w / 2, h / 2 - size * 0.36, s, LABEL, size, ink, sp, anchor="centre")


def _map_slash(c, w, h, ink, **o):
    """Thick, uneven marker slash from top-right to bottom-left."""
    r = _rng(23)
    x0, y0, x1, y1 = w * 0.9, h * 0.92, w * 0.1, h * 0.1
    ang = math.atan2(y1 - y0, x1 - x0)
    nx, ny = -math.sin(ang), math.cos(ang)
    n = 10
    top, bot = [], []
    for i in range(n + 1):
        t = i / n
        px, py = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
        half = w * 0.045 * (0.8 + 0.35 * math.sin(t * math.pi)) + r.uniform(-0.25, 0.25) * w * 0.01
        top.append((px + nx * half, py + ny * half))
        bot.append((px - nx * half, py - ny * half))
    c.saveState()
    c.setFillColor(ink)
    p = c.beginPath()
    p.moveTo(*top[0])
    for pt in top[1:]:
        p.lineTo(*pt)
    for pt in reversed(bot):
        p.lineTo(*pt)
    p.close()
    c.drawPath(p, stroke=0, fill=1)
    c.restoreState()


STAND_INS = {
    "ab": _ab,
    "x": _x,
    "fold_it_back": _fold_it_back,
    "fills_right_to_left": _fills,
    "circle": _circle,
    "underline": _underline,
    "exact_noun": _label("exact noun"),
    "one_more": _label("+ one more"),
    "arrow_short": _arrow_short,
    "arrow_return": _arrow_return,
    "round_the_table": _round_the_table,
    "next_round": _label("next round"),
    "strike": _strike,
    **{k: _label(s, -2) for k, s in NOTE.items()},
    "scribble": _scribble,
    "stamp_unverified": _stamp,
    "map_slash": _map_slash,
}


def photo(key):
    """Path of a supplied photo for slot `key`, or None for the placeholder."""
    for fname in PHOTOS[key]:
        path = os.path.join(HAND_DIR, fname)
        if os.path.exists(path):
            USED[key] = "scan"
            return path
    USED[key] = "placeholder"
    return None
