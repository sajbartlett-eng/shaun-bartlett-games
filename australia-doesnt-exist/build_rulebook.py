"""Rulebook: two A4 pages (front and back of one sheet), tabloid style."""
import math
import sys

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.platypus import (BaseDocTemplate, Flowable, Frame, FrameBreak,
                                NextPageTemplate, PageTemplate, Paragraph)

import hand
from common import (ANTON, GREY, LABEL, LABEL_SB, LIGHT, NAVY, QUOTE, RED,
                    SERIF, SERIF_B, SERIF_I, WHITE, arrow, cut_line,
                    fold_line, kicker, scissors, stop_mark, text, width)
from hand import mark

W, H = A4
MARGIN = 40
CONTENT_W = W - 2 * MARGIN
GUTTER = 22
COL_W = (CONTENT_W - GUTTER) / 2
LEFT_X, RIGHT_X = MARGIN, MARGIN + COL_W + GUTTER
FOOT_RULE = 50
COL_BOTTOM = FOOT_RULE + 8
P2_TOP = 778                      # top of the columns on page 2

BODY = ParagraphStyle("body", fontName=SERIF, fontSize=9.6, leading=13.6, textColor=NAVY,
                      spaceAfter=8)
BODY_B = ParagraphStyle("bodyb", parent=BODY, fontName=SERIF_B)
SMALL = ParagraphStyle("small", parent=BODY, fontSize=9, leading=12.6, spaceAfter=6)
INTRO = ParagraphStyle("intro", parent=BODY, fontSize=11, leading=15.4, spaceAfter=0)
QUOTE_S = ParagraphStyle("quote", fontName=QUOTE, fontSize=20.5, leading=25.5, textColor=NAVY)


def P(t, s=BODY):
    return Paragraph(t, s)


def lab(s):
    """Step label inside body text: Archivo Narrow bold navy."""
    return f'<font name="{LABEL}" size="10.2">{s}</font>'


class Kicker(Flowable):
    """Section head: letter-spaced red label with a 2pt rule under it."""

    def __init__(self, s):
        super().__init__()
        self.s = s
        self.spaceBefore = 8
        self.spaceAfter = 8

    def wrap(self, aw, ah):
        return aw, 16

    def draw(self):
        kicker(self.canv, 0, 6, self.s, 10, RED, 1.3, rule=2.0)


# ---------------------------------------------------------------- page 1 header

MAST = "AUSTRALIA DOESN'T EXIST"
MAST_SIZE = CONTENT_W / width(MAST, ANTON, 1)
MAST_CAP = pdfmetrics.getFont(ANTON).face.capHeight / 1000 * MAST_SIZE

QUOTE_TEXT = ("A lie can travel halfway around the world while the truth is putting on its shoes.”")
INTRO_TEXT = ("<b>Every Top Creator starts with the truth.</b> Write something you believe, then "
              "release it to the whims and ridicule of your friends. Each round after that "
              "you inherit someone else's headline and manipulate it as needed to win over the "
              "most votes from your table.")


RULE_TAKE = 8.0   # taken from the 9pt gap under the quote row
COLS_TAKE = 3.8   # taken from the gap under the round loop rule
INTRO_TAKE = 1.0  # taken from the gap above the intro
CUT = 10.2     # points taken from each of the three header gaps to make room for the teaser
TEASER_TEXT = ("\u201cTaking a selfie with a dugite is a bad idea.\u201d "
               "<font name=\"SourceSerif4-Regular\">Two rounds later:</font> "
               "\u201cBoxer has bad idea midfight and kisses opponent! Now they share a baby.\u201d")
TEASER = ParagraphStyle("teaser", fontName=SERIF_I, fontSize=9.6, leading=13.6, textColor=NAVY)


def header_layout():
    """Vertical positions of the page 1 header, worked out once."""
    y = {}
    y["strip"] = 806
    y["strip_rule"] = 799
    y["mast"] = y["strip_rule"] - 7 - MAST_CAP
    y["heavy"] = y["mast"] - 7.5
    y["thin"] = y["heavy"] - 4
    q = Paragraph(QUOTE_TEXT, QUOTE_S)
    _, qh = q.wrap(CONTENT_W * 0.68, 500)
    y["quote_top"] = y["thin"] - 20
    y["quote_h"] = qh
    y["twain"] = y["quote_top"] - 43                 # MARK TWAIN baseline, clear of the stamp
    y["quote_rule"] = min(y["quote_top"] - qh, y["twain"] - 54) - (9 - RULE_TAKE)
    i = Paragraph(INTRO_TEXT, INTRO)
    _, ih = i.wrap(CONTENT_W, 500)
    t = Paragraph(TEASER_TEXT, TEASER)
    _, th = t.wrap(CONTENT_W, 500)
    y["intro_top"] = y["quote_rule"] - (13 - CUT - INTRO_TAKE)
    y["intro_h"] = ih
    y["teaser_h"] = th
    y["teaser_top"] = y["intro_top"] - ih - 5
    y["loop"] = y["teaser_top"] - th - (32 - CUT + RULE_TAKE + COLS_TAKE + INTRO_TAKE)          # baseline of the step row
    y["loop_rule"] = y["loop"] - 32
    y["cols_top"] = y["loop_rule"] - (14 - CUT - COLS_TAKE)
    return y, q, i, t


