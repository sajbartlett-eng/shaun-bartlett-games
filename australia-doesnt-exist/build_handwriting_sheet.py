"""Handwriting sheet: one A4 page of boxes to write the rulebook's hand marks in.

Print, fill in with a black pen, photograph, then run import_handwriting.py on
the photo. Corner markers let the importer square up a phone photo at any
angle or print scale. Guides are pale so the importer can drop them."""
import sys

import cv2
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import simpleSplit
from reportlab.pdfgen import canvas

from common import (ANTON, GREY, LABEL, LABEL_SB, MAP, NAVY, RED, SERIF, SERIF_I, WHITE, text)
from hand import STAND_INS

W, H = A4
GUIDE = colors.HexColor("#c9e4f2")
MARK_SIZE, MARK_IN = 34, 24           # corner markers: side, and inset from the page edge
DICT = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)

# id -> lower-left corner of the marker (0 top left, then clockwise)
MARKERS = {0: (MARK_IN, H - MARK_IN - MARK_SIZE), 1: (W - MARK_IN - MARK_SIZE, H - MARK_IN - MARK_SIZE),
           2: (W - MARK_IN - MARK_SIZE, MARK_IN), 3: (MARK_IN, MARK_IN)}

# key: (x, y, w, h, what to do). Boxes are about twice the printed size.
MAP_AT = (10, 23.5, 115)               # map guide inside its box: x, y, size
BOXES = {
    "never_said_it": (40, 680, 300, 28, "Write: never said it."),
    "swift_did": (40, 635, 300, 28, "Write: Swift did, sort of, in 1710."),
    "not_taylor": (40, 591, 300, 28, "Write: (Jonathan, not Taylor!)"),
    "strike": (372, 680, 183, 28, "Cross this out"),
    "ab": (372, 591, 52, 48, "Write AB"),
    "x": (437, 591, 52, 48, "Write X"),
    "underline": (503, 591, 52, 48, "Underline"),
    "exact_noun": (40, 524, 118, 32, "Write: exact noun"),
    "one_more": (172, 524, 118, 32, "Write: + one more"),
    "next_round": (304, 524, 118, 32, "Write: next round"),
    "circle": (437, 516, 118, 40, "Circle this word"),
    "fold_it_back": (40, 388, 200, 104, "Write: fold it back, and draw the arrow"),
    "fills_right_to_left": (260, 440, 295, 52, "Write: fills right to left, and draw the arrow"),
    "round_the_table": (260, 388, 295, 36, "Write: round the table, and draw the arrow"),
    "arrow_return": (40, 324, 515, 32, "Draw over this arrow, leaving the gap in the middle"),
    "arrow_short": (40, 242, 84, 50, "Draw over this"),
    "scribble": (140, 242, 240, 50, "Any quick scrawl, like a line of writing"),
    "map_slash": (420, 130, 135, 162, "Cross out Australia, your way"),
}


def guides(c, key, x, y, w, h):
    """Pale things to draw over or write on."""
    c.saveState()
    c.translate(x, y)
    if key == "strike":
        text(c, w / 2, 7, "MARK TWAIN", LABEL_SB, 19, GUIDE, 2.8, anchor="centre")
    elif key == "circle":
        text(c, w / 2, 14, "emus", SERIF_I, 18, GUIDE, anchor="centre")
    elif key == "underline":
        text(c, w / 2, 20, "army", SERIF_I, 18, GUIDE, anchor="centre")
    elif key == "fold_it_back":
        c.translate(16, 6)
        STAND_INS[key](c, 160, 84, GUIDE, size=23)
    elif key == "fills_right_to_left":
        c.translate(50, 4)
        STAND_INS[key](c, 195, 41, GUIDE, size=22)
    elif key == "round_the_table":
        c.translate(30, 5)
        STAND_INS[key](c, 225, 26, GUIDE, size=23)
    elif key == "arrow_return":
        c.translate(6, 3)
        STAND_INS[key](c, w - 12, h - 6, GUIDE, gap=((w - 12) / 2 - 28, (w - 12) / 2 + 28))
    elif key == "arrow_short":
        c.translate(20, 14)
        STAND_INS[key](c, 44, 20, GUIDE)
    elif key == "map_slash":
        c.drawImage(MAP, MAP_AT[0], MAP_AT[1], MAP_AT[2], MAP_AT[2], mask="auto")
        c.setFillColor(WHITE)
        c.setFillAlpha(0.84)
        c.rect(2, 2, w - 4, h - 4, stroke=0, fill=1)
    c.restoreState()


