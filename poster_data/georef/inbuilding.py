"""掲示場の座標が地理院地図の建物の中に入っていないかを数える（位置合わせの自動チェック）。

掲示場は道沿いの塀・フェンス・公園の入口などにあるので、正しい位置なら建物の中にはまず入らない。
ページ変換が数十 m ずれていると、街なかでは点の多くが建物の中に落ちる（西新は v1 で 8 点中 5 点）。
z18 の標準地図で、建物の輪郭（橙）を塗りつぶした範囲に点が入るかを見る。

usage: python3 inbuilding.py out.csv NAME=source.csv [NAME=source.csv ...]
  source.csv: number,lat,long を持つ CSV（元データ・v1・最新など）。number で行をそろえる
出力: number, NAME ごとの in（1=建物の中, 0=外, 空=座標なし）
"""
import csv
import sys

import cv2
import numpy as np

import gsitiles

Z = 18
_cache = {}


def building_mask(tx, ty):
    key = (tx, ty)
    if key not in _cache:
        img = gsitiles.tile("std", Z, tx, ty)
        if img is None:
            _cache[key] = None
        else:
            im = img.astype(int)
            b, g, r = im[:, :, 0], im[:, :, 1], im[:, :, 2]
            line = (r > 220) & (g > 100) & (g < 190) & (b < 140)
            fill = (r > 240) & (g > 205) & (g < 240) & (b > 160) & (b < 215)
            m = (line | fill).astype(np.uint8)
            cnts, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            filled = m.copy()
            cv2.drawContours(filled, cnts, -1, 1, -1)
            # 輪郭の線の上（塀沿い）は外とみなす: 内側に 2 画素（約 1m）縮める
            _cache[key] = cv2.erode(filled, np.ones((5, 5), np.uint8))
    return _cache[key]


def inside(lat, lng):
    px, py = gsitiles.lonlat_to_px(lng, lat, Z)
    tx, ty = int(px // 256), int(py // 256)
    m = building_mask(tx, ty)
    if m is None:
        return ""
    return int(m[int(py) % 256, int(px) % 256] > 0)


out = sys.argv[1]
srcs = [a.split("=", 1) for a in sys.argv[2:]]
data = {name: {r["number"]: r for r in csv.DictReader(open(p, encoding="utf-8-sig"))} for name, p in srcs}
numbers = list(data[srcs[0][0]].keys())
rows = []
for i, n in enumerate(numbers):
    row = {"number": n}
    for name, _ in srcs:
        r = data[name].get(n)
        try:
            row[name] = inside(float(r["lat"]), float(r["long"])) if r else ""
        except (TypeError, ValueError):
            row[name] = ""
    rows.append(row)
    if i % 200 == 0:
        print(i, flush=True)
with open(out, "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    w.writeheader()
    w.writerows(rows)
for name, _ in srcs:
    vals = [r[name] for r in rows if r[name] != ""]
    print(name, "建物の中", sum(vals), "/", len(vals), f"({sum(vals) / max(1, len(vals)):.1%})")
