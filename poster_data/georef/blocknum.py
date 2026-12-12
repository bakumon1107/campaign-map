"""略図に印刷された街区番号（住居表示の「9」「22」などの小さな数字）を読み取り、
位置参照情報（街区レベル）の代表点と対応づけてページの位置を合わせる。

usage: python3 blocknum.py --pages id_pages.csv --ppi ppi.txt --isj isj.csv --ward 福岡市城南区 \
           --render RENDER_DIR PDF PAGE OUT_PREFIX

1. 灰色の小さな文字のかたまりを探し、数字として読む（tesseract、数字のみ）
2. いまの変換（identify.py）で数字の位置を緯度経度に直し、同じ番号の街区代表点のうち 250m 以内を候補にする
3. RANSAC で変換（縦横比は既知 q の ±10% まで）を求め、多数の数字が 15m 以内に乗る解を採る

出力:
  <out>.json        : {s,a,b,q,inliers,n_numbers,rms,centre_moved_m}（一致が3つ未満なら inliers=0 のみ）
  <out>_nums.csv    : 読んだ数字と対応した街区
  <out>_check.json  : 回帰チェック用の検証点 [[x, y, lat, lng, 街区], ...]
isj.csv は国土交通省「位置参照情報（街区レベル）」の都道府県 CSV を UTF-8 にしたもの。
"""
import argparse
import csv
import json
import math
import random
import subprocess
import sys
from collections import defaultdict

import cv2
import numpy as np

from geo import KX, KY, LAT0, LNG0, render_path
from pages import load_page_transform, load_transform, map_ppi, map_region

ap = argparse.ArgumentParser()
ap.add_argument("--pages", required=True)
ap.add_argument("--ppi", required=True)
ap.add_argument("--isj", required=True)
ap.add_argument("--ward", required=True, help="位置参照情報の市区町村名（例: 福岡市城南区）")
ap.add_argument("--render", required=True)
ap.add_argument("--cand-m", type=float, default=250)
ap.add_argument("--min-fx", type=float, default=0, help="文字をそろえるときの縮小の下限（低解像度ページ向け）")
ap.add_argument("--ink", type=int, default=185, help="文字とみなす濃さ（灰色の値がこれ未満）")
ap.add_argument("--bw", type=int, default=175, help="OCR 前の二値化のしきい値")
ap.add_argument("-v", "--verbose", action="store_true")
ap.add_argument("--init",help="identify.py の代わりに使う初期変換 JSON")
ap.add_argument("pdf")
ap.add_argument("page")
ap.add_argument("out")
args = ap.parse_args()
pdf, page, out = args.pdf, args.page, args.out

INLIER_M = 15.0
CHAR_H = (7, 14)  # 基準の解像度での街区番号の文字の高さ（画素）
REF_PPI = (152, 156)  # 文字の大きさをそろえる基準（城南区 8ページ目の地図画像）

t0 = load_transform(args.init) if args.init else load_page_transform(args.pages, pdf, page)
if t0 is None:
    sys.exit(f"{pdf} {page}: identify.py の変換がありません")
s0, a0, b0, q0 = t0["s"], t0["a"], t0["b"], t0["q"]
img = cv2.imread(render_path(args.render, pdf, page))
X0, Y0, X1, Y1 = map_region(img)