LAYOUT, QUOTE_P, INTRO_P, TEASER_P = header_layout()


def round_loop(c, base):
    steps = ["WRITE", "PASS LEFT", "VOTE + FOLD", "RETURN HOME", "SCORE", "PASS TO NEXT WRITER"]
    nsize, lsize, lsp = 19, 9.2, 0.45
    x0, x1 = MARGIN + 3, W - MARGIN - 9
    items = [(width(str(i + 1), ANTON, nsize), width(s, LABEL, lsize, lsp)) for i, s in enumerate(steps)]
    # the row runs a little past the text block on the left so arrows get room
    total = sum(n + 3 + l for n, l in items)
    gap = (x1 - x0 - total) / (len(steps) - 1)
    x = x0
    spans = []
    for i, (s, (nw, lw)) in enumerate(zip(steps, items)):
        text(c, x, base, str(i + 1), ANTON, nsize, RED)
        text(c, x + nw + 3, base, s, LABEL, lsize, NAVY, lsp)
        spans.append((x, x + nw + 3 + lw))
        x += nw + 3 + lw + gap
    for i in range(len(spans) - 1):
        a, b = spans[i][1] + 4, spans[i + 1][0] - 4
        mark(c, "arrow_short", a, base + 1.5, b - a, 8, seed=31 + i)
    # loop arrow over step 3
    s3 = spans[2]
    mark(c, "round_the_table", s3[0] + 10, base + 16, 104, 13, size=11)
    # long return arrow under the row, step 6 back to step 1
    rx0, rx1 = spans[0][0] - 3, spans[-1][1] + 6
    lbl_w = width("next round", hand.HANDF, 11.5)
    mid = (rx0 + rx1) / 2
    bw = rx1 - rx0
    gap_local = (mid - rx0 - lbl_w / 2 - 6, mid - rx0 + lbl_w / 2 + 6)
    mark(c, "arrow_return", rx0, base - 24, bw, 20, gap=gap_local)
    mark(c, "next_round", mid - lbl_w / 2, base - 26.5, lbl_w, 9, size=11.5)


def page1(c, doc):
    y = LAYOUT
    # top strip
    text(c, MARGIN, y["strip"], "A PASS-AND-WRITE GAME ABOUT WINNING THE CONTENT WAR",
         LABEL_SB, 7.8, NAVY, 1.2)
    text(c, W - MARGIN, y["strip"], "4-8 PLAYERS · 4 ROUNDS · 20-40 MIN · 12+",
         LABEL_SB, 7.8, NAVY, 1.2, anchor="right")
    c.setStrokeColor(NAVY)
    c.setLineWidth(0.6)
    c.line(MARGIN, y["strip_rule"], W - MARGIN, y["strip_rule"])
    # masthead and double rule
    text(c, MARGIN, y["mast"], MAST, ANTON, MAST_SIZE, NAVY)
    c.setLineWidth(3.4)
    c.line(MARGIN, y["heavy"], W - MARGIN, y["heavy"])
    c.setLineWidth(0.8)
    c.line(MARGIN, y["thin"], W - MARGIN, y["thin"])
    # pull quote with a big red opening mark
    QUOTE_P.drawOn(c, MARGIN, y["quote_top"] - y["quote_h"])
    # hanging opening mark in the left margin, its top level with the first line's capitals
    first_base = y["quote_top"] - QUOTE_S.fontSize
    qs = 40
    qw = width("“", ANTON, qs)
    text(c, MARGIN - qw - 3, first_base + QUOTE_S.fontSize * 0.68 - qs * 0.86, "“", ANTON, qs, RED)
    ax = MARGIN + CONTENT_W * 0.72
    aw = W - MARGIN - ax
    tw = text(c, ax, y["twain"], "MARK TWAIN", LABEL_SB, 9.5, GREY, 1.4)
    mark(c, "strike", ax - 3, y["twain"] - 1, tw + 8, 8)
    # the note: three lines, each its own mark so each can be a different hand
    size = min(13.5, (aw - 6) / max(width(s, hand.HANDF, 1) for s in hand.NOTE.values()))
    lead = size * 1.12
    for i, key in enumerate(hand.NOTE):
        mark(c, key, ax + i * 1.5, y["twain"] - 8 - size * 0.75 - i * lead - 4, aw - i * 1.5, lead,
             size=size, base=4)
    c.setStrokeColor(LIGHT)
    c.setLineWidth(0.7)
    c.line(MARGIN, y["quote_rule"], W - MARGIN, y["quote_rule"])
    # intro
    INTRO_P.drawOn(c, MARGIN, y["intro_top"] - y["intro_h"])
    TEASER_P.drawOn(c, MARGIN, y["teaser_top"] - y["teaser_h"])
    # round loop and the rule under it
    round_loop(c, y["loop"])
    c.setStrokeColor(NAVY)
    c.setLineWidth(0.8)
    c.line(MARGIN, y["loop_rule"], W - MARGIN, y["loop_rule"])
    # the UNVERIFIED stamp goes on last, over the end of the masthead rule
    # centre placed so the raised right corner stays below the masthead baseline
    sw, sh_ = 132, 34
    lift = sh_ / 2 * math.cos(math.radians(8)) + sw / 2 * math.sin(math.radians(8))
    cy = y["mast"] - 4 - lift
    mark(c, "stamp_unverified", W - MARGIN - 6 - sw, cy - sh_ / 2, sw, sh_, rotate=8, alpha=0.88)
    footer(c, credit=False)


