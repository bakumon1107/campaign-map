"""地理院画像の画素とページ画素を、ページ変換で相互に変換する（目印の位置の見当を付けるため）。

usage: python3 g2p.py transform.json gsi.png.json g|p X Y [X Y ...]
  g: 入力は地理院画像（pair_imgs.py の *_gsi.png）の画素 → ページ画素を出す
  p: 入力はページ画素（render220）→ 地理院画像の画素を出す
"""
import json
import sys

import gsitiles
from geo import latlng_to_page, page_to_latlng
from pages import load_transform

t = load_transform(sys.argv[1])
meta = json.load(open(sys.argv[2], encoding="utf-8"))
mode = sys.argv[3]
v = [float(a) for a in sys.argv[4:]]
for i in range(0, len(v), 2):
    x, y = v[i], v[i + 1]
    if mode == "g":
        lng, lat = gsitiles.px_to_lonlat(meta["x0"] + x, meta["y0"] + y, meta["z"])
        px, py = latlng_to_page(t, lat, lng)
        print(f"gsi ({x:.0f},{y:.0f}) -> page ({px:.0f},{py:.0f})")
    else:
        lat, lng = page_to_latlng(t, x, y)
        gx, gy = gsitiles.lonlat_to_px(lng, lat, meta["z"])
        print(f"page ({x:.0f},{y:.0f}) -> gsi ({gx - meta['x0']:.0f},{gy - meta['y0']:.0f})")