def marker(c, mid, x, y):
    cells = 6
    img = cv2.aruco.generateImageMarker(DICT, mid, cells)
    s = MARK_SIZE / cells
    c.setFillColor(colors.black)
    c.rect(x, y, MARK_SIZE, MARK_SIZE, stroke=0, fill=1)
    c.setFillColor(WHITE)
    for r in range(cells):
        for q in range(cells):
            if img[r, q] > 127:
                c.rect(x + q * s, y + MARK_SIZE - (r + 1) * s, s, s, stroke=0, fill=1)


def build(path, fill=None):
    c = canvas.Canvas(path, pagesize=A4)
    c.setTitle("Australia Doesn't Exist - Handwriting Sheet")
    c.setAuthor("Shaun Bartlett")
    for mid, (x, y) in MARKERS.items():
        marker(c, mid, x, y)
    text(c, 76, H - 51, "GET YOUR HANDWRITING IN THE GAME", ANTON, 24, NAVY)
    intro = ("Australia Doesn't Exist is a party game where you rewrite each other's headlines to win "
             "votes. I'm after real handwriting for the rulebook and the best ones will go in the "
             "game. Use a dark pen and write how you normally write. You can go right over the blue "
             "guides because they disappear later. Skip any box you don't want to do.")
    for i, line in enumerate(simpleSplit(intro, SERIF, 9.2, W - 2 * 76)):
        text(c, 76, H - 67 - 12.5 * i, line, SERIF, 9.2, NAVY)
    for key, (x, y, w, h, label) in BOXES.items():
        guides(c, key, x, y, w, h)
        c.setStrokeColor(GUIDE)
        c.setLineWidth(0.9)
        c.setDash()
        c.rect(x, y, w, h, stroke=1, fill=0)
        text(c, x, y + h + 4.5, label, LABEL_SB, 8, NAVY, 0.1)
    text(c, 420, 114, "Cross it, scribble on it or put a", SERIF_I, 8.6, GREY)
    text(c, 420, 103, "big line through it. Thick or thin", SERIF_I, 8.6, GREY)
    text(c, 420, 92, "is fine.", SERIF_I, 8.6, GREY)
    # photo instructions
    text(c, 40, 206, "THEN", LABEL, 10, RED, 1.3)
    for i, s in enumerate((
            "1. Lay the sheet flat in even light, with no shadows.",
            "2. Photograph it from straight above. Get all four corner squares in.",
            "3. Send the photo back to whoever gave you this.")):
        text(c, 40, 188 - 15 * i, s, SERIF, 9.6, NAVY)
    text(c, 40, 120, "Your name", LABEL_SB, 9, NAVY, 0.1)
    c.setStrokeColor(NAVY)
    c.setLineWidth(0.7)
    c.line(86, 118, 300, 118)
    c.rect(40, 88, 11, 11, stroke=1, fill=0)
    text(c, 57, 90, "Yes, you can use my handwriting in the game and credit me by name.",
         SERIF, 9.6, NAVY)
    if fill:
        fill(c)
    c.showPage()
    c.save()


if __name__ == "__main__":
    build(sys.argv[1] if len(sys.argv) > 1 else "AustraliaDoesntExist_HandwritingSheet4.pdf")
