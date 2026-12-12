"""学校のプールなど小さな水面（長方形）を略図と地理院の標準地図の両方から拾い、対応づけてページの位置を合わせる。

usage: python3 pools.py --pages id_pages.csv --render RENDER_DIR [--transform t.json] [--search 120] PDF PAGE OUT_PREFIX

1. 略図: 水色（RGB ≒ 153,205,255）の小さなかたまり（面積 80〜1500 m²、長方形に近い）
2. 地理院（z17）: 水面の塗り（RGB ≒ 190,210,255）の小さなかたまり（同じ面積・形）
3. いまの変換（--transform か identify.py）で略図の水面を地図上に置き、search m 以内の地理院の水面を候補に
   RANSAC（2点で縮尺・平行移動、縦横比は固定）→ 8m 以内に乗る点で最小二乗
出力: OUT.json {s,a,b,q,inliers,n,rms}（一致が3つ未満なら inliers だけ）、OUT_check.json（検証点）
プールは街区番号と同じく変換と独立に位置が決まるので、検証点として regress.py に使える。
"""
import argparse
import json
import math
import random

import cv2
import numpy as np

import gsitiles
from geo import KX, KY, LAT0, LNG0, page_to_en, render_path
from pages import load_page_transform, load_transform, map_region

INLIER_M = 8.0
Z = 17


MAX_M2 = 1500
# 形の条件。ponds（--ponds）のときは、ため池のような不定形も受け入れる（細長い川・水路は除く）
RECT_FILL, RECT_ELONG = 0.75, 4


def blobs(mask, min_px, max_px):
    n, lab, st, cen = cv2.connectedComponentsWithStats(mask.astype(np.uint8), connectivity=4)
    out = []
    for i in range(1, n):
        x, y, w, h, a = st[i]
        if min_px <= a <= max_px:
            # 回転した長方形への当てはまり
            cnt = np.column_stack(np.where(lab[y:y + h, x:x + w] == i))[:, ::-1].astype(np.float32)
            (cx, cy), (rw, rh), _ = cv2.minAreaRect(cnt)
            if rw * rh > 0 and a / (rw * rh) > RECT_FILL and max(rw, rh) / max(1, min(rw, rh)) < RECT_ELONG:
                out.append((float(cen[i][0]), float(cen[i][1]), int(a)))
    return out


def page_pools(img, box, s, q):
    x0, y0, x1, y1 = box
    sub = img[y0:y1, x0:x1].astype(int)
    b, g, r = sub[..., 0], sub[..., 1], sub[..., 2]
    m = (abs(r - 153) < 30) & (abs(g - 205) < 25) & (b > 225)
    m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    px_m2 = s * s * q
    return [(x0 + cx, y0 + cy, a * px_m2) for cx, cy, a in blobs(m, 80 / px_m2, MAX_M2 / px_m2)]


def gsi_pools(lat_c, lng_c, half_m):
    k = 111320 * math.cos(math.radians(lat_c))
    gx0, gy0 = gsitiles.lonlat_to_px(lng_c - half_m / k, lat_c + half_m / 110574, Z)
    gx1, gy1 = gsitiles.lonlat_to_px(lng_c + half_m / k, lat_c - half_m / 110574, Z)
    img = gsitiles.mosaic("std", Z, gx0, gy0, gx1, gy1).astype(int)
    b, g, r = img[..., 0], img[..., 1], img[..., 2]
    fill = (abs(r - 190) < 12) & (abs(g - 210) < 12) & (b > 240)
    out = []
    for cx, cy, a in blobs(fill, 60, MAX_M2):  # z17 では 1 画素 ≒ 1 m²
        lng, lat = gsitiles.px_to_lonlat(gx0 + cx, gy0 + cy, Z)
        out.append(((lng - LNG0) * KX, (lat - LAT0) * KY, a))
    return out


