"""目で読んだ目印から、ページ変換を求める。

usage: python3 anchor_fit.py --pages id_pages.csv PDF PAGE anchors.json out.json
       python3 anchor_fit.py --pages id_pages.csv --gsi v_gsi.png.json PDF PAGE pairs.json out.json

anchors.json: [[x, y, lat, lng, "名前"], ...]
pairs.json  : [[page_x, page_y, gsi_x, gsi_y, "名前"], ...]（--gsi のとき。地理院地図画像の画素を緯度経度に直す）
縦横比は identify.py の値（地図画像の ppi から）。目印が4点以上なら ±12% の範囲で選び直す。
出力: out.json {s,a,b,q}（--fit-rot のときは傾き r も）、out_anchors.json（緯度経度に直した目印。regress の検証点に使う）
"""
import argparse
import json
import math

import numpy as np

import gsitiles
from geo import KX, KY, LAT0, LNG0, page_to_en
from pages import load_page_transform

ap = argparse.ArgumentParser()
ap.add_argument("--pages", required=True)
ap.add_argument("--gsi")
ap.add_argument("--with", dest="extra", action="append", default=[],
                help="一緒に使う検証点 JSON（blocknum.py の _check.json など [[x,y,lat,lng,名前],...]）")
ap.add_argument("--fit-q", action="store_true",
                help="目印が3点でも縦横比 q を当てはめる（3点が縦にも横にも離れているときだけ使う）")
ap.add_argument("--q0", type=float,
                help="縦横比の初期値（identify.py に値がないページや、地図が縦横に大きく引き伸ばされたページ用）")
ap.add_argument("--fit-rot", action="store_true",
                help="地図の傾き r も当てはめる（略図の北が真上でないページ用。目印は3点以上、縦横に離れていること）")
ap.add_argument("pdf")
ap.add_argument("page")
ap.add_argument("anchors")
ap.add_argument("out")
args = ap.parse_args()

t0 = load_page_transform(args.pages, args.pdf, args.page)
anchors = json.load(open(args.anchors, encoding="utf-8"))
if args.gsi:
    meta = json.load(open(args.gsi, encoding="utf-8"))
    conv = []
    for px, py, gx, gy, name in anchors:
        lng, lat = gsitiles.px_to_lonlat(meta["x0"] + gx, meta["y0"] + gy, meta["z"])
        conv.append([px, py, lat, lng, name])
    anchors = conv
for path in args.extra:
    anchors += json.load(open(path, encoding="utf-8"))
q_ppi = args.q0 or (t0["q"] if t0 else 1.0)


def solve(q):
    """(s, a, b, r) と残差平方和。--fit-rot のときは E = c·u − d·v + a, N = d·u + c·v + b（u = x, v = −q·y）"""
    A, B = [], []
    for x, y, lat, lng, *_ in anchors:
        if args.fit_rot:
            A.append([x, q * y, 1, 0]); B.append((lng - LNG0) * KX)
            A.append([-q * y, x, 0, 1]); B.append((lat - LAT0) * KY)
        else:
            A.append([x, 1, 0]); B.append((lng - LNG0) * KX)
            A.append([-q * y, 0, 1]); B.append((lat - LAT0) * KY)
    sol, res, *_ = np.linalg.lstsq(np.array(A, float), np.array(B, float), rcond=None)
    res = float(res[0]) if len(res) else 0.0
    if args.fit_rot:
        c, d, a, b = sol
        return (math.hypot(c, d), a, b, math.atan2(d, c)), res
    return (sol[0], sol[1], sol[2], 0.0), res


q = q_ppi
if len(anchors) >= 4 + args.fit_rot or (args.fit_q and len(anchors) >= 3 + args.fit_rot):
    q = float(min(np.arange(q_ppi * 0.88, q_ppi * 1.1201, q_ppi * 0.005), key=lambda qq: solve(qq)[1]))
(s, a, b, r), _ = solve(q)
t = dict(s=float(s), a=float(a), b=float(b), q=q)
if args.fit_rot:
    t["r"] = float(r)
for x, y, lat, lng, *name in anchors:
    e, n = page_to_en(t, x, y)
    print(f"  {name[0] if name else ''}: resid {math.hypot(e - (lng - LNG0) * KX, n - (lat - LAT0) * KY):.0f}m")
print(f"scale {s:.4f} (identify: {t0 and round(t0['s'], 4)}) aspect {q:.3f} (ppi: {q_ppi})"
      + (f" rotation {math.degrees(r):.2f}°" if args.fit_rot else ""))
json.dump(t, open(args.out, "w"))
json.dump(anchors, open(args.out.replace(".json", "_anchors.json"), "w", encoding="utf-8"), ensure_ascii=False)
