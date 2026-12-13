"""Rulebook: one A4 page, two columns, with five line-art diagrams."""
import math
import sys

from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.platypus import (BaseDocTemplate, Flowable, Frame, FrameBreak,
                                PageTemplate, Paragraph)

from common import (BOLD, GREY, NAVY, PALE_RED, RED, REG, RULE, WHITE, arrow,
                    arrowhead, cut_line, draw_rich_line, fold_line, logo,
                    scissors, stop_mark, text, tokens_from, wrap_tokens)

W, H = A4
COL_W = 251
LEFT_X, RIGHT_X = 38, 306
COL_TOP = 664          # top of the first flowable in each column
FOOT_RULE = 61         # footer strip rule; DID YOU KNOW? sits under it
COL_BOTTOM = FOOT_RULE + 6

BODY = ParagraphStyle("body", fontName=REG, fontSize=9.1, leading=13, textColor=NAVY, spaceAfter=9)
BODY_B = ParagraphStyle("bodyb", parent=BODY, fontName=BOLD)
HEAD = ParagraphStyle("head", fontName=BOLD, fontSize=10.3, leading=13.8, textColor=NAVY, spaceAfter=4)
SMALL = ParagraphStyle("small", fontName=REG, fontSize=8.5, leading=11.8, textColor=NAVY, spaceAfter=4)
DYK = ParagraphStyle("dyk", fontName=REG, fontSize=8.2, leading=11.2, textColor=NAVY)


def P(t, s=BODY):
    return Paragraph(t, s)


# ------------------------------------------------------------ diagram A

def round_loop(c):
    """Full-width loop of the six round steps."""
    labels = ["WRITE", "PASS LEFT", "VOTE + FOLD", "RETURN HOME", "SCORE", "PASS TO NEXT WRITER"]
    size = 7.2
    pad = 7
    widths = [stringWidth(l, BOLD, size) + 2 * pad for l in labels]
    x0, x1 = LEFT_X, 557
    gap = (x1 - x0 - sum(widths)) / (len(labels) - 1)
    cy, ph = 689, 15
    xs = []
    x = x0
    for l, w in zip(labels, widths):
        xs.append((x, x + w))
        c.setStrokeColor(NAVY)
        c.setLineWidth(0.9)
        c.setFillColor(WHITE)
        c.roundRect(x, cy - ph / 2, w, ph, ph / 2, stroke=1, fill=1)
        text(c, x + pad, cy - 2.6, l, BOLD, size, NAVY)
        x += w + gap
    for i in range(len(xs) - 1):
        arrow(c, xs[i][1] + 3, cy, xs[i + 1][0] - 2.5, cy)

    # small circular arrow on VOTE + FOLD: repeats around the table
    vx = (xs[2][0] + xs[2][1]) / 2
    ccx, ccy, r = vx - 14, cy + ph / 2 + 5.5, 3.8
    c.setStrokeColor(RED)
    c.setLineWidth(0.8)
    c.arc(ccx - r, ccy - r, ccx + r, ccy + r, 60, 290)
    end = math.radians(60 + 290)
    ex, ey = ccx + r * math.cos(end), ccy + r * math.sin(end)
    arrowhead(c, ex + 0.6, ey + 1.6, end + math.pi / 2 + 0.25, 3.0)
    text(c, ccx + r + 4, ccy - 2.3, "repeats around the table", REG, 6.6, RED)

    # return path from the last step back to WRITE
    lx = (xs[-1][0] + xs[-1][1]) / 2
    wx = (xs[0][0] + xs[0][1]) / 2
    by = cy - ph / 2 - 7
    c.setStrokeColor(RED)
    c.setLineWidth(0.8)
    p = c.beginPath()
    p.moveTo(lx, cy - ph / 2 - 1)
    p.lineTo(lx, by + 3)
    p.arcTo(lx - 6, by, lx, by + 6, startAng=0, extent=-90)
    p.lineTo(wx + 3, by)
    p.arcTo(wx, by, wx + 6, by + 6, startAng=270, extent=-90)
    p.lineTo(wx, cy - ph / 2 - 3)
    c.drawPath(p, stroke=1, fill=0)
    arrowhead(c, wx, cy - ph / 2 - 0.8, math.pi / 2, 3.2)
    label = "next round"
    lw = stringWidth(label, REG, 6.6)
    mx = (wx + lx) / 2
    c.setFillColor(WHITE)
    c.rect(mx - lw / 2 - 3, by - 3, lw + 6, 6, stroke=0, fill=1)
    text(c, mx - lw / 2, by - 2.3, label, REG, 6.6, RED)