def page2(c, doc):
    # running head: small masthead with the double rule
    text(c, MARGIN, 802, MAST, ANTON, 17, NAVY, 0.3)
    text(c, W - MARGIN, 803, "4-8 PLAYERS · 4 ROUNDS · 20-40 MIN · 12+",
         LABEL_SB, 7.8, NAVY, 1.2, anchor="right")
    c.setStrokeColor(NAVY)
    c.setLineWidth(2.2)
    c.line(MARGIN, 795, W - MARGIN, 795)
    c.setLineWidth(0.6)
    c.line(MARGIN, 792, W - MARGIN, 792)
    footer(c, credit=True)


def footer(c, credit):
    c.setStrokeColor(LIGHT)
    c.setLineWidth(0.7)
    c.line(MARGIN, FOOT_RULE - 12, W - MARGIN, FOOT_RULE - 12)
    text(c, MARGIN, FOOT_RULE - 24, "© 2026 Shaun Bartlett. All rights reserved.",
         LABEL_SB, 7.6, GREY, 0.3)
    if credit:
        text(c, W - MARGIN, FOOT_RULE - 24, "Sources: BuzzFeed News (2017); National Museum of Australia; TikTok... probably?",
             LABEL_SB, 7.6, GREY, 0.3, anchor="right")


# ---------------------------------------------------------------- vote strip

class VoteStrip(Flowable):
    """The 7-to-1 vote strip with hand marks, same cut/fold convention as the
    play sheet: solid red cut with scissors and a stop bar, dashed folds,
    every space the same width, space 1 ending at the sheet edge."""
    TRIM_TOP, TRIM_BOTTOM = 3.0, 6.0     # empty padding taken out of the box
    H = 66 - TRIM_TOP - TRIM_BOTTOM

    def wrap(self, aw, ah):
        self.aw = aw
        return aw, self.H

    def draw(self):
        c = self.canv
        stop_x, step, base = 4, 20.0, 9 - self.TRIM_BOTTOM
        edge = stop_x + step * 7
        c.setStrokeColor(NAVY)
        c.setLineWidth(0.9)
        c.line(edge, base, edge, base + 36)              # sheet edge
        cut_line(c, stop_x, edge, base)
        stop_mark(c, stop_x, base, h=8, label=False)
        scissors(c, edge - 5, base, size=7.5, direction=-1)
        for i in range(7):
            x = stop_x + step * i
            c.setStrokeColor(LIGHT)
            c.setLineWidth(0.6)
            c.line(x + 3, base + 19, x + step - 3, base + 19)
            text(c, x + step / 2, base + 6, str(7 - i), LABEL_SB, 8, GREY, anchor="centre")
            if i:
                fold_line(c, x, base + 1, x, base + 36, lw=0.6, dash=(2.2, 1.6))
        mark(c, "ab", stop_x + step * 6, base + 20.5, step, 15, size=12.5)
        mark(c, "x", stop_x + step * 5, base + 20.5, step, 15, size=12.5)
        mark(c, "fills_right_to_left", stop_x + step * 2.2, base + 38, step * 4.6, 20, size=11)
        mark(c, "fold_it_back", edge + 2, base + 12, 80, 42, size=11.5)
        # legend
        lx, ly = edge + 16, 0
        cut_line(c, lx, lx + 14, ly + 3)
        text(c, lx + 17, ly + 0.5, "cut", LABEL_SB, 8, GREY)
        fold_line(c, lx + 34, ly + 3, lx + 48, ly + 3, lw=0.6, dash=(2.2, 1.6))
        text(c, lx + 51, ly + 0.5, "fold", LABEL_SB, 8, GREY)


# ---------------------------------------------------------------- KEEP / BETTER / TWIST