def ocr_numbers():
    """灰色の小さな文字のかたまりを探し、1つずつ切り出して数字として読む"""
    # 地図画像の解像度（ppi）がページごとに違い、文字の大きさも変わる。基準の大きさにそろえる
    xppi, yppi = map_ppi(args.ppi, pdf, page)
    fx, fy = xppi / REF_PPI[0], yppi / REF_PPI[1]
    if fx < args.min_fx:
        fx, fy = args.min_fx, fy * args.min_fx / fx
    crop = cv2.resize(img[Y0:Y1, X0:X1], None, fx=fx, fy=fy,
                      interpolation=cv2.INTER_AREA if fx < 1 else cv2.INTER_CUBIC)
    g = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
    sat = crop.max(axis=2).astype(int) - crop.min(axis=2)
    ink = ((g < args.ink) & (sat < 30)).astype(np.uint8)
    _, _, st, _ = cv2.connectedComponentsWithStats(ink, connectivity=8)
    chars = sorted((x, y, w, h) for x, y, w, h, a in st[1:]
                   if CHAR_H[0] <= h <= CHAR_H[1] and 1 <= w <= 10 and a >= 6)
    # 横に並んだ文字をまとめる（間隔 6 画素以内、高さがそろう）
    groups, used = [], set()
    for i, c in enumerate(chars):
        if i in used:
            continue
        grp = [c]
        used.add(i)
        for j in range(i + 1, len(chars)):
            if j in used:
                continue
            d, last = chars[j], grp[-1]
            if -1 <= d[0] - (last[0] + last[2]) <= 6 and abs(d[1] - last[1]) <= 2 and abs(d[3] - last[3]) <= 2:
                grp.append(d)
                used.add(j)
        groups.append(grp)
    nums = []
    for grp in groups:
        if len(grp) > 3:
            continue
        x0 = min(c[0] for c in grp) - 4
        y0 = min(c[1] for c in grp) - 4
        x1 = max(c[0] + c[2] for c in grp) + 4
        y1 = max(c[1] + c[3] for c in grp) + 4
        sub = g[max(0, y0):y1, max(0, x0):x1]
        if sub.size == 0:
            continue
        big = cv2.resize(sub, None, fx=4, fy=4, interpolation=cv2.INTER_CUBIC)
        _, bw = cv2.threshold(big, args.bw, 255, cv2.THRESH_BINARY)
        nums.append((grp, cv2.copyMakeBorder(bw, 20, 20, 20, 20, cv2.BORDER_CONSTANT, value=255)))
    if not nums:
        return []
    # まとめて1枚に縦に並べて OCR（1件ずつ tesseract を起動すると遅い）
    width = max(bw.shape[1] for _, bw in nums)
    stack, offsets, yy = [], [], 0
    for _, bw in nums:
        stack.append(cv2.copyMakeBorder(bw, 0, 0, 0, width - bw.shape[1], cv2.BORDER_CONSTANT, value=255))
        offsets.append((yy, yy + bw.shape[0]))
        yy += bw.shape[0]
    path = f"{out}_ocr.png"
    cv2.imwrite(path, np.vstack(stack))
    tsv = subprocess.run(["tesseract", path, "-", "--psm", "6", "-c", "tessedit_char_whitelist=0123456789", "tsv"],
                         capture_output=True, text=True).stdout
    found = defaultdict(list)
    for line in tsv.splitlines()[1:]:
        f = line.split("\t")
        if len(f) < 12 or not f[11].strip().isdigit():
            continue
        cy = int(f[7]) + int(f[9]) / 2
        for k, (o0, o1) in enumerate(offsets):
            if o0 <= cy < o1:
                found[k].append((f[11].strip(), float(f[10])))
    res = []
    for k, (grp, _) in enumerate(nums):
        if len(found.get(k, [])) != 1:
            continue
        txt, conf = found[k][0]
        if conf < 60 or txt.startswith("0") or len(txt) != len(grp):
            continue
        cx = X0 + (min(c[0] for c in grp) + max(c[0] + c[2] for c in grp)) / 2 / fx
        cy = Y0 + (min(c[1] for c in grp) + max(c[1] + c[3] for c in grp)) / 2 / fy
        res.append((txt, cx, cy, conf))
    return res


def page_to_en(x, y, s, a, b, q):
    return s * x + a, -s * q * y + b


blocks = defaultdict(list)  # 番号 -> [(e, n, 町丁目)]
for r in csv.DictReader(open(args.isj, encoding="utf-8")):
    if r["市区町村名"] != args.ward or r["代表フラグ"] != "1" or r["住居表示フラグ"] != "1":
        continue
    blocks[r["街区符号・地番"]].append(((float(r["経度"]) - LNG0) * KX, (float(r["緯度"]) - LAT0) * KY,
                                   r["大字・丁目名"]))

nums = ocr_numbers()
usable = []  # (txt, x, y, [候補 (e, n, 名前)])
for txt, x, y, conf in nums:
    e, n = page_to_en(x, y, s0, a0, b0, q0)
    cands = [(be, bn, f"{nm}{txt}番") for be, bn, nm in blocks.get(txt, []) if math.hypot(be - e, bn - n) < args.cand_m]
    if cands:
        usable.append((txt, x, y, cands))