# ------------------------------------------------------------ diagram B

class VoteStrip(Flowable):
    """Mini copy of the 7-to-1 vote strip."""
    H = 41

    def wrap(self, aw, ah):
        self.aw = aw
        return aw, self.H

    def draw(self):
        c = self.canv
        stop_x = 4                    # cut ends here; the panel stays attached
        step = 18.2                   # every space is the same width
        edge = stop_x + step * 7      # space 1 ends at the sheet edge
        base = 4                      # cut line height
        # sheet edge
        c.setStrokeColor(NAVY)
        c.setLineWidth(0.9)
        c.line(edge, base, edge, base + 32)
        # cut along the bottom: solid, scissors at the sheet edge, stop at left
        cut_line(c, stop_x, edge, base)
        stop_mark(c, stop_x, base, h=7, label=False)
        scissors(c, edge - 4.5, base, size=7, direction=-1)
        for i in range(7):
            x = stop_x + step * i
            c.setStrokeColor(RULE)
            c.setLineWidth(0.5)
            c.line(x + 2, base + 23, x + step - 2, base + 23)
            c.setFillColor(GREY)
            c.setFont(REG, 6.7)
            c.drawCentredString(x + step / 2, base + 10, str(7 - i))
            if i:
                fold_line(c, x, base + 1, x, base + 32, width=0.6, dash=(2.2, 1.6))
        # slot 1 = AB (a Back), slot 2 = X (a reject)
        c.setFillColor(NAVY)
        c.setFont(BOLD, 7.4)
        c.drawCentredString(stop_x + step * 6.5, base + 25, "AB")
        c.drawCentredString(stop_x + step * 5.5, base + 25, "X")
        # fills right to left
        ay = base + 35
        arrow(c, stop_x + step * 6.5, ay, stop_x + step * 3.5, ay, color=NAVY, width=0.7, head=3)
        text(c, stop_x + 1, ay - 2.3, "fills right to left", REG, 6.6, NAVY)
        # fold behind: curved arrow from slot 1 round to the back
        c.setStrokeColor(RED)
        c.setLineWidth(0.8)
        p = c.beginPath()
        p.moveTo(edge - 3, base + 34)
        p.curveTo(edge + 15, base + 38, edge + 17, base + 18, edge + 4, base + 17)
        c.drawPath(p, stroke=1, fill=0)
        arrowhead(c, edge + 1.5, base + 17.2, math.pi + 0.08, 3.0)
        right = edge
        lx = right + 24
        text(c, lx, base + 22, "fold behind", BOLD, 6.8, RED)
        # key
        c.setStrokeColor(RED)
        cut_line(c, lx, lx + 14, base + 9)
        text(c, lx + 18, base + 7, "cut", REG, 6.4, GREY)
        fold_line(c, lx + 36, base + 9, lx + 50, base + 9, width=0.6, dash=(2.2, 1.6))
        text(c, lx + 54, base + 7, "fold", REG, 6.4, GREY)


# ------------------------------------------------------------ diagram C

