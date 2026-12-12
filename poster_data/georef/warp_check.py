"""ページ変換の目視確認：略図を変換で地理院地図の画素に写し、その上に地理院地図の道路の縁を赤で描く。
赤い線が略図の道路の帯に沿っていれば合っている。

usage: python3 warp_check.py --render RENDER_DIR PDF PAGE transform.json gsi.png out.png
gsi.png は pair_imgs.py の *_gsi.png（同名の .json に範囲がある）
"""
import argparse
import json
import math

import cv2
import numpy as np

from geo import KX, KY, LAT0, LNG0, en_to_page, render_path
from pages import load_transform

ap = argparse.ArgumentParser()
ap.add_argument("--render", required=True)
ap.add_argument("pdf")
ap.add_argument("page")
ap.add_argument("transform")
ap.add_argument("gsi")
ap.add_argument("out")
args = ap.parse_args()
t = load_transform(args.transform)
meta = json.load(open(args.gsi + ".json"))
gsi = cv2.imread(args.gsi)
img = cv2.imread(render_path(args.render, args.pdf, args.page))
H, W = gsi.shape[:2]
gx, gy = np.meshgrid(np.arange(W, dtype=np.float64), np.arange(H, dtype=np.float64))
n = 2.0 ** meta["z"] * 256
lng = (meta["x0"] + gx) / n * 360 - 180
lat = np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * (meta["y0"] + gy) / n))))
e, nn = (lng - LNG0) * KX, (lat - LAT0) * KY
mx, my = en_to_page(t, e, nn)
mx, my = mx.astype(np.float32), my.astype(np.float32)
warped = cv2.remap(img, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(255, 255, 255))
gg = cv2.cvtColor(gsi, cv2.COLOR_BGR2GRAY)
sat = gsi.max(axis=2).astype(int) - gsi.min(axis=2)
warped[(gg > 90) & (gg < 150) & (sat < 20)] = (0, 0, 230)
cv2.imwrite(args.out, warped)
print(args.out, warped.shape)
