"""Turn a photo of the filled-in handwriting sheet into scans in hand/.

    python3 import_handwriting.py photo.jpg [output folder]

Give each person their own output folder, then copy the marks you pick into hand/.
Empty boxes are skipped, so the stand-in (or an earlier scan) stays in use."""
import os
import sys

import cv2
import numpy as np
from PIL import Image, ImageOps

from build_handwriting_sheet import BOXES, DICT, H, MAP_AT, MARK_SIZE, MARKERS, W
from hand import HAND_DIR, HAND_MARKS, MAP_PAD

S = 6                    # pixels per point after squaring up (about 430 dpi)


def square_up(path):
    img = np.array(ImageOps.exif_transpose(Image.open(path)).convert("RGB"))
    corners, ids, _ = cv2.aruco.ArucoDetector(DICT).detectMarkers(cv2.cvtColor(img, cv2.COLOR_RGB2GRAY))
    found = {} if ids is None else {int(i): q[0] for i, q in zip(ids.ravel(), corners)}
    missing = [n for i, n in enumerate(("top left", "top right", "bottom right", "bottom left"))
               if i not in found]
    if missing:
        sys.exit("Cannot find the corner square at the " + ", ".join(missing) + ". Retake the photo.")
    src, dst = [], []
    for i, (x, y) in MARKERS.items():
        src += list(found[i])
        t, m = H - y - MARK_SIZE, MARK_SIZE
        dst += [(x, t), (x + m, t), (x + m, t + m), (x, t + m)]
    M, _ = cv2.findHomography(np.float32(src), np.float32(dst) * S)
    return cv2.warpPerspective(img, M, (int(W * S), int(H * S)), flags=cv2.INTER_CUBIC,
                               borderValue=(255, 255, 255))


def ink(page, x, y, w, h):
    """Ink strength 0..1 inside a box, with paper shade and pale guides removed."""
    pad = 2.2
    x0, x1 = int((x + pad) * S), int((x + w - pad) * S)
    y0, y1 = int((H - y - h + pad) * S), int((H - y - pad) * S)
    g = page[y0:y1, x0:x1, 1].astype(np.float32)      # green: red and blue pens show, guides do not
    # paper brightness: a high percentile per tile, smoothed
    n = 24 * S
    tiles = [[np.percentile(g[r:r + n, q:q + n], 85) for q in range(0, g.shape[1], n)]
             for r in range(0, g.shape[0], n)]
    paper = cv2.resize(np.float32(tiles), (g.shape[1], g.shape[0]), interpolation=cv2.INTER_LINEAR)
    a = np.clip((0.74 - g / np.maximum(paper, 1)) / 0.26, 0, 1)
    # drop specks
    k, lab, st, _ = cv2.connectedComponentsWithStats((a > 0.25).astype(np.uint8), connectivity=8)
    keep = np.isin(lab, [i for i in range(1, k) if st[i, cv2.CC_STAT_AREA] >= 1.0 * S * S * 0.5])
    keep = cv2.dilate(keep.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    return np.where(keep, a, 0)


def on_the_map(a):
    """Square of ink covering the map plus MAP_PAD, lines thick enough for a logo."""
    lines = (a > 0.5).astype(np.uint8)
    d = cv2.distanceTransform(lines, cv2.DIST_L2, 5)
    ridge = d[(d >= cv2.dilate(d, np.ones((3, 3), np.uint8))) & (d > 0)]
    thick = 2 * float(np.median(ridge))
    want = 3.4 * S                      # about 1.4pt once the logo is printed at 46pt
    if thick < want:
        k = int(round(want - thick)) | 1
        a = cv2.dilate(a, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    mx, my, size = MAP_AT
    h_box = BOXES["map_slash"][3]
    pad = 2.2                           # ink() trims this much off every side
    x0, y0 = (mx - size * MAP_PAD - pad) * S, (h_box - my - size * (1 + MAP_PAD) - pad) * S
    side = int(size * (1 + 2 * MAP_PAD) * S)
    M = np.float32([[1, 0, -x0], [0, 1, -y0]])
    return cv2.warpAffine(a.astype(np.float32), M, (side, side), borderValue=0)


def run(photo, out=HAND_DIR):
    os.makedirs(out, exist_ok=True)
    page = square_up(photo)
    done, empty = [], []
    for key, (x, y, w, h, _) in BOXES.items():
        a = ink(page, x, y, w, h)
        if (a > 0.5).sum() < 6 * S * S:
            empty.append(key)
            continue
        if key == "map_slash":
            a = on_the_map(a)
        else:
            ys, xs = np.where(a > 0.05)
            a = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        if key == "arrow_return":        # its slot is long and shallow; ease the shape to match
            a = cv2.resize(a, (a.shape[1], min(a.shape[0], int(a.shape[1] * 20 / 512))),
                           interpolation=cv2.INTER_AREA)
        Image.fromarray(255 - (a * 255).astype(np.uint8)).save(os.path.join(out, HAND_MARKS[key][0]))
        done.append(key)
    print("saved:", ", ".join(done) or "none")
    print("left as they were:", ", ".join(empty) or "none")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    run(*sys.argv[1:3])
