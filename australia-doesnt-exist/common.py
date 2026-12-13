"""Shared look for the Australia Doesn't Exist print files.

Colours, fonts and the logo were taken from the original PDFs
(Rulebook2, FoldPlaySheet5, ScoreSheet5), which were built with ReportLab.
"""
import math
import os

from reportlab.lib.colors import Color
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfbase.ttfonts import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
LOGO = os.path.join(HERE, "logo.png")

NAVY = Color(0.094118, 0.188235, 0.278431)
RED = Color(0.682353, 0.207843, 0.180392)
GREY = Color(0.32549, 0.372549, 0.407843)
RULE = Color(0.717647, 0.752941, 0.776471)
PALE_RED = Color(0.97, 0.86, 0.84)
WHITE = Color(1, 1, 1)

FONT_DIR = "/usr/share/fonts/truetype/dejavu"
pdfmetrics.registerFont(TTFont("DejaVuSans", os.path.join(FONT_DIR, "DejaVuSans.ttf")))
pdfmetrics.registerFont(TTFont("DejaVuSans-Bold", os.path.join(FONT_DIR, "DejaVuSans-Bold.ttf")))
pdfmetrics.registerFontFamily("DejaVuSans", normal="DejaVuSans", bold="DejaVuSans-Bold",
                              italic="DejaVuSans", boldItalic="DejaVuSans-Bold")
REG = "DejaVuSans"
BOLD = "DejaVuSans-Bold"


def text(c, x, y, s, font=REG, size=9.1, color=NAVY):
    c.setFillColor(color)
    c.setFont(font, size)
    c.drawString(x, y, s)


def logo(c, x, y, size):
    c.drawImage(LOGO, x, y, size, size, mask="auto")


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
    # finger loops on the right
    c.circle(2.6 * s, 1.5 * s, 1.15 * s, stroke=1, fill=1)
    c.circle(2.6 * s, -1.5 * s, 1.15 * s, stroke=1, fill=1)
    # blades crossing toward the left
    c.setLineWidth(0.8 * s)
    c.line(1.6 * s, 1.0 * s, -3.6 * s, -0.6 * s)
    c.line(1.6 * s, -1.0 * s, -3.6 * s, 0.6 * s)
    c.restoreState()


def cut_line(c, x1, x2, y, width=0.9, color=RED):
    c.saveState()
    c.setStrokeColor(color)
    c.setLineWidth(width)
    c.setDash()
    c.line(x1, y, x2, y)
    c.restoreState()


def stop_mark(c, x, y, h=8.0, color=RED, label=True, label_size=4.6):
    """Perpendicular bar where a cut ends, with a tiny STOP label to its left."""
    c.saveState()
    c.setStrokeColor(color)
    c.setLineWidth(1.4)
    c.line(x, y - h / 2, x, y + h / 2)
    if label:
        c.setFillColor(color)
        c.setFont(BOLD, label_size)
        c.drawRightString(x - 2.0, y + 1.3, "STOP")
    c.restoreState()


def fold_line(c, x1, y1, x2, y2, width=0.6, color=RED, dash=(3, 3)):
    c.saveState()
    c.setStrokeColor(color)
    c.setLineWidth(width)
    c.setDash(*dash) if isinstance(dash, tuple) else c.setDash(dash)
    c.line(x1, y1, x2, y2)
    c.restoreState()


def arrowhead(c, x, y, angle, size=3.2, color=RED):
    """Filled arrowhead with its tip at (x, y), pointing along angle (radians)."""
    c.saveState()
    c.setFillColor(color)
    c.setStrokeColor(color)
    a1 = angle + math.radians(150)
    a2 = angle - math.radians(150)
    p = c.beginPath()
    p.moveTo(x, y)
    p.lineTo(x + size * math.cos(a1), y + size * math.sin(a1))
    p.lineTo(x + size * math.cos(a2), y + size * math.sin(a2))
    p.close()
    c.drawPath(p, stroke=0, fill=1)
    c.restoreState()


def arrow(c, x1, y1, x2, y2, color=RED, width=0.8, head=3.2):
    c.saveState()
    c.setStrokeColor(color)
    c.setLineWidth(width)
    ang = math.atan2(y2 - y1, x2 - x1)
    c.line(x1, y1, x2 - head * 0.6 * math.cos(ang), y2 - head * 0.6 * math.sin(ang))
    c.restoreState()
    arrowhead(c, x2, y2, ang, head, color)


# ------------------------------------------------------------ rich text

def wrap_tokens(tokens, size, width):
    """tokens: list of (word, style). Returns lines as lists of (word, style)."""
    lines, cur, cur_w = [], [], 0.0
    space = stringWidth(" ", REG, size)
    for word, style in tokens:
        f = BOLD if style in ("bold", "hl", "hlred") else REG
        w = stringWidth(word, f, size)
        add = w if (not cur or style == "glue") else space + w
        if cur and cur_w + add > width:
            lines.append(cur)
            cur, cur_w = [(word, style)], w
        else:
            cur.append((word, style))
            cur_w += add
    if cur:
        lines.append(cur)
    return lines


def tokens_from(spec):
    """spec: list of (text, style); splits text into word tokens. A token's
    trailing punctuation stays inside the word so highlights cover only the
    word when the punctuation is given as a separate plain piece."""
    out = []
    for txt, style in spec:
        for w in txt.split(" "):
            if w:
                out.append((w, style))
    return out


def draw_rich_line(c, x, y, line, size, color=NAVY):
    """Draw one wrapped line. Returns dict of word -> (x0, x1) positions for
    highlighted/underlined words so callers can annotate them."""
    pos = {}
    space = stringWidth(" ", REG, size)
    cx = x
    for i, (word, style) in enumerate(line):
        if i:
            # no space before punctuation pieces glued to previous word
            if style != "glue":
                cx += space
        f = BOLD if style in ("bold", "hl", "hlred") else REG
        w = stringWidth(word, f, size)
        if style == "hl":
            c.setFillColor(PALE_RED)
            c.rect(cx - 1, y - size * 0.28, w + 2, size * 1.18, stroke=0, fill=1)
            c.setFillColor(NAVY)
        elif style == "hlred":
            c.setFillColor(RED)
            c.rect(cx - 1.2, y - size * 0.28, w + 2.4, size * 1.18, stroke=0, fill=1)
            c.setFillColor(WHITE)
        else:
            c.setFillColor(color)
        c.setFont(f, size)
        c.drawString(cx, y, word)
        if style == "ul":
            c.saveState()
            c.setStrokeColor(RED)
            c.setLineWidth(1.0)
            c.line(cx, y - 1.8, cx + w, y - 1.8)
            c.restoreState()
        if style in ("hl", "hlred", "ul"):
            pos.setdefault(word, (cx, cx + w))
        cx += w
    return pos