class FoldSide(Flowable):
    """Side view: previous round's section folded behind the sheet."""
    H = 29

    def wrap(self, aw, ah):
        self.aw = aw
        return aw, self.H

    def draw(self):
        c = self.canv
        top, back = 20, 11
        x_fold = 26
        # current round, face up
        c.setStrokeColor(NAVY)
        c.setLineWidth(1.8)
        c.line(x_fold, top, 150, top)
        # rounds still to come
        c.setStrokeColor(RULE)
        c.line(150, top, 228, top)
        # the fold and the old section behind
        c.setStrokeColor(RED)
        c.setLineWidth(1.8)
        r = (top - back) / 2
        c.arc(x_fold - r, back, x_fold + r, top, 90, 180)
        c.line(x_fold, back, 150, back)  # same length as the face-up section
        text(c, x_fold + 4, top + 5, "this round, face up", BOLD, 6.8, NAVY)
        text(c, 156, top + 5, "rounds to come", REG, 6.4, GREY)
        text(c, x_fold + 4, back - 9.5, "old version hidden behind", BOLD, 6.8, RED)
        text(c, 0, (top + back) / 2 - 2.3, "fold", REG, 6.4, RED)


# ------------------------------------------------------------ diagram D

class Tag(Flowable):
    """A tag shape holding a rewrite option, its rule and an example."""
    PAD_L, PAD_R, PAD_T, PAD_B = 0, 6, 4, 4
    OUT = 11  # outline sits in the column gutter so the rule keeps full line length
    EX_SIZE, EX_LEAD = 7.8, 10.2

    def __init__(self, label, rule, example, annotate=None):
        super().__init__()
        self.para = Paragraph(f"<b>{label}</b> {rule}", ParagraphStyle(
            "t", parent=BODY, spaceAfter=0))
        self.example = example
        self.annotate = annotate
        self.spaceAfter = 3

    def wrap(self, aw, ah):
        self.aw = aw
        iw = aw - self.PAD_L - self.PAD_R
        _, self.ph = self.para.wrap(iw, ah)
        self.lines = wrap_tokens(tokens_from(self.example) if isinstance(self.example, list)
                                 else self.example, self.EX_SIZE, iw)
        self.ann_h = 9 if self.annotate else 0
        self.h = self.PAD_T + self.ph + 3 + self.ann_h + len(self.lines) * self.EX_LEAD + self.PAD_B - 1
        return aw, self.h

    def draw(self):
        c = self.canv
        w, h = self.aw, self.h
        # tag outline with clipped corners and a hole
        c.setStrokeColor(NAVY)
        c.setLineWidth(0.7)
        o = -self.OUT
        p = c.beginPath()
        p.moveTo(o + 6, 0)
        p.lineTo(w, 0)
        p.lineTo(w, h)
        p.lineTo(o + 6, h)
        p.lineTo(o, h - 6)
        p.lineTo(o, 6)
        p.close()
        c.drawPath(p, stroke=1, fill=0)
        c.setFillColor(WHITE)
        c.circle(o + 5, h - 9, 1.6, stroke=1, fill=1)
        self.para.drawOn(c, self.PAD_L, h - self.PAD_T - self.ph)
        y = h - self.PAD_T - self.ph - 3 - self.ann_h - self.EX_SIZE
        positions = {}
        for line in self.lines:
            positions.update(draw_rich_line(c, self.PAD_L, y, line, self.EX_SIZE, GREY))
            y -= self.EX_LEAD
        if self.annotate:
            ly = h - self.PAD_T - self.ph - 3 - self.ann_h + 1.6
            for word, label, col in self.annotate:
                x0, x1 = positions[word]
                c.setStrokeColor(col)
                c.setLineWidth(0.5)
                c.line(x0 + 1, ly - 0.6, x0 + 1, ly - 2.6)
                text(c, x0, ly, label, BOLD if col == RED else REG, 6.0, col)


def tags():
    src = "In 1932, emus defeated the Australian army."
    return [
        P(f'<font size="7.8" color="#535f68">Example source: “{src}”</font>',
          ParagraphStyle("src", parent=SMALL, leading=10.2, spaceAfter=3)),
        Tag("KEEP", "Copy the statement word for word.", [(f"“{src}”", "plain")]),
        Tag("BETTER", "Keep the same claim, expressed more effectively.",
            [("“In 1932, the Australian army declared war on emus and lost.”", "plain")]),
        Tag("TWIST", "Change the claim. You must carry forward two identifiable elements "
                     "from the previous version. One must be a noun copied word for word. "
                     "The other may be a noun, a description, or a connected idea.",
            [("“The", "plain"), ("emus", "hlred"), ("were never fighting the", "plain"),
             ("army", "ul"), (".", "glue"), ("They were guarding something.”", "plain")],
            annotate=[("emus", "noun copied word for word", RED),
                      ("army", "second element", NAVY)]),
    ]