class BarEntry(Flowable):
    """Rule entry marked by a thick left bar (no box)."""
    BAR, PAD = 3.2, 11
    EX_SIZE, EX_LEAD = 9.2, 12.8
    CPAD = 3.5                     # extra word space either side of the circled word
    BAND = 13                      # room above an example line for hand notes

    def __init__(self, label, rule, example, bar=NAVY, notes=None):
        super().__init__()
        self.para = Paragraph(f"{lab(label)} {rule}", ParagraphStyle("t", parent=BODY, spaceAfter=0))
        self.example = example      # list of (word, kind) with kind in plain/circle/underline/glue
        self.bar = bar
        self.notes = notes or {}    # word -> hand mark key for the note above it
        self.spaceAfter = 10

    def _wrap_words(self, iw):
        lines, cur, cw = [], [], 0.0
        sp = width(" ", SERIF_I, self.EX_SIZE)
        for w, kind in self.example:
            ww = width(w, SERIF_I, self.EX_SIZE) + (2 * self.CPAD if kind == "circle" else 0)
            add = ww if (not cur or kind == "glue") else sp + ww
            if cur and cw + add > iw:
                lines.append(cur)
                cur, cw = [(w, kind)], ww
            else:
                cur.append((w, kind))
                cw += add
        if cur:
            lines.append(cur)
        return lines

    def wrap(self, aw, ah):
        self.aw = aw
        iw = aw - self.PAD
        _, self.ph = self.para.wrap(iw, ah)
        self.lines = self._wrap_words(iw - 4)
        self.bands = [self.BAND if any(w in self.notes for w, _ in l) else 0 for l in self.lines]
        self.h = self.ph + 5 + sum(self.bands) + len(self.lines) * self.EX_LEAD
        return aw, self.h

    def draw(self):
        c = self.canv
        c.setFillColor(self.bar)
        c.rect(0, 0, self.BAR, self.h, stroke=0, fill=1)
        self.para.drawOn(c, self.PAD, self.h - self.ph)
        y = self.h - self.ph - 5
        sp = width(" ", SERIF_I, self.EX_SIZE)
        for line, band in zip(self.lines, self.bands):
            y -= band
            base = y - self.EX_SIZE
            x = self.PAD
            for i, (w, kind) in enumerate(line):
                if i and kind != "glue":
                    x += sp
                if kind == "circle":
                    x += self.CPAD
                ww = width(w, SERIF_I, self.EX_SIZE)
                text(c, x, base, w, SERIF_I, self.EX_SIZE, GREY)
                if kind == "circle":
                    mark(c, "circle", x - 2.2, base - 3.8, ww + 4.4, self.EX_SIZE + 5.6)
                elif kind == "underline":
                    mark(c, "underline", x - 1, base - 5.5, ww + 4, 4.5)
                if w in self.notes:
                    key = self.notes[w]
                    nw = width({"exact_noun": "exact noun", "one_more": "+ one more"}[key],
                               hand.HANDF, 10.5)
                    mark(c, key, x - 2, base + self.EX_SIZE + 2.2, nw + 2, 8, size=10.5)
                x += ww + (self.CPAD if kind == "circle" else 0)
            y -= self.EX_LEAD


def words(s, kind="plain"):
    return [(w, kind) for w in s.split(" ") if w]


def rewrite_entries():
    src = "In 1932, emus defeated the Australian army."
    return [
        P(f'<font name="{LABEL_SB}" color="#5b6470">Example source:</font> '
          f'<i>“{src}”</i>', ParagraphStyle("src", parent=SMALL, textColor=GREY, spaceAfter=10)),
        BarEntry("KEEP", "Copy the headline word for word.", words(f"“{src}”")),
        BarEntry("BETTER", "Keep the same claim, expressed more effectively.",
                 words("“In 1932, the Australian army declared war on emus and lost.”")),
        BarEntry("TWIST", "Change the claim. You must carry forward two identifiable elements "
                          "from the previous version. One must be a noun copied word for word. "
                          "The other may be a noun, a description, or a connected idea.",
                 words("“The") + [("emus", "circle")] + words("were never fighting the")
                 + [("army", "underline"), (".", "glue")] + words("They were guarding something.”"),
                 bar=RED, notes={"emus": "exact_noun", "army": "one_more"}),
    ]


# ---------------------------------------------------------------- fold diagram

