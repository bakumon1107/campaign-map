"""略図の建物の塗り（薄い青緑）と地理院地図の建物（橙）を重ね、縮尺・縦横比・平行移動を総当たりで探す。

マンションなど形に特徴のある建物が多く、道路や水面の目印が少ないページ向け（西区 10 ページで使用）。
回転は探さない。数分かかる。

usage: python3 bldmatch.py PAGE_PNG GSI_PNG transform0.json x0,y0,x1,y1 out.json [smin smax]
  transform0: 仮の変換（pin.py などで作る）。GSI_PNG は pair_imgs.py の *_gsi.png（同名の .json に範囲がある）
  x0,y0,x1,y1: 地図の範囲（ページ画素）
  smin smax: 縮尺 s の探索範囲（既定 0.22〜0.46）
出力は {s,a,b,q}。必ず qwarp / warp_check の重ね画像で建物と道路が合っているか目で確かめること。
"""
import json
import sys

import cv2
import numpy as np

from geo import KX, KY, LAT0, LNG0

page_png, gsi_png, t0p, region, out = sys.argv[1:6]
smin = float(sys.argv[6]) if len(sys.argv) > 6 else 0.22
smax = float(sys.argv[7]) if len(sys.argv) > 7 else 0.46
x0, y0, x1, y1 = map(int, region.split(","))

p = cv2.imread(page_png).astype(int)
b, g, r = p[:, :, 0], p[:, :, 1], p[:, :, 2]
pm = ((g - r >= 10) & (b - r >= 6) & (r > 180)).astype(np.uint8)
pm[:y0] = 0
pm[y1:] = 0
pm[:, :x0] = 0
pm[:, x1:] = 0
pm = cv2.morphologyEx(pm, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
ys, xs = np.nonzero(pm)
sel = np.random.default_rng(0).choice(len(xs), min(20000, len(xs)), replace=False)
xs, ys = xs[sel].astype(float), ys[sel].astype(float)

G = cv2.imread(gsi_png).astype(int)
gb, gg, gr = G[:, :, 0], G[:, :, 1], G[:, :, 2]
gm = ((gr > 220) & (gg > 100) & (gg < 175) & (gb < 120)).astype(np.uint8)
# 輪郭だけで描かれた大きな建物も中を塗る
cnts, _ = cv2.findContours(gm, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
gf = gm.copy()
cv2.drawContours(gf, cnts, -1, 1, -1)
score_img = cv2.GaussianBlur(gf.astype(np.float32), (0, 0), 2.0)
H, W = gf.shape
meta = json.load(open(gsi_png + ".json"))
n = 2.0 ** meta["z"] * 256


def en_to_gpx(e, nn):
    lng = LNG0 + e / KX
    lat = LAT0 + nn / KY
    gx = (lng + 180) / 360 * n - meta["x0"]
    gy = (1 - np.log(np.tan(np.radians(lat)) + 1 / np.cos(np.radians(lat))) / np.pi) / 2 * n - meta["y0"]
    return gx, gy


t0 = json.load(open(t0p))
cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
ec, nc = t0["s"] * cx + t0["a"], -t0["s"] * t0["q"] * cy + t0["b"]


def score(s, q, de, dn):
    e = ec + de + s * (xs - cx)
    nn = nc + dn - s * q * (ys - cy)
    gx, gy = en_to_gpx(e, nn)
    ok = (gx >= 0) & (gx < W - 1) & (gy >= 0) & (gy < H - 1)
    if ok.sum() < len(xs) * 0.5:
        return -1
    return float(score_img[gy[ok].astype(int), gx[ok].astype(int)].sum() / len(xs))


best = (-1, None)
# 縦横比は仮の変換の値（PDF の画像の縦横の解像度から求めたもの）の ±0.15 を探す。
# 0.8〜1.2 に固定すると、縦横比 0.73〜0.78 の PASCO のページで探索の端に張り付いていた
q0 = t0.get("q", 1.0)
for s in np.arange(smin, smax, 0.01):
    for q in np.arange(q0 - 0.15, q0 + 0.151, 0.05):
        for de in range(-80, 81, 6):
            for dn in range(-80, 81, 6):
                sc = score(s, q, de, dn)
                if sc > best[0]:
                    best = (sc, (s, q, de, dn))
sc, (s, q, de, dn) = best
# 細かく
for s2 in np.arange(s - 0.01, s + 0.0101, 0.002):
    for q2 in np.arange(q - 0.05, q + 0.051, 0.01):
        for de2 in np.arange(de - 6, de + 6.1, 1):
            for dn2 in np.arange(dn - 6, dn + 6.1, 1):
                v = score(s2, q2, de2, dn2)
                if v > best[0]:
                    best = (v, (s2, q2, de2, dn2))
sc, (s, q, de, dn) = best
a = ec + de - s * cx
bb = nc + dn + s * q * cy
print(f"score {sc:.3f} s {s:.4f} q {q:.3f} shift E {de:+.0f} N {dn:+.0f}")
json.dump(dict(s=float(s), a=float(a), b=float(bb), q=float(q)), open(out, "w"))