# ------------------------------------------------------------ diagram E

class Timeline(Flowable):
    SIZE, LEAD, GAP, R = 8.5, 11.8, 3.5, 4.2
    STEPS = [
        [("Britain", "hl"), ("transported convicts to Australia.", "plain")],
        [("Britain", "hl"), ("claimed to have transported them.", "plain")],
        [("Britain", "hl"), ("invented", "plain"), ("Australia", "hl"),
         ("to hide what happened.", "plain")],
        [("Australia", "hl"), ("does not exist, and visitors meet paid actors.", "plain")],
    ]

    def wrap(self, aw, ah):
        self.aw = aw
        self.wrapped = [wrap_tokens(tokens_from(s), self.SIZE, aw - 12) for s in self.STEPS]
        self.h = sum(len(l) * self.LEAD for l in self.wrapped) + self.GAP * 3
        return aw, self.h

    def draw(self):
        c = self.canv
        y = self.h
        centres = []
        for i, lines in enumerate(self.wrapped):
            base = y - self.SIZE - 1
            cx, cy = self.R, base + 3
            centres.append(cy)
            c.setFillColor(NAVY)
            c.circle(cx, cy, self.R, stroke=0, fill=1)
            c.setFillColor(WHITE)
            c.setFont(BOLD, 6.2)
            c.drawCentredString(cx, cy - 2.2, str(i + 1))
            for line in lines:
                draw_rich_line(c, 12, base, line, self.SIZE)
                base -= self.LEAD
            y -= len(lines) * self.LEAD + self.GAP
        for a, b in zip(centres, centres[1:]):
            arrow(c, self.R, a - self.R - 0.8, self.R, b + self.R + 0.6, width=0.8, head=3)


# ------------------------------------------------------------ page

def page(c, doc):
    text(c, 38, 790, "AUSTRALIA DOESN'T EXIST", BOLD, 19)
    logo(c, 481, 742, 74)
    text(c, 38, 768, "A pass-and-write game about winning the content war.", BOLD, 10.2, RED)
    text(c, 38, 750, "4-8 players  |  4 rounds  |  20-40 minutes  |  ages 12+", BOLD, 9.3, GREY)
    text(c, 38, 727, "Start with something you believe. Then live with what comes back.", BOLD, 10.2)
    text(c, 38, 711, "You have one Back each round (two at 6-8 players), and you spend it "
                     "before seeing every statement.", REG, 9.2)
    round_loop(c)

    # footer strip
    c.setStrokeColor(RULE)
    c.setLineWidth(1)
    c.line(38, FOOT_RULE, 557, FOOT_RULE)
    t = c.beginText(38, FOOT_RULE - 11)
    t.setCharSpace(-0.025)
    t.setFillColor(NAVY)
    t.setFont(BOLD, 8.2)
    t.textOut("DID YOU KNOW? ")
    t.setFont(REG, 8.2)
    t.textOut("In 1932, soldiers with Lewis guns tried to cull emus in Australia. "
              "The emus are remembered as the winners.")
    c.drawText(t)
    text(c, 38, 38, "© 2026 Shaun Bartlett. All rights reserved.", REG, 7.5, GREY)
    text(c, 306, 38, "Background: BuzzFeed News; National Museum of Australia.", REG, 7.1, GREY)