print("numbers read", len(nums), "with candidates", len(usable))
if args.verbose:
    for txt, x, y, conf in nums:
        print(f"  {txt:>4} at ({x:.0f},{y:.0f}) conf {conf:.0f}")
if len(usable) < 3:
    json.dump(dict(inliers=0, n_numbers=len(usable)), open(f"{out}.json", "w"))
    sys.exit(0)


def fit(pairs, q):
    """E = s*x + a, N = -s*q*y + b を最小二乗（縦横比 q 固定）"""
    A, B = [], []
    for x, y, e, n in pairs:
        A.append([x, 1, 0]); B.append(e)
        A.append([-q * y, 0, 1]); B.append(n)
    sol, *_ = np.linalg.lstsq(np.array(A, float), np.array(B, float), rcond=None)
    return sol  # s, a, b


def residuals(s, a, b, q):
    res = []
    for _, x, y, cands in usable:
        e, n = page_to_en(x, y, s, a, b, q)
        best = min(cands, key=lambda c: math.hypot(c[0] - e, c[1] - n))
        res.append((math.hypot(best[0] - e, best[1] - n), best))
    return res


random.seed(0)
best = None
for q in np.arange(q0 * 0.9, q0 * 1.1001, q0 * 0.02):
    for _ in range(3000):
        o1, o2 = random.sample(usable, 2)
        c1, c2 = random.choice(o1[3]), random.choice(o2[3])
        if math.hypot(o1[1] - o2[1], o1[2] - o2[2]) < 150:
            continue
        s, a, b = fit([(o1[1], o1[2], c1[0], c1[1]), (o2[1], o2[2], c2[0], c2[1])], q)
        if not (0.75 * s0 < s < 1.25 * s0):
            continue
        k = sum(d < INLIER_M for d, _ in residuals(s, a, b, q))
        if best is None or k > best[0]:
            best = (k, s, a, b, q)
if best is None or best[0] < 3:
    json.dump(dict(inliers=0, n_numbers=len(usable)), open(f"{out}.json", "w"))
    sys.exit(0)
_, s, a, b, q = best
# 乗った点で最小二乗をやり直す（縦横比も細かく）
for _ in range(3):
    res = residuals(s, a, b, q)
    pairs = [(o[1], o[2], c[0], c[1]) for o, (d, c) in zip(usable, res) if d < INLIER_M * 1.5]
    bestq = None
    for qq in np.arange(q * 0.97, q * 1.0301, q * 0.005):
        ss, aa, bb = fit(pairs, qq)
        rr = [d for d, _ in residuals(ss, aa, bb, qq) if d < INLIER_M * 1.5]
        sc = (len(rr), -np.sqrt(np.mean(np.square(rr))) if rr else 0)
        if bestq is None or sc > bestq[0]:
            bestq = (sc, ss, aa, bb, qq)
    _, s, a, b, q = bestq
res = residuals(s, a, b, q)
inl = [d for d, _ in res if d < INLIER_M]
rms = float(np.sqrt(np.mean(np.square(inl)))) if inl else None
print(f"inliers {len(inl)}/{len(usable)} rms {rms and round(rms, 1)}m scale x{s / s0:.3f} aspect x{q / q0:.3f}")
cx, cy = (X0 + X1) / 2, (Y0 + Y1) / 2
e0, n0 = page_to_en(cx, cy, s0, a0, b0, q0)
e1, n1 = page_to_en(cx, cy, s, a, b, q)
moved = math.hypot(e1 - e0, n1 - n0)
print(f"page centre moved {moved:.0f}m")
with open(f"{out}_nums.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["text", "x", "y", "n_cands", "matched", "resid_m"])
    for o, (d, c) in zip(usable, res):
        w.writerow([o[0], round(o[1]), round(o[2]), len(o[3]), c[2], round(d, 1)])
chk = [[round(o[1], 1), round(o[2], 1), LAT0 + c[1] / KY, LNG0 + c[0] / KX, c[2]]
       for o, (d, c) in zip(usable, res) if d < INLIER_M]
json.dump(chk, open(f"{out}_check.json", "w", encoding="utf-8"), ensure_ascii=False)
json.dump(dict(s=float(s), a=float(a), b=float(b), q=float(q), inliers=len(inl), n_numbers=len(usable), rms=rms,
               centre_moved_m=moved), open(f"{out}.json", "w"))