class FoldPanels(Flowable):
    """Two panels: read Round 1 and write Round 2 below it, then fold Round 1 back."""
    H = 108
    SH = 84            # sheet height in each panel
    LS = 9.5           # label size
    CS = 11            # caption size

    def wrap(self, aw, ah):
        self.aw = aw
        return aw, self.H

    def pen(self, x, y):
        c = self.canv
        c.setLineCap(1)
        c.setStrokeColor(NAVY)
        c.setLineWidth(2.8)
        c.line(x + 3, y + 3, x + 15, y + 15)
        c.setStrokeColor(RED)
        c.setLineWidth(1.6)
        c.line(x, y, x + 3, y + 3)

    def strip(self, x, y, w, h, label):
        c = self.canv
        c.setStrokeColor(LIGHT)
        c.setLineWidth(0.7)
        c.rect(x, y, w, h, stroke=1, fill=0)
        text(c, x + 5, y + h - 13, label, LABEL, self.LS, NAVY, 0.5)

    def draw(self):
        c = self.canv
        sh, ls = self.SH, self.LS
        lbl = "fold Round 1 back"
        gap = width(lbl, LABEL, ls, 0.2) + 26
        pw = (self.aw - gap) / 2
        lx, rx = 0, self.aw - pw
        y0 = 3
        h = sh / 2
        # left panel: read the headline, write yours in the next space below it
        text(c, lx, y0 + sh + 11, "Read, then write", LABEL, self.CS, NAVY, 0.5)
        c.setStrokeColor(NAVY)
        c.setLineWidth(1.0)
        c.rect(lx, y0, pw, sh, stroke=1, fill=0)
        self.strip(lx, y0 + h, pw, h, "ROUND 1")
        mark(c, "scribble", lx + 6, y0 + h + 14, pw - 12, 10)
        self.strip(lx, y0, pw, h, "ROUND 2")
        mark(c, "scribble", lx + 6, y0 + 12, pw - 34, 10)     # your new headline
        self.pen(lx + pw - 22, y0 + 5)
        fold_line(c, lx, y0 + h, lx + pw, y0 + h, lw=1.1, dash=(3.6, 2.6))
        text(c, lx + pw - 5, y0 + h + 3.5, "FOLD BACK", LABEL, ls, RED, 0.4, anchor="right")
        # between the panels
        gx0, gx1 = lx + pw + 6, rx - 6.5 - 6
        mid = (gx0 + gx1) / 2
        arrow(c, gx0, y0 + 21, gx1, y0 + 21, color=RED, lw=1.3, head=5.5)
        text(c, mid, y0 + 28, lbl, LABEL, ls, RED, 0.2, anchor="centre")
        hand.stroke(c, [(gx0 + 1, y0 + h + 12), (mid - 9, y0 + sh + 9), (mid + 15, y0 + sh + 6),
                        (gx1 - 4, y0 + h + 6)], RED, 1.3, seed=41)
        hand.hand_head(c, gx1 - 3.5, y0 + h + 1.5, -math.pi / 2 + 0.45, RED, 6)
        # right panel: after writing, Round 1 is folded back. Round 2 is the only
        # strip face up, ready to pass; Round 1 shows as a grey sliver behind it.
        text(c, rx, y0 + sh + 11, "Fold, then pass", LABEL, self.CS, NAVY, 0.5)
        s_bot, s_top, off = y0 + 3, y0 + 3 + h, 6.5
        c.setFillColor(LIGHT)
        c.rect(rx - off, s_bot + off, pw, h, stroke=0, fill=1)     # Round 1, folded behind
        c.setStrokeColor(NAVY)
        c.setLineWidth(1.0)
        c.setFillColor(WHITE)
        c.rect(rx, s_bot, pw, h, stroke=1, fill=1)
        self.strip(rx, s_bot, pw, h, "ROUND 2")
        mark(c, "scribble", rx + 6, s_bot + 12, pw - 12, 10)  # your headline, face up
        lab_y = s_top + off + 22                              # upper line of the label
        text(c, rx + 10, lab_y, "hidden until", LABEL_SB, ls, GREY, 0.1)
        text(c, rx + 10, lab_y - 11.5, "the final reveal", LABEL_SB, ls, GREY, 0.1)
        c.setStrokeColor(GREY)
        c.setLineWidth(0.7)
        c.line(rx + 7, lab_y - 8, rx - off + 3, s_top + off + 1)          # leader to the sliver


# ---------------------------------------------------------------- timeline