def story():
    left = [
        P("SET UP", HEAD),
        P("1. Cut each printed play-sheet page in half. Then cut each solid red line "
          "from the right edge in to its stop mark."),
        P("2. Give each player one half-sheet and pen. Put a score sheet in the middle."),
        P("3. Sit in a circle and choose unique two-letter initials. Pass left throughout the game."),
        P("ROUND 1: PLANT A TRUTH", HEAD),
        P("Write your initials beside Round 1. Write a statement you believe is true. "
          "Phrase it to earn a Back. When everyone is ready, pass left."),
        P("HOW EACH ROUND WORKS", HEAD),
        P("<b>1 VOTE.</b> Read each statement as it reaches you. Decide immediately: put your "
          "initials in the rightmost open space to Back it, or X to reject it. Fold your mark "
          "behind the sheet and pass left.", ParagraphStyle("v", parent=BODY, spaceAfter=6)),
        VoteStrip(),
        P("Back exactly one sheet each round (two different sheets at 6-8 players) and reject "
          "the rest. If the sheets left equal the Backs you still hold, you must Back each of "
          "them. You never vote on the version you wrote. A marked vote cannot change. Table "
          "talk is allowed, but do not reveal a statement before it is read."),
        P("<b>2 RETURN.</b> When the sheet you wrote comes home, open only this round's votes "
          "and announce its Back count. Then the writers of the winning statements read them aloud."),
        P("HOW AUSTRALIA DISAPPEARED", HEAD),
        P("The title comes from Shelley Floryd's 2017 Facebook satire. Here is one way its "
          "claim could change over four rounds:", ParagraphStyle("s", parent=SMALL, spaceAfter=4)),
        Timeline(),
        P("No writer had to invent the whole chain.", ParagraphStyle("s2", parent=SMALL, spaceBefore=3)),
    ]
    right = [
        P("<b>3 SCORE.</b> Each statement with the highest Back count wins; equal-top statements "
          "all win. Its current writer scores 2 and each player who Backed it scores 1. Record "
          "points together. A player can score at most 3 in a round (4 at 6-8 players)."),
        P("WRITE THE NEXT VERSION", HEAD),
        P("After Rounds 1-3, pass each sheet left. Write your initials and new version in the "
          "next round:", ParagraphStyle("w", parent=BODY, spaceAfter=5)),
        *tags(),
        P("If your version changes the claim, it is a TWIST and must meet the TWIST constraint. "
          "Check your version, then fold the old section behind the sheet. It stays hidden "
          "until the final reveal.", ParagraphStyle("c", parent=BODY, spaceBefore=2, spaceAfter=3)),
        FoldSide(),
        P("Only votes have the power to uphold the rewrite rules.", ParagraphStyle(
            "o", parent=BODY_B, spaceBefore=2)),
        P("AFTER ROUND 4", HEAD),
        P("Score Round 4. Pass sheets left until each returns to its Round 1 writer. Each "
          "Round 1 writer reads the original statement and the final statement aloud, then lays "
          "the sheet open so everyone can see the steps in between. Add the scores. Highest "
          "total wins; tied players share the win."),
        P("Stuck? Try animals, food, history, the internet, sport, money, space, your country, "
          "the ocean, or the human body.", ParagraphStyle("st", parent=BODY, spaceAfter=0)),
    ]
    return left, right


def build(path, report=False):
    left, right = story()
    if report:
        for name, col in (("left", left), ("right", right)):
            tot = 0
            for f in col:
                _, h = f.wrap(COL_W, 1000)
                tot += h + f.getSpaceBefore() + f.getSpaceAfter()
            print(f"{name}: {tot:.1f} of {COL_TOP - COL_BOTTOM}")
    frames = [Frame(x, COL_BOTTOM, COL_W, COL_TOP - COL_BOTTOM, 0, 0, 0, 0, id=f"c{i}")
              for i, x in enumerate((LEFT_X, RIGHT_X))]
    doc = BaseDocTemplate(path, pagesize=A4, title="Australia Doesn't Exist - Rulebook",
                          author="Shaun Bartlett")
    doc.addPageTemplates([PageTemplate("p", frames=frames, onPage=page)])
    doc.build(left + [FrameBreak()] + right)
    return doc.page


if __name__ == "__main__":
    pages = build(sys.argv[1] if len(sys.argv) > 1 else "AustraliaDoesntExist_Rulebook3.pdf",
                  report=True)
    print("pages:", pages)
