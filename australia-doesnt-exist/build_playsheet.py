"""Fold Play Sheet: A4 page holding two identical half-sheets."""
import sys

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

from common import (ANTON, GREY, LABEL, LABEL_SB, LIGHT, NAVY, RED, SERIF,
                    SERIF_I, cut_line, fold_line, map_logo, round_label,
                    scissors, stop_mark, text, width, WHITE)

W, H = A4
HALF = 420.9449
CUT_STOP_X = 451  # where each vote-panel cut ends and the fold line begins
SLOT_W = (W - CUT_STOP_X) / 7  # equal vote spaces; space 1 ends at the sheet edge
FOOTER_H = 75.94488
SECTION_H = (HALF - FOOTER_H) / 4  # equal round sections so old versions fold flat

M = 14.17                      # 5mm: home printers cannot print closer to the edge
VOTE_R = W - M                 # printed vote lines stop here; slot 1 still runs to the paper edge

FOOTER = [
    ("REWRITE", "Read the visible version. Write yours below it (KEEP / BETTER / TWIST), then fold the old one behind."),
    ("VOTE", "Cut each solid red line from the right edge in to its stop mark. "
             "Vote for one sheet per round (two at 6-8). No take-backs."),
    ("TWIST", "Keep two elements, one exact noun. Only votes uphold the rules."),
    ("SCORE", "Most votes wins; tied tops all win. Writer +2, each voter +1."),
    ("RETURN", "R1-3: count, score, pass left. R4: count, score, pass left to the Round 1 writer, who reads first and last."),
]


def round_section(c, y0, k):
    top = y0 + HALF - SECTION_H * (k - 1)
    b = top - (SECTION_H - 64)  # section bottom sits at b - 64
    hb = b - 5      # header row sits 5pt lower so Round 1 clears the page-top margin
    round_label(c, 17, hb, k, 11)
    text(c, 95, hb, "Writer initials: ______", LABEL_SB, 8.5, NAVY, 0.3)
    if k == 1:
        text(c, 184, hb, "Write a headline you believe is true.", SERIF_I, 8.8)
    else:
        # one line, so the space above the first writing line stays clear
        pw = text(c, 184, hb, "Write the next version.", SERIF_I, 8.8)
        text(c, 184 + pw + 6, hb, "Keep, improve, or twist the visible headline.", SERIF_I, 7.3, GREY)

    c.setStrokeColor(LIGHT)
    c.setLineWidth(0.5)
    c.line(17, b - 30, 445, b - 30)
    c.line(17, b - 48, 445, b - 48)

    if k < 4:       # Round 4 is never folded back
        text(c, 17, b - 59, "FOLD BACK", LABEL, 7.5, RED, 0.6)
        text(c, 105, b - 59, "NEXT WRITER: KEEP, BETTER OR TWIST. THEN FOLD THIS BEHIND.",
             LABEL, 7.5, NAVY, 0.4)

    # vote panel
    text(c, 455, b + 1, "VOTES", LABEL, 9, NAVY, 1.0)
    text(c, 455, b - 12, "Initials = vote; X = reject.", LABEL_SB, 7.2, GREY, 0.2)
    text(c, 455, b - 23, "Rightmost open space; fold to hide.", LABEL_SB, 7.2, GREY, 0.2)
    for i in range(7):
        x = CUT_STOP_X + SLOT_W * i
        c.setStrokeColor(LIGHT)
        c.setLineWidth(0.5)
        c.line(x + 3, b - 41, x + SLOT_W - 3, b - 41)
        if i == 6:      # slot 1: number just right of its fold line, clear of the margin
            text(c, x + 3, b - 54, str(7 - i), LABEL_SB, 7.2, GREY)
        else:
            text(c, x + SLOT_W / 2, b - 54, str(7 - i), LABEL_SB, 7.2, GREY, anchor="centre")
        if i:
            # fold line between vote spaces: dashed, every space equal width
            # (kept below the panel text; a tick at the top edge lines the fold up)
            fold_line(c, x, b - 64, x, b - 32, lw=0.6, dash=(2.2, 1.6))
            fold_line(c, x, top - 5, x, top, lw=0.6, dash=(2.2, 1.6))

    # section boundary: dashed fold across the writing area,
    # solid cut under the vote panel from the right edge to the stop mark
    y = b - 64
    fold_line(c, 0, y, CUT_STOP_X, y, lw=0.5, dash=(3, 3))
    cut_line(c, CUT_STOP_X, W, y)
    stop_mark(c, CUT_STOP_X, y)
    scissors(c, VOTE_R - 4.4, y, size=7.5, direction=-1)


def footer(c, y0):
    text(c, 17, y0 + 60, "AUSTRALIA DOESN'T EXIST", ANTON, 13.5, NAVY, 0.5)
    c.setStrokeColor(NAVY)
    c.setLineWidth(0.6)
    c.line(17, y0 + 55.5, 520, y0 + 55.5)
    map_logo(c, VOTE_R - 46 * 1.06, y0 + 17, 46)
    for i, (label, line) in enumerate(FOOTER):
        y = y0 + 48 - 8 * i          # lines kept above the bottom margin
        text(c, 17, y, label, LABEL, 7.3, RED, 0.6)
        text(c, 60, y, line, SERIF, 7.4, NAVY)


def half(c, y0):
    for k in range(1, 5):
        round_section(c, y0, k)
    footer(c, y0)


def build(path):
    c = canvas.Canvas(path, pagesize=A4)
    c.setTitle("Australia Doesn't Exist - Fold Play Sheet")
    c.setAuthor("Shaun Bartlett")
    half(c, HALF)
    half(c, 0)
    # cut the page in half: solid cut line right across
    # grey, so red solid only ever means a vote cut
    cut_line(c, 0, W, HALF, color=GREY)
    scissors(c, M + 4.8, HALF, size=7.5, direction=1, color=GREY)
    scissors(c, W - M - 4.8, HALF, size=7.5, direction=-1, color=GREY)
    lw_ = width("CUT IN HALF", LABEL, 7.4, 1.4)
    c.setFillColor(WHITE)
    c.rect(W / 2 - lw_ / 2 - 6, HALF - 5.5, lw_ + 12, 11, stroke=0, fill=1)
    text(c, W / 2, HALF - 2.6, "CUT IN HALF", LABEL, 7.4, GREY, 1.4, anchor="centre")
    # trim lines on the true page edge: at 100% they fall off the paper; if a
    # printer shrinks the page to add margins, trimming to them squares it up
    c.setStrokeColor(GREY)
    c.setLineWidth(0.6)
    c.setDash()
    c.line(0, H - 0.3, W, H - 0.3)
    c.line(W - 0.3, 0, W - 0.3, H)
    c.showPage()
    c.save()


if __name__ == "__main__":
    build(sys.argv[1] if len(sys.argv) > 1 else "AustraliaDoesntExist_FoldPlaySheet16.pdf")