class Timeline(Flowable):
    SIZE, LEAD, NUM = 10.6, 14.6, 16
    STEPS = [
        [("Britain", "hl"), ("transported convicts to Australia.", "plain")],
        [("Britain", "hl"), ("claimed to have transported them.", "plain")],
        [("Britain", "hl"), ("invented", "plain"), ("Australia", "hl"),
         ("to hide what happened.", "plain")],
        [("Australia", "hl"), ("does not exist, and visitors meet paid actors.", "plain")],
    ]
    INDENT = 24

    def __init__(self, gap=14):
        super().__init__()
        self.GAP = gap

    def _tokens(self, spec):
        out = []
        for t, kind in spec:
            out += [(w, kind) for w in t.split(" ") if w]
        return out

    def _wrap(self, toks, iw):
        lines, cur, cw = [], [], 0.0
        for w, kind in toks:
            f = SERIF_B if kind == "hl" else SERIF
            ww = width(w, f, self.SIZE)
            add = ww + (width(" ", SERIF, self.SIZE) if cur else 0)
            if cur and cw + add > iw:
                lines.append(cur)
                cur, cw = [(w, kind)], ww
            else:
                cur.append((w, kind))
                cw += add
        if cur:
            lines.append(cur)
        return lines

    def wrap(self, aw, ah):
        self.aw = aw
        self.wrapped = [self._wrap(self._tokens(s), aw - self.INDENT) for s in self.STEPS]
        self.h = sum(len(l) * self.LEAD for l in self.wrapped) + self.GAP * 3 + 2
        return aw, self.h

    def draw(self):
        c = self.canv
        y = self.h
        tops = []
        sp = width(" ", SERIF, self.SIZE)
        for i, lines in enumerate(self.wrapped):
            base = y - self.SIZE - 1
            nb = base - 2                                   # numeral baseline
            text(c, 4, nb, str(i + 1), "Anton-Regular", self.NUM, RED)
            tops.append((nb, base - (len(lines) - 1) * self.LEAD))
            for line in lines:
                x = self.INDENT
                for j, (w, kind) in enumerate(line):
                    if j:
                        x += sp
                    f, col = (SERIF_B, RED) if kind == "hl" else (SERIF, NAVY)
                    x += text(c, x, base, w, f, self.SIZE, col)
                base -= self.LEAD
            y -= len(lines) * self.LEAD + self.GAP
        # short connector between consecutive numerals, touching neither
        cap = self.NUM * 0.86
        cx = 4 + width("1", "Anton-Regular", self.NUM) / 2
        for (a, a_last), (b, _) in zip(tops, tops[1:]):
            y_from = a - 2.5
            y_to = b + cap + 2.5
            if y_from - y_to > 4:
                arrow(c, cx, y_from, cx, y_to, color=NAVY, lw=0.8, head=3.2)


# ---------------------------------------------------------------- in brief

class Rule(Flowable):
    def __init__(self, lw=0.9, color=NAVY):
        super().__init__()
        self.lw, self.color = lw, color

    def wrap(self, aw, ah):
        self.aw = aw
        return aw, 4

    def draw(self):
        self.canv.setStrokeColor(self.color)
        self.canv.setLineWidth(self.lw)
        self.canv.line(0, 2, self.aw, 2)


class InBrief(Flowable):
    """A TRUE STORY as a newspaper 'in brief' item between two rules."""

    def __init__(self):
        super().__init__()
        self.para = Paragraph("In 1932 the army sent a major, two soldiers, two Lewis guns and "
                              "10,000 rounds to Western Australia to cull rampant emus. The "
                              "major compared the emus to tanks and retreated.",
                              ParagraphStyle("ib", parent=BODY, spaceAfter=0))
        self.spaceBefore = 8

    def wrap(self, aw, ah):
        self.aw = aw
        _, self.ph = self.para.wrap(aw, ah)
        self.h = self.ph + 30.5
        return aw, self.h

    def draw(self):
        c = self.canv
        c.setStrokeColor(NAVY)
        c.setLineWidth(0.9)
        c.line(0, self.h, self.aw, self.h)
        c.line(0, 0, self.aw, 0)
        text(c, 0, self.h - 14.5, "A TRUE STORY", LABEL, 9.5, RED, 1.3)
        self.para.drawOn(c, 0, 6.5)


# ---------------------------------------------------------------- story

