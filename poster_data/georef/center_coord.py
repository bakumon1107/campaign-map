"""略図の地図の右下に印刷された中心座標（例「33.57900382,130.37887424」）と、地図中の赤い「+」の位置を読む。
赤い「+」がその座標の地点で、ページに 1 点ずつ正確な目印が得られる（印刷していないページもある）。

usage: python3 center_coord.py --render RENDER_DIR PDF PAGE [PAGE ...]
出力（1行1ページ）: pdf,page,lat,lng,plus_x,plus_y
（経度が地図の枠で切れて読めないページは lng が空。緯度だけで南北位置の検証に使える）
"""
import argparse
import re
import subprocess
import sys
import tempfile

import cv2
import numpy as np

from geo import render_path
from pages import map_region

PAT = re.compile(r"(3[34]\.\d{4,})\s*[,.]?\s*(13[01]\.\d{4,})")
LAT_ONLY = re.compile(r"(3[34]\.\d{6,})")


def read_coord(img, box):
    x0, y0, x1, y1 = box
    best = None
    # 地図の下端の帯（座標の文字）を拡大して OCR
    # 地図の枠のすぐ外（下）に印刷されている版もあるので、枠の下 130 画素まで見る。
    # 帯全体だと地図の文字やロゴに引きずられて誤読するので、まず全体、だめなら高さ 40 画素の帯をずらして読む
    xs = x0 + (x1 - x0) // 2
    strips = [(max(0, y1 - 60), y1 + 30)] + [(yy, yy + 40) for yy in range(y1 - 60, y1 + 100, 12)]
    texts = []
    for ya, yb in strips:
        strip = img[max(0, ya):min(img.shape[0], yb), xs:x1]
        if strip.size == 0:
            continue
        big = cv2.resize(strip, None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC)
        if yb - ya == 40:
            gray = cv2.cvtColor(big, cv2.COLOR_BGR2GRAY)
            big = np.where(gray < 150, 0, 255).astype(np.uint8)
        with tempfile.NamedTemporaryFile(suffix=".png") as f:
            cv2.imwrite(f.name, big)
            txt = subprocess.run(["tesseract", f.name, "-", "--psm", "6" if yb - ya != 40 else "7", "-c",
                                  "tessedit_char_whitelist=0123456789.,"], capture_output=True, text=True).stdout
        flat = txt.replace(" ", "").replace("\n", "")
        texts.append(flat)
        m = PAT.search(flat)
        if m:
            return (float(m.group(1)), float(m.group(2))), flat
        # 経度が地図の枠で切れている版（東区など）: 緯度だけ使う（経度は None）
        m = LAT_ONLY.search(flat)
        if m and best is None:
            best = float(m.group(1)), None
    return best, "|".join(t for t in texts if t)


def find_plus(img, box):
    """地図中の暗い赤の「+」（線の太さ数画素、幅 20〜40 画素の十字）。
    版によって赤（中央区）と、ふちが黒っぽく芯だけ赤い（東区）ものがある。灰色の文字は R≒G≒B なので拾わない。"""
    x0, y0, x1, y1 = box
    sub = img[y0:y1, x0:x1].astype(int)
    b, g, r = sub[..., 0], sub[..., 1], sub[..., 2]
    red = (r > 55) & (g < 90) & (r - g > 25) & (r - b > 10)
    dark = (r + g + b < 330) & (r >= g)
    mask = (red | dark).astype(np.uint8)
    n, lab, st, cen = cv2.connectedComponentsWithStats(mask, connectivity=8)
    cands = []
    for i in range(1, n):
        x, y, w, h, a = st[i]
        if 15 <= w <= 60 and 15 <= h <= 60 and abs(w - h) <= 12 and a < 0.45 * w * h \
                and red[y:y + h, x:x + w][lab[y:y + h, x:x + w] == i].sum() >= 10:
            # 十字: 中心の行と列が最も濃い
            comp = lab[y:y + h, x:x + w] == i
            cy = int(np.argmax(comp.sum(axis=1)))
            cx = int(np.argmax(comp.sum(axis=0)))
            cands.append((a, x0 + x + cx, y0 + y + cy))
    return max(cands)[1:] if cands else None


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--render", required=True)
    ap.add_argument("pdf")
    ap.add_argument("pages", nargs="+")
    a = ap.parse_args()
    print("pdf,page,lat,lng,plus_x,plus_y")
    for pg in a.pages:
        img = cv2.imread(render_path(a.render, a.pdf, pg))
        if img is None:
            continue
        try:
            box = map_region(img)
        except ValueError:  # 地図の無いページ（表紙・一覧）
            continue
        coord, raw = read_coord(img, box)
        plus = find_plus(img, box)
        if coord and plus:
            lng = "" if coord[1] is None else coord[1]
            print(f"{a.pdf},{pg},{coord[0]},{lng},{plus[0]},{plus[1]}", flush=True)
        else:
            print(f"# {a.pdf} {pg}: coord={coord} plus={plus} ocr={raw[:60]!r}", file=sys.stderr, flush=True)
