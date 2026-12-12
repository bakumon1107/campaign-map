"""座標を作り直して大きく動いた掲示場を、地理院の標準地図の上に旧（青）と新（赤）で描いて並べる。
旧と新のどちらが掲示場名（「○○小学校正門横」など）の場所に合うかを目で確かめるため。

usage: python3 review_moves.py old.csv new.csv OUT_PREFIX [--min 100] [--z 17]
出力: OUT_PREFIX_01.png, ...（1枚に 2×2 件。各図の左上に番号・名前・移動距離）
"""
import argparse
import csv
import math

import cv2
import numpy as np

import gsitiles
from geo import dist_m

ap = argparse.ArgumentParser()
ap.add_argument("old")
ap.add_argument("new")
ap.add_argument("out")
ap.add_argument("--min", type=float, default=100)
ap.add_argument("--z", type=int, default=17)
ap.add_argument("--size", type=int, default=480)
a = ap.parse_args()
old = {r["number"]: r for r in csv.DictReader(open(a.old, encoding="utf-8"))}
items = []
for r in csv.DictReader(open(a.new, encoding="utf-8")):
    o = old.get(r["number"])
    if not o or not o["lat"] or not r["lat"]:
        continue
    d = dist_m(float(o["lat"]), float(o["long"]), float(r["lat"]), float(r["long"]))
    if d >= a.min:
        items.append((d, r["number"], r["name"], (float(o["lat"]), float(o["long"])), (float(r["lat"]), float(r["long"]))))
items.sort(reverse=True)
tiles = []
for d, num, name, po, pn in items:
    z = a.z if d < 0.35 * a.size else a.z - 1
    xo, yo = gsitiles.lonlat_to_px(po[1], po[0], z)
    xn, yn = gsitiles.lonlat_to_px(pn[1], pn[0], z)
    cx, cy = (xo + xn) / 2, (yo + yn) / 2
    h = a.size / 2
    img = gsitiles.mosaic("std", z, cx - h, cy - h, cx + h, cy + h).copy()
    img = cv2.addWeighted(img, 0.75, np.full_like(img, 255), 0.25, 0)
    for (x, y), col in (((xo, yo), (255, 0, 0)), ((xn, yn), (0, 0, 255))):
        p = (int(x - cx + h), int(y - cy + h))
        cv2.circle(img, p, 9, col, 3)
        cv2.circle(img, p, 2, col, -1)
    # 文字は日本語が描けないので番号だけ。名前はコンソールに出す
    cv2.rectangle(img, (0, 0), (a.size, 24), (0, 0, 0), -1)
    cv2.putText(img, f"#{len(tiles) + 1} {round(d)}m z{z}", (4, 18), 0, 0.6, (255, 255, 255), 2)
    cv2.rectangle(img, (0, 0), (a.size - 1, a.size - 1), (0, 0, 0), 1)
    tiles.append(img)
    print(f"#{len(tiles)} {num} {name} {round(d)}m 青=旧 赤=新")
blank = np.full((a.size, a.size, 3), 255, np.uint8)
for i in range(0, len(tiles), 4):
    t = tiles[i:i + 4] + [blank] * (4 - len(tiles[i:i + 4]))
    cv2.imwrite(f"{a.out}_{i // 4 + 1:02d}.png", np.vstack([np.hstack(t[:2]), np.hstack(t[2:])]))
