"""略図と地理院地図を半透明で重ね、地理院画像の画素の目盛りを付ける。

warp_check.py の赤線だけでは略図側の地物（池・砂浜・建物）の位置が分かりにくいときに使う。
両方の地物が同時に見えるので、どちらへ何 m ずらせばよいかを読みやすい。

usage: python3 blend.py GSI_PNG WARP_PNG x0 y0 x1 y1 out.png [scale]
  GSI_PNG : pair_imgs.py の *_gsi.png
  WARP_PNG: warp_check.py の出力（同じ地理院画像の画素に写した略図）
  x0..y1  : 切り出す範囲（地理院画像の画素）。範囲外は切り詰める
"""
import sys

import cv2

g = cv2.imread(sys.argv[1])
w = cv2.imread(sys.argv[2])
x0, y0, x1, y1 = map(int, sys.argv[3:7])
out = sys.argv[7]
sc = float(sys.argv[8]) if len(sys.argv) > 8 else 1.0
H, W = g.shape[:2]
x0, y0, x1, y1 = max(0, x0), max(0, y0), min(W, x1), min(H, y1)
o = cv2.addWeighted(g, 0.5, w, 0.5, 0)[y0:y1, x0:x1]
o = cv2.resize(o, None, fx=sc, fy=sc)
for x in range((x0 // 50 + 1) * 50, x1, 50):
    X = int((x - x0) * sc)
    cv2.line(o, (X, 0), (X, o.shape[0]), (255, 0, 255), 1)
    cv2.putText(o, str(x), (X + 2, 12), 0, 0.4, (255, 0, 255), 1)
for y in range((y0 // 50 + 1) * 50, y1, 50):
    Y = int((y - y0) * sc)
    cv2.line(o, (0, Y), (o.shape[1], Y), (255, 0, 255), 1)
    cv2.putText(o, str(y), (2, Y - 2), 0, 0.4, (255, 0, 255), 1)
cv2.imwrite(out, o)
