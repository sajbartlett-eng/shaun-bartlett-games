"""Score Sheet: A4."""
import sys

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

from common import (ANTON, GREY, LABEL, LABEL_SB, LIGHT, NAVY, RED, SERIF,
                    SERIF_B, SERIF_I, kicker, map_logo, text)

W, H = A4
BOX_X = 110  # headline boxes start here, right of the round kickers


def build(path):
    c = canvas.Canvas(path, pagesize=A4)
    c.setTitle("Australia Doesn't Exist - Score Sheet")
    c.setAuthor("Shaun Bartlett")

    # masthead with the double newspaper rule
    text(c, 39, 784, "AUSTRALIA DOESN'T EXIST", ANTON, 34, NAVY, 0.6)
    c.setStrokeColor(NAVY)
    c.setLineWidth(2.6)
    c.line(39, 775, 470, 775)
    c.setLineWidth(0.6)
    c.line(39, 771.2, 470, 771.2)
    map_logo(c, 487, 742, 68)

    text(c, 39, 761, "ONE GAME  ·  4 ROUNDS  ·  4-8 PLAYERS", LABEL_SB, 8.5, GREY, 1.0)
    text(c, 39, 748, "Each winning headline: current writer +2; each player who voted for it +1.",
         SERIF, 9.2)
    text(c, 39, 736, "Equal-top headlines all win. Record points after every round.", SERIF, 9.2)
    text(c, 39, 724, "6-8 players: each player votes for two different sheets per round.", SERIF_B, 9.2)

    # player table
    for x, label in [(39, "PLAYER"), (315, "R1"), (365, "R2"), (415, "R3"), (465, "R4"), (522, "TOTAL")]:
        text(c, x, 705, label, LABEL, 8.5, NAVY, 0.8)
    c.setStrokeColor(NAVY)
    c.setLineWidth(1)
    c.line(39, 700, 557, 700)
    c.setStrokeColor(LIGHT)
    c.setLineWidth(0.8)
    for r in range(8):
        top = 700 - 29 * r
        bot = top - 29
        c.line(39, bot, 557, bot)
        for x in (305, 355, 405, 455, 509):
            c.line(x, bot, x, top)

    # check row: each round's votes counted, part of scoring
    row_top, row_bot = 700 - 29 * 8, 700 - 29 * 9
    c.setStrokeColor(NAVY)
    c.setLineWidth(1.5)
    c.line(39, row_top, 557, row_top)            # heavier rule: this is a check row, not a player
    text(c, 39, row_bot + 11, "VOTES COUNTED", LABEL, 8.5, NAVY, 0.8)
    c.setStrokeColor(LIGHT)
    c.setLineWidth(0.8)
    c.line(39, row_bot, 509, row_bot)             # TOTAL cell stays blank, no border
    for x in (305, 355, 405, 455, 509):
        c.line(x, row_bot, x, row_top)
    text(c, 39, row_bot - 11, "Each round's votes counted should equal the number of players "
         "(x2 at 6-8).", LABEL_SB, 7.4, GREY, 0.2)

    w_ = text(c, 39, 404, "WINNING HEADLINES OR WRITERS", LABEL, 10, NAVY, 1.2)
    text(c, 39 + w_ + 8, 404, "OPTIONAL", LABEL_SB, 8.5, RED, 1.2)
    text(c, 39, 389, "A record for your group, not part of the score. Use initials when several "
         "headlines tie.", SERIF_I, 8.2, GREY)

    first_top, last_bot = 376, 100                  # boxes share this span evenly
    pitch = (first_top - last_bot + 15) / 4
    box_h = pitch - 15
    for k in range(4):
        top = first_top - pitch * k
        bot = top - box_h
        kicker(c, 39, top - 6, f"ROUND {k + 1}", 9, RED, 1.0, rule=1.5)
        c.setStrokeColor(LIGHT)
        c.setLineWidth(1)
        c.roundRect(BOX_X, bot, 557 - BOX_X, top - bot, 3, stroke=1, fill=0)
        c.setLineWidth(0.8)
        c.line(BOX_X + 10, bot + 36, 547, bot + 36)
        c.line(BOX_X + 10, bot + 11, 547, bot + 11)

    text(c, 39, 74, "OVERALL WINNER(S)", LABEL, 9.5, NAVY, 1.0)
    c.setStrokeColor(NAVY)
    c.setLineWidth(1)
    c.line(188, 72, 557, 72)
    c.setStrokeColor(LIGHT)
    c.line(39, 51, 557, 51)
    text(c, 39, 37, "© 2026 Shaun Bartlett. All rights reserved.", LABEL_SB, 7.4, GREY, 0.3)
    c.showPage()
    c.save()


if __name__ == "__main__":
    build(sys.argv[1] if len(sys.argv) > 1 else "AustraliaDoesntExist_ScoreSheet11.pdf")
