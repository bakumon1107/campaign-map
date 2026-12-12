"""略図の色の付いた道（橙・黄＝国道・県道・幹線）を、地理院の道路中心線のうち幹線だけに重ねて、
ページ変換（縮尺・縦横比・平行移動・傾き）を総当たりで探す。

- 地理院側は experimental_rdcl の国道・都道府県道と、幅員 13m 以上の道だけを使う。細い道には合わせない
  （旧 road_align が細い道に引っぱられた反省）。幹線の網の形は場所ごとに一意なので、一本隣の道に合ってしまう誤りも起きにくい。
- 略図側は色の付いた道の帯の画素。帯の中心から地理院の中心線までの距離（25m で頭打ち）の平均が小さいほど良い。
- 反対向きの検査も入れる: 略図の範囲内の地理院の幹線のうち、略図の色の道が近くにない割合（色の付け方が違うページの検出用）。

usage: python3 roadmatch.py PAGE_PNG transform0.json x0,y0,x1,y1 out.json [--s smin smax] [--q qmin qmax] [--rot deg]
  transform0: 仮の変換（identify の値や pin.py）。平行移動は ±150m、縮尺は --s の範囲で探す
出力 {s,a,b,q,r}。結果は必ず重ね画像（warp_check / blend）で確かめること。
"""
import argparse
import json
import math

import cv2
import numpy as np

import gsitiles
from geo import KX, KY, LAT0, LNG0, page_to_en
from pages import load_transform

ap = argparse.ArgumentParser()
ap.add_argument("page_png")
ap.add_argument("transform0")
ap.add_argument("region")
ap.add_argument("out")
ap.add_argument("--s", nargs=2, type=float)
ap.add_argument("--q", nargs=2, type=float, default=[0.75, 1.25])
ap.add_argument("--rot", type=float, default=0.0, help="傾きの探索範囲（度、±）。0 なら傾きなし")
ap.add_argument("--shift", type=float, default=150.0)
args = ap.parse_args()

x0, y0, x1, y1 = map(int, args.region.split(","))
t0 = load_transform(args.transform0)
smin, smax = args.s or (t0["s"] * 0.8, t0["s"] * 1.25)

