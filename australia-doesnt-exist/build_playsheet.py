"""Fold Play Sheet: A4 page holding two identical half-sheets."""
import sys

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

from common import (BOLD, GREY, NAVY, RED, REG, RULE, cut_line, fold_line,
                    logo, scissors, stop_mark, text)

W, H = A4
HALF = 420.9449
CUT_STOP_X = 451  # where each vote-panel cut ends and the fold line begins
SLOT_W = (W - CUT_STOP_X) / 7  # equal vote spaces; space 1 ends at the sheet edge
FOOTER_H = 75.94488
SECTION_H = (HALF - FOOTER_H) / 4  # equal round sections so old versions fold flat

FOOTER = [
    "REWRITE  KEEP / BETTER / TWIST the visible version, then fold it behind.",
    "VOTE  Cut each solid red line from the right edge in to its stop mark. "
    "Back one sheet per round (two at 6-8). No take-backs.",
    "TWIST  Keep two elements, one exact noun. Only votes uphold the rules.",
    "SCORE  Most Backs wins; tied tops all win. Writer +2, backer +1.",
    "RETURN  R1-3: count, winners read, pass left. R4: count, then read first and last.",
]


def round_section(c, y0, k):
    top = y0 + HALF - SECTION_H * (k - 1)
    b = top - (SECTION_H - 64)  # section bottom sits at b - 64
    text(c, 17, b, f"ROUND {k}", BOLD, 10)
    text(c, 95, b, "Writer initials: ______", REG, 8.1)
    if k == 1:
        text(c, 246, b, "Write a statement you believe is true.", REG, 8)
    else:
        text(c, 246, b, "Write the next version.", REG, 8)
        text(c, 246, b - 13, "Keep, improve, or twist the visible claim.", REG, 6.8, GREY)

    c.setStrokeColor(RULE)
    c.setLineWidth(0.5)
    c.line(17, b - 30, 445, b - 30)
    c.line(17, b - 48, 445, b - 48)

    text(c, 17, b - 59, "FOLD BACK", BOLD, 7.2, RED)
    if k < 4:
        text(c, 105, b - 59, "NEXT WRITER: KEEP, BETTER OR TWIST. THEN FOLD THIS BEHIND.",
             BOLD, 7.2, GREY)

    # vote panel
    text(c, 455, b + 1, "VOTES", BOLD, 8.4)
    text(c, 455, b - 12, "Initials = Back; X = reject.", REG, 6.7, GREY)
    text(c, 455, b - 23, "Rightmost open space; fold to hide.", REG, 6.3, GREY)
    for i in range(7):
        x = CUT_STOP_X + SLOT_W * i
        c.setStrokeColor(RULE)
        c.setLineWidth(0.5)
        c.line(x + 3, b - 41, x + SLOT_W - 3, b - 41)
        c.setFillColor(GREY)
        c.setFont(REG, 6.7)
        c.drawCentredString(x + SLOT_W / 2, b - 54, str(7 - i))
        if i:
            # fold line between vote spaces: dashed, every space equal width
            # (kept below the panel text; a tick at the top edge lines the fold up)
            fold_line(c, x, b - 64, x, b - 32, width=0.6, dash=(2.2, 1.6))
            fold_line(c, x, top - 5, x, top, width=0.6, dash=(2.2, 1.6))

    # section boundary: dashed fold across the writing area,
    # solid cut under the vote panel from the right edge to the stop mark
    y = b - 64
    fold_line(c, 0, y, CUT_STOP_X, y, width=0.5, dash=(3, 3))
    cut_line(c, CUT_STOP_X, W, y)
    stop_mark(c, CUT_STOP_X, y)
    scissors(c, W - 7, y, size=7.5, direction=-1)


def footer(c, y0):
    text(c, 17, y0 + 60, "AUSTRALIA DOESN'T EXIST", BOLD, 9.2)
    logo(c, 535, y0 + 17, 46)
    for i, line in enumerate(FOOTER):
        text(c, 17, y0 + 49 - 10 * i, line, REG, 7.1)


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
    cut_line(c, 0, W, HALF)
    scissors(c, 9, HALF, size=7.5, direction=1)
    c.showPage()
    c.save()


if __name__ == "__main__":
    build(sys.argv[1] if len(sys.argv) > 1 else "AustraliaDoesntExist_FoldPlaySheet6.pdf")