def story():
    p1_left = [
        Kicker("SET UP"),
        P("1. Print one play sheet page per two players at actual size (100%, not \u201cfit to "
          "page\u201d). Trim any margin at the top and right to the grey lines. Cut each page in "
          "half. Then cut each solid red line in to its stop mark."),
        P("Tip: stack pages and cut them together. A guillotine does the halves; sharp "
          "scissors take a few vote strips at once.",
          ParagraphStyle("tip", parent=BODY, fontName=SERIF_I, fontSize=8.6, leading=12.2,
                         leftIndent=width("1. ", SERIF, 9.6))),
        P("2. Give each player one half-sheet and pen. Choose a scorekeeper and give them the "
          "score sheet."),
        P("3. Sit in a circle and choose unique two-letter initials. Pass left throughout the game."),
        Kicker("ROUND 1: PLANT A TRUTH"),
        P("Write your initials beside Round 1. Write a headline you believe is true, "
          "tailored to grab the attention of the people at your table. When everyone is ready, pass left."),
        P("Stuck? Use that trivia category you ace. That weird history fact from your holiday. "
          "Your nan's longevity life hack. Or what's really in a sausage roll."),
        InBrief(),
    ]
    p1_right = [
        Kicker("HOW EACH ROUND WORKS"),
        P(f"{lab('VOTE.')} Read each headline as it reaches you. Decide immediately: put your "
          "initials in the rightmost open space to vote for it, or X to reject it. Fold your mark "
          "behind the sheet and pass left. Keep passing until every sheet is back with its writer.",
          ParagraphStyle("v", parent=BODY, spaceAfter=4)),
        VoteStrip(),
        P("Vote for exactly one sheet each round (two different sheets at 6-8 players) and reject "
          "the rest. If the sheets left equal the votes you still hold, you must vote for each of "
          "them. You never vote on the version you wrote. A marked vote cannot change. Table "
          "talk is allowed, but do not reveal a headline before it is read. Keep sheets flat and "
          "never look at the back.",
          ParagraphStyle("v2", parent=BODY, spaceBefore=8)),
        P(f"{lab('RETURN.')} When the sheet you wrote comes home, open only this round's votes "
          "and check your count. The table quickly works out which headlines did well, then who got "
          "the most votes, then who voted for the winning headline/s."),
        P(f"{lab('SCORE.')} The headline with the most votes wins; equal-top headlines all "
          "win. The scorekeeper gives each winning writer 2. Each winning writer then reads out the "
          "initials in their vote strip, and the scorekeeper gives each of those players 1."),
    ]
    p2_left = [
        Kicker("WRITE THE NEXT VERSION"),
        P("After Rounds 1-3, pass each sheet left. Write your initials and new version in the "
          "next round:"),
        *rewrite_entries(),
        P("If your version changes the claim, it is a TWIST and must meet the TWIST constraint. "
          "Check your version, then fold the old section behind the sheet. It stays hidden "
          "until the final reveal.", ParagraphStyle("c", parent=BODY, spaceAfter=8)),
        FoldPanels(),
        P("Only votes have the power to uphold the rewrite rules.",
          ParagraphStyle("o", parent=BODY_B, fontSize=10.5, leading=14.5, spaceBefore=10,
                         spaceAfter=3)),
        P("There is no referee. If a TWIST breaks the rules, the table only cares through how "
          "it votes."),
    ]
    p2_right = [
        Kicker("AFTER ROUND 4"),
        P("Score Round 4. Pass sheets left until each returns to its Round 1 writer. Each "
          "Round 1 writer reads the original headline and the final headline aloud, then lays "
          "the sheet open so everyone can see the steps in between. Add the scores. Highest "
          "total wins; tied players share the win."),
    ]
    return p1_left, p1_right, p2_left, p2_right


REAL_GAME_CAPTION = "A real playtest game."
# round, writer initials, headline (as the players wrote them), votes, crosses
REAL_GAME_TRANSCRIPT = [
    (1, "ST", "Taking a selfie with a dugite is a bad idea.", 2, 1),
    (2, "CC", "Taking a selfie with boxer mid fight is a bad idea.", 1, 2),
    (3, "SB", "Boxer has bad idea midfight and kisses opponent! Now they share a baby.", 3, 0),
    (4, "JD", "Boxer misunderstands Glasgow kiss. Head butted while going for smooch.", 0, 3),
]


class RealGame(Flowable):
    """FROM A REAL GAME: a scan of a played sheet beside a one-line caption.
    Fills whatever height its frame gives it."""
    HEAD = 28          # rule + kicker above the image

    def wrap(self, aw, ah):
        self.aw, self.ah = aw, ah - 1
        return aw, self.ah

    def draw(self):
        c = self.canv
        w, h = self.aw, self.ah
        c.setStrokeColor(NAVY)
        c.setLineWidth(0.9)
        c.line(0, h - 1, w, h - 1)
        kicker(c, 0, h - 20, "FROM A REAL GAME", 10, RED, 1.3, rule=2.0)
        ih = h - self.HEAD
        path = hand.photo("real_game")
        if path:
            img = ImageReader(path)
            pw_, ph_ = img.getSize()
            iw = ih * pw_ / ph_
            c.drawImage(img, 0, 0, iw, ih)
        else:
            iw = ih * 1.414                    # half-sheet, A5 landscape
            c.setFillColor(colors.HexColor("#eceef1"))
            c.rect(0, 0, iw, ih, stroke=0, fill=1)
            text(c, iw / 2, ih / 2 - 3, "Scan of a played sheet goes here", LABEL_SB, 9, GREY,
                 0.2, anchor="centre")
        c.setStrokeColor(GREY)
        c.setLineWidth(0.6)
        c.rect(0, 0, iw, ih, stroke=1, fill=0)
        if path:       # the sheet in the photo carries older instructions
            text(c, iw, h - 20, "Early prototype sheet", LABEL_SB, 8, GREY, 0.1, anchor="right")
        cx = iw + 16
        cw = w - cx
        cap = P(REAL_GAME_CAPTION, ParagraphStyle("cap", parent=BODY, fontName=SERIF_I,
                                                  spaceAfter=0))
        _, chh = cap.wrap(cw, ih)
        y = ih - chh
        cap.drawOn(c, cx, y)
        y -= 6
        lab_w = max(width(f"{r} \u00b7 {i}", LABEL, 10.2, 0) for r, i, *_ in REAL_GAME_TRANSCRIPT) + 8
        st = ParagraphStyle("tr", parent=BODY, fontSize=9.2, leading=12.8, spaceAfter=0)
        cnt_w = 58
        for r, i, t, v, xs in REAL_GAME_TRANSCRIPT:
            para = P(t, st)
            _, ph = para.wrap(cw - lab_w - cnt_w, ih)
            y -= ph
            para.drawOn(c, cx + lab_w, y)
            base = y + ph - st.fontSize * 0.93 + 0.5
            x = cx + text(c, cx, base, str(r), LABEL, 10.2, RED, 0) + 0
            x += text(c, x, base, " \u00b7 ", LABEL, 10.2, RED, 0)
            text(c, x, base, i, LABEL, 10.2, NAVY, 0)
            rx_ = cx + cw
            xw = text(c, rx_, base, f"{xs} X", LABEL, 10.2, GREY, 0, anchor="right")
            win = v == max(row[3] for row in REAL_GAME_TRANSCRIPT)   # most votes wins
            text(c, rx_ - xw - 8, base, f"{v} {'vote' if v == 1 else 'votes'}", LABEL, 10.2,
                 RED if win else NAVY, 0, anchor="right")
            y -= 4.5
        self.need = ih - y