# --- 略図の色の付いた道
p = cv2.imread(args.page_png).astype(int)
b, g, r = p[:, :, 0], p[:, :, 1], p[:, :, 2]
pm = ((r > 220) & (g > 150) & (g < 230) & (b < 190) & (r - b > 50)).astype(np.uint8)
pm[:y0] = 0
pm[y1:] = 0
pm[:, :x0] = 0
pm[:, x1:] = 0
pm = cv2.morphologyEx(pm, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
ys, xs = np.nonzero(pm)
if len(xs) < 200:
    raise SystemExit(f"色の付いた道が少なすぎる（{len(xs)} 画素）")
sel = np.random.default_rng(0).choice(len(xs), min(4000, len(xs)), replace=False)
xs, ys = xs[sel].astype(float), ys[sel].astype(float)
cx, cy = (x0 + x1) / 2, (y0 + y1) / 2

# --- 地理院の幹線の中心線を 1m 格子に描いて距離画像にする
ec, nc = page_to_en(t0, cx, cy)
half = max(x1 - x0, y1 - y0) * smax / 2 + args.shift + 100
E0, N0 = ec - half, nc - half
W = int(2 * half) + 1
lat_lo, lat_hi = LAT0 + N0 / KY, LAT0 + (N0 + W) / KY
lng_lo, lng_hi = LNG0 + E0 / KX, LNG0 + (E0 + W) / KX
lines = gsitiles.road_lines(lat_lo, lng_lo, lat_hi, lng_hi)
canvas = np.zeros((W, W), np.uint8)
nmajor = 0
for pts, prop in lines:
    major = prop.get("rdCtg") in ("国道", "都道府県道") or prop.get("rnkWidth") in ("13m-19.5m未満", "19.5m以上")
    if not major or prop.get("state") == "トンネル":
        continue
    e = (pts[:, 0] - LNG0) * KX - E0
    n = (pts[:, 1] - LAT0) * KY - N0
    poly = np.stack([e, W - 1 - n], axis=1).round().astype(np.int32)
    cv2.polylines(canvas, [poly], False, 255, 1)
    nmajor += 1
if nmajor == 0:
    raise SystemExit("範囲内に幹線がない")
dist = cv2.distanceTransform(255 - canvas, cv2.DIST_L2, 5)
dist = np.minimum(dist, 25.0)


def score(s, q, rr, de, dn, xs=xs, ys=ys):
    u, v = s * (xs - cx), -s * q * (ys - cy)
    if rr:
        u, v = math.cos(rr) * u - math.sin(rr) * v, math.sin(rr) * u + math.cos(rr) * v
    e = ec + de + u - E0
    n = nc + dn + v - N0
    gx, gy = e.astype(int), (W - 1 - n).astype(int)
    ok = (gx >= 0) & (gx < W) & (gy >= 0) & (gy < W)
    if ok.sum() < len(xs) * 0.6:
        return 99.0
    return float(dist[gy[ok], gx[ok]].mean() * len(xs) / ok.sum())


rots = [0.0] if not args.rot else list(np.radians(np.arange(-args.rot, args.rot + 0.01, 1.0)))
sh = args.shift
# 粗い探索は 600 点で行い（速さのため）、上位の候補をそれぞれ全点で細かく詰める（粗い段で谷を取り違えない）
xs_c, ys_c = xs[:600], ys[:600]
coarse = []
for s in np.arange(smin, smax + 1e-9, (smax - smin) / 14):
    for q in np.arange(args.q[0], args.q[1] + 1e-9, 0.05):
        for rr in rots:
            for de in np.arange(-sh, sh + 0.1, 8):
                for dn in np.arange(-sh, sh + 0.1, 8):
                    coarse.append((score(s, q, rr, de, dn, xs_c, ys_c), (s, q, rr, de, dn)))
coarse.sort(key=lambda c: c[0])
starts = []
for v, p in coarse:
    # 互いに 30m 以上・縮尺 3% 以上離れた候補を 5 つまで
    if all(abs(p[3] - o[3]) + abs(p[4] - o[4]) > 30 or abs(p[0] - o[0]) > 0.03 * p[0] for o in starts):
        starts.append(p)
    if len(starts) >= 5:
        break
best = (99.0, None)
for st in starts:
    cand = (score(*st), st)
    # 細かく（2 段）
    for step_s, step_q, step_r, step_t, n_ in ((0.004, 0.01, 0.25, 2.0, 4), (0.001, 0.004, 0.1, 0.5, 4)):
        s, q, rr, de, dn = cand[1]
        for s2 in s + step_s * np.arange(-n_, n_ + 1):
            for q2 in q + step_q * np.arange(-n_, n_ + 1):
                for r2 in ([rr] if not args.rot else rr + np.radians(step_r) * np.arange(-2, 3)):
                    for de2 in de + step_t * np.arange(-n_, n_ + 1):
                        for dn2 in dn + step_t * np.arange(-n_, n_ + 1):
                            v = score(s2, q2, r2, de2, dn2)
                            if v < cand[0]:
                                cand = (v, (s2, q2, r2, de2, dn2))
    if cand[0] < best[0]:
        best = cand
sc, (s, q, rr, de, dn) = best

# 反対向き: 範囲内の幹線のうち、略図の色の道から 15m 以上離れている割合
u, v = s * (xs - cx), -s * q * (ys - cy)
if rr:
    u, v = math.cos(rr) * u - math.sin(rr) * v, math.sin(rr) * u + math.cos(rr) * v
pe, pn = ec + de + u - E0, nc + dn + v - N0
pcan = np.zeros((W, W), np.uint8)
ok = (pe >= 0) & (pe < W) & (pn >= 0) & (pn < W)
pcan[(W - 1 - pn[ok]).astype(int), pe[ok].astype(int)] = 255
pdist = cv2.distanceTransform(255 - pcan, cv2.DIST_L2, 5)
hull = cv2.convexHull(np.stack([pe[ok], W - 1 - pn[ok]], 1).astype(np.int32))
inside = np.zeros((W, W), np.uint8)
cv2.fillConvexPoly(inside, hull, 1)
gpx = (canvas > 0) & (inside > 0)
miss = float((pdist[gpx] > 15).mean()) if gpx.any() else float("nan")

# 出力の a, b: page_to_en(x,y) = R(s*x, -s*q*y) + (a,b) となるように
u0, v0 = s * cx, -s * q * cy
if rr:
    u0, v0 = math.cos(rr) * u0 - math.sin(rr) * v0, math.sin(rr) * u0 + math.cos(rr) * v0
a = ec + de - u0
bb = nc + dn - v0
out = dict(s=float(s), a=float(a), b=float(bb), q=float(q))
if rr:
    out["r"] = float(rr)
json.dump(out, open(args.out, "w"))
print(f"平均距離 {sc:.1f}m  幹線の取りこぼし {miss:.0%}  s {s:.4f} q {q:.3f} 傾き {math.degrees(rr):+.1f}°  "
      f"移動 E {de:+.0f} N {dn:+.0f}  幹線 {nmajor} 本 色の道 {len(xs)} 点")
