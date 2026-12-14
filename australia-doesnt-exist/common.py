"""Shared look for the Australia Doesn't Exist print files (tabloid edition).

Two inks on white: navy and red, plus greys for secondary text. No fills or
tints behind text, so the pages print cheaply at home.

Fonts (SIL Open Font License, from github.com/google/fonts, static
instances in fonts/): Anton for headlines, Archivo Narrow for labels and
kickers, Source Serif 4 for body text, Caveat for hand-mark stand-ins.
"""
import math
import os

from reportlab.lib.colors import Color, HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfbase.ttfonts import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, "fonts")
MAP = os.path.join(HERE, "map.png")      # map of Australia, no slash

NAVY = HexColor("#14253f")
RED = HexColor("#c0282d")
GREY = HexColor("#5b6470")
LIGHT = HexColor("#b9bec6")              # rules and writing lines
WHITE = Color(1, 1, 1)

for name in ("Anton-Regular", "ArchivoNarrow-SemiBold", "ArchivoNarrow-Bold",
             "SourceSerif4-Regular", "SourceSerif4-Bold", "SourceSerif4-Italic",
             "SourceSerif4Display-Italic", "Caveat-SemiBold"):
    pdfmetrics.registerFont(TTFont(name, os.path.join(FONTS, name + ".ttf")))
pdfmetrics.registerFontFamily("SourceSerif4-Regular", normal="SourceSerif4-Regular",
                              bold="SourceSerif4-Bold", italic="SourceSerif4-Italic",
                              boldItalic="SourceSerif4-Bold")

ANTON = "Anton-Regular"
LABEL = "ArchivoNarrow-Bold"
LABEL_SB = "ArchivoNarrow-SemiBold"
SERIF = "SourceSerif4-Regular"
SERIF_B = "SourceSerif4-Bold"
SERIF_I = "SourceSerif4-Italic"
QUOTE = "SourceSerif4Display-Italic"
HANDF = "Caveat-SemiBold"


def width(s, font, size, spacing=0.0):
    return stringWidth(s, font, size) + spacing * max(len(s) - 1, 0)


def text(c, x, y, s, font=SERIF, size=9.5, color=NAVY, spacing=0.0, anchor="left"):
    """Draw a string. spacing = extra letter spacing in points."""
    w = width(s, font, size, spacing)
    if anchor == "right":
        x -= w
    elif anchor == "centre":
        x -= w / 2
    # letter spacing is graphics state in PDF: keep it inside save/restore so
    # it never leaks into text drawn afterwards
    c.saveState()
    t = c.beginText(x, y)
    t.setFont(font, size)
    t.setFillColor(color)
    t.setCharSpace(spacing)
    t.textOut(s)
    c.drawText(t)
    c.restoreState()
    return w


def kicker(c, x, y, s, size=10, color=RED, spacing=1.3, rule=2.0):
    """Newspaper kicker: letter-spaced uppercase label with a rule under it."""
    w = text(c, x, y, s.upper(), LABEL, size, color, spacing)
    if rule:
        c.saveState()
        c.setStrokeColor(color)
        c.setLineWidth(rule)
        c.line(x, y - 4.5, x + w, y - 4.5)
        c.restoreState()
    return w


def round_label(c, x, y, k, size=11):
    """ROUND in Archivo Narrow bold navy with the numeral in red Anton."""
    w = text(c, x, y, "ROUND", LABEL, size, NAVY, 0.8)
    text(c, x + w + 4, y, str(k), ANTON, size * 1.3, RED)


def map_logo(c, x, y, size):
    """Map of Australia with the red hand slash over it."""
    from hand import mark
    c.drawImage(MAP, x, y, size, size, mask="auto")
    mark(c, "map_slash", x - size * 0.06, y - size * 0.02, size * 1.12, size * 1.04)


# ---------------------------------------------------------------- line art

def scissors(c, x, y, size=7.0, direction=-1, color=RED):
    """Small scissors icon centred on (x, y). direction -1 points the blades
    left (cutting leftward), +1 points them right."""
    c.saveState()
    c.translate(x, y)
    c.scale(direction * -1, 1)  # drawn pointing left by default
    s = size / 7.0
    c.setStrokeColor(color)
    c.setFillColor(WHITE)
    c.setLineWidth(0.7 * s)
    c.circle(2.6 * s, 1.5 * s, 1.15 * s, stroke=1, fill=1)
    c.circle(2.6 * s, -1.5 * s, 1.15 * s, stroke=1, fill=1)
    c.setLineWidth(0.8 * s)
    c.line(1.6 * s, 1.0 * s, -3.6 * s, -0.6 * s)
    c.line(1.6 * s, -1.0 * s, -3.6 * s, 0.6 * s)
    c.restoreState()


def cut_line(c, x1, x2, y, lw=0.9, color=RED):
    c.saveState()
    c.setStrokeColor(color)
    c.setLineWidth(lw)
    c.setDash()
    c.line(x1, y, x2, y)
    c.restoreState()


def stop_mark(c, x, y, h=8.0, color=RED, label=True, label_size=7.0):
    """Perpendicular bar where a cut ends, with a small STOP label to its left."""
    c.saveState()
    c.setStrokeColor(color)
    c.setLineWidth(1.4)
    c.line(x, y - h / 2, x, y + h / 2)
    c.restoreState()
    if label:
        text(c, x - 2.5, y + 1.6, "STOP", LABEL, label_size, color, 0.4, anchor="right")


def fold_line(c, x1, y1, x2, y2, lw=0.6, color=RED, dash=(3, 3)):
    c.saveState()
    c.setStrokeColor(color)
    c.setLineWidth(lw)
    c.setDash(*dash) if isinstance(dash, tuple) else c.setDash(dash)
    c.line(x1, y1, x2, y2)
    c.restoreState()


def arrowhead(c, x, y, angle, size=3.2, color=RED):
    """Filled arrowhead with its tip at (x, y), pointing along angle (radians)."""
    c.saveState()
    c.setFillColor(color)
    a1 = angle + math.radians(150)
    a2 = angle - math.radians(150)
    p = c.beginPath()
    p.moveTo(x, y)
    p.lineTo(x + size * math.cos(a1), y + size * math.sin(a1))
    p.lineTo(x + size * math.cos(a2), y + size * math.sin(a2))
    p.close()
    c.drawPath(p, stroke=0, fill=1)
    c.restoreState()


def arrow(c, x1, y1, x2, y2, color=RED, lw=0.8, head=3.2):
    c.saveState()
    c.setStrokeColor(color)
    c.setLineWidth(lw)
    ang = math.atan2(y2 - y1, x2 - x1)
    c.line(x1, y1, x2 - head * 0.6 * math.cos(ang), y2 - head * 0.6 * math.sin(ang))
    c.restoreState()
    arrowhead(c, x2, y2, ang, head, color)