def fit(pairs, q):
    A, B = [], []
    for x, y, e, n in pairs:
        A.append([x, 1, 0]); B.append(e)
        A.append([-q * y, 0, 1]); B.append(n)
    sol, *_ = np.linalg.lstsq(np.array(A, float), np.array(B, float), rcond=None)
    return sol


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pages", required=True)
    ap.add_argument("--render", required=True)
    ap.add_argument("--transform")
    ap.add_argument("--search", type=float, default=120)
    ap.add_argument("--ponds", action="store_true",
                    help="ため池など大きく不定形な水面も使う（面積 2万 m² まで、一致の判定は 15m）。郊外のページ用")
    ap.add_argument("--scale-range", type=float, default=1.25,
                    help="縮尺の探索幅（いまの変換の 1/r〜r 倍）。仮の変換の縮尺が怪しいときに広げる")
    ap.add_argument("--region", help="地図の範囲 x0,y0,x1,y1（ページ画素）")
    ap.add_argument("pdf")
    ap.add_argument("page")
    ap.add_argument("out")
    a = ap.parse_args()
    global MAX_M2, RECT_FILL, RECT_ELONG, INLIER_M
    if a.ponds:
        MAX_M2, RECT_FILL, RECT_ELONG, INLIER_M = 20000, 0.35, 6, 15.0
    t0 = load_transform(a.transform) if a.transform else load_page_transform(a.pages, a.pdf, a.page)
    img = cv2.imread(render_path(a.render, a.pdf, a.page))
    box = tuple(map(int, a.region.split(","))) if a.region else map_region(img)
    pp = page_pools(img, box, t0["s"], t0["q"])
    cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    ec, nc = page_to_en(t0, cx, cy)
    half = max(box[2] - box[0], box[3] - box[1]) * t0["s"] / 2 * 1.1 + a.search
    gp = gsi_pools(LAT0 + nc / KY, LNG0 + ec / KX, half)
    usable = []
    for x, y, area in pp:
        e, n = page_to_en(t0, x, y)
        c = [(ge, gn) for ge, gn, ga in gp if math.hypot(ge - e, gn - n) < a.search and 0.4 < ga / area < 2.5]
        if c:
            usable.append((x, y, c))
    print(f"pools page {len(pp)} gsi {len(gp)} with candidates {len(usable)}")
    q = t0["q"]
    best = None
    random.seed(0)
    if len(usable) >= 2:
        for _ in range(4000):
            o1, o2 = random.sample(usable, 2)
            if math.hypot(o1[0] - o2[0], o1[1] - o2[1]) < 80:
                continue
            c1, c2 = random.choice(o1[2]), random.choice(o2[2])
            s, aa, bb = fit([(o1[0], o1[1], *c1), (o2[0], o2[1], *c2)], q)
            if not t0["s"] / a.scale_range < s < a.scale_range * t0["s"]:
                continue
            t = dict(s=s, a=aa, b=bb, q=q)
            k = 0
            for x, y, c in usable:
                e, n = page_to_en(t, x, y)
                k += min(math.hypot(ce - e, cn - n) for ce, cn in c) < INLIER_M
            if best is None or k > best[0]:
                best = (k, t)
    if best is None or best[0] < 3:
        json.dump(dict(inliers=best[0] if best else 0, n=len(usable)), open(a.out + ".json", "w"))
        print("not enough matches", best[0] if best else 0)
        return
    t = best[1]
    for _ in range(3):
        pairs = []
        for x, y, c in usable:
            e, n = page_to_en(t, x, y)
            ce, cn = min(c, key=lambda p: math.hypot(p[0] - e, p[1] - n))
            if math.hypot(ce - e, cn - n) < INLIER_M * 1.5:
                pairs.append((x, y, ce, cn))
        s, aa, bb = fit(pairs, q)
        t = dict(s=float(s), a=float(aa), b=float(bb), q=q)
    res = []
    chk = []
    for x, y, ce, cn in pairs:
        e, n = page_to_en(t, x, y)
        d = math.hypot(ce - e, cn - n)
        res.append(d)
        chk.append([round(x, 1), round(y, 1), LAT0 + cn / KY, LNG0 + ce / KX, "プール・池"])
    rms = math.sqrt(sum(d * d for d in res) / len(res))
    e0, n0 = page_to_en(t0, cx, cy)
    e1, n1 = page_to_en(t, cx, cy)
    print(f"inliers {len(pairs)}/{len(usable)} rms {rms:.1f}m scale x{t['s'] / t0['s']:.3f} "
          f"centre moved {math.hypot(e1 - e0, n1 - n0):.0f}m")
    json.dump(dict(t, inliers=len(pairs), n=len(usable), rms=rms), open(a.out + ".json", "w"))
    json.dump(chk, open(a.out + "_check.json", "w", encoding="utf-8"), ensure_ascii=False)


if __name__ == "__main__":
    main()