def feature(gap):
    """HOW AUSTRALIA DISAPPEARED, under AFTER ROUND 4 in the right column."""
    return [
        Kicker("HOW AUSTRALIA DISAPPEARED"),
        P("The title comes from Shelley Floryd's 2017 Facebook satire. Here is one way its "
          "claim could change over four rounds:", ParagraphStyle("f", parent=BODY, fontSize=10.5,
                                                                 leading=15, spaceAfter=12)),
        Timeline(gap),
    ]


def build(path, report=False):
    p1l, p1r, p2l, p2r = story()
    top1 = LAYOUT["cols_top"]
    f1 = [Frame(x, COL_BOTTOM, COL_W, top1 - COL_BOTTOM, 0, 0, 0, 0, id=f"a{i}")
          for i, x in enumerate((LEFT_X, RIGHT_X))]
    def col_h(col):
        return sum(f.wrap(COL_W, 1000)[1] + f.getSpaceBefore() + f.getSpaceAfter() for f in col)

    gap = 15
    p2r = p2r + feature(gap)
    # columns as tall as their content; FROM A REAL GAME fills the rest
    split = P2_TOP - max(col_h(p2l), col_h(p2r))
    panel_top = split - 8
    f2 = [Frame(x, split, COL_W, P2_TOP - split, 0, 0, 0, 0, id=f"b{i}")
          for i, x in enumerate((LEFT_X, RIGHT_X))]
    f2.append(Frame(LEFT_X, COL_BOTTOM, CONTENT_W, panel_top - COL_BOTTOM, 0, 0, 0, 0, id="b2"))
    if report:
        print(f"p2 left {col_h(p2l):.1f}, right {col_h(p2r):.1f}; panel {panel_top - COL_BOTTOM:.1f} tall")
    if report:
        for name, col, room in (("p1 left", p1l, top1 - COL_BOTTOM), ("p1 right", p1r, top1 - COL_BOTTOM),
                                ("p2 left", p2l, P2_TOP - COL_BOTTOM), ("p2 right", p2r, P2_TOP - COL_BOTTOM)):
            tot = sum(f.wrap(COL_W, 1000)[1] + f.getSpaceBefore() + f.getSpaceAfter() for f in col)
            print(f"{name}: {tot:.1f} of {room:.1f}")
    doc = BaseDocTemplate(path, pagesize=A4, title="Australia Doesn't Exist - Rulebook",
                          author="Shaun Bartlett")
    doc.addPageTemplates([PageTemplate("p1", frames=f1, onPage=page1),
                          PageTemplate("p2", frames=f2, onPage=page2)])
    doc.build(p1l + [FrameBreak()] + p1r + [NextPageTemplate("p2"), FrameBreak()]
              + p2l + [FrameBreak()] + p2r + [FrameBreak(), RealGame()])
    return doc.page


if __name__ == "__main__":
    args = sys.argv[1:]
    if "--by-hand" in args:        # leave the handwritten marks off, to write on the print
        args.remove("--by-hand")
        hand.LEAVE_OFF = hand.BY_HAND
        args = args or ["AustraliaDoesntExist_Rulebook30_WriteOn.pdf"]
    pages = build(args[0] if args else "AustraliaDoesntExist_Rulebook30.pdf",
                  report=True)
    print("pages:", pages)
    print("hand marks:", ", ".join(f"{k}={v}" for k, v in sorted(hand.USED.items())))
