"""Score Sheet: A4."""
import sys

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

from common import BOLD, GREY, NAVY, RED, REG, RULE, logo, text

W, H = A4
BOX_X = 150  # rounded answer boxes start here, leaving room for the Backs check


def build(path):
    c = canvas.Canvas(path, pagesize=A4)
    c.setTitle("Australia Doesn't Exist - Score Sheet")
    c.setAuthor("Shaun Bartlett")

    text(c, 39, 790, "AUSTRALIA DOESN'T EXIST", BOLD, 18)
    logo(c, 483, 735, 73)
    text(c, 39, 766, "One game  |  4 rounds  |  up to 8 players", BOLD, 9, GREY)
    text(c, 39, 748, "Each winning statement: current writer +2; each winning backer +1.", REG, 8.9)
    text(c, 39, 736, "Equal-top statements all win. Record points after every round.", REG, 8.9)
    text(c, 39, 724, "6-8 players: each player Backs two different sheets per round.", BOLD, 8.9)

    # player table
    for x, label in [(39, "PLAYER"), (315, "R1"), (365, "R2"), (415, "R3"), (465, "R4"), (522, "TOTAL")]:
        text(c, x, 708, label, BOLD, 8)
    c.setStrokeColor(NAVY)
    c.setLineWidth(1)
    c.line(39, 700, 557, 700)
    c.setStrokeColor(RULE)
    for r in range(8):
        top = 700 - 29 * r
        bot = top - 29
        c.line(39, bot, 557, bot)
        for x in (305, 355, 405, 455, 509):
            c.line(x, bot, x, top)

    text(c, 39, 443, "WINNING STATEMENTS OR WRITERS", BOLD, 9.2)
    text(c, 39, 428, "Use initials when several statements tie. Record exact points in the table above.",
         REG, 7.6, GREY)

    for k in range(4):
        top = 413 - 82 * k
        bot = top - 67
        text(c, 39, top - 5, f"ROUND {k + 1}", BOLD, 8.5, RED)
        # round-total check
        text(c, 39, top - 22, "Backs counted: ____", REG, 6.8, NAVY)
        text(c, 39, top - 33, "should equal players ____", REG, 6.8, NAVY)
        text(c, 39, top - 43, "(x2 at 6-8)", REG, 6.8, GREY)
        c.setStrokeColor(RULE)
        c.setLineWidth(1)
        c.roundRect(BOX_X, bot, 557 - BOX_X, top - bot, 4, stroke=1, fill=0)
        c.line(BOX_X + 10, bot + 36, 547, bot + 36)
        c.line(BOX_X + 10, bot + 11, 547, bot + 11)

    text(c, 39, 74, "OVERALL WINNER(S)", BOLD, 8.5)
    c.setStrokeColor(NAVY)
    c.line(188, 72, 557, 72)
    c.setStrokeColor(RULE)
    c.line(39, 51, 557, 51)
    text(c, 39, 36, "© 2026 Shaun Bartlett. All rights reserved.", REG, 7.2, GREY)
    c.showPage()
    c.save()


if __name__ == "__main__":
    build(sys.argv[1] if len(sys.argv) > 1 else "AustraliaDoesntExist_ScoreSheet6.pdf")
