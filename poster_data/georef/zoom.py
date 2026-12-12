"""画像の一部を、元の画素座標の細かい目盛り付きで切り出して並べる（目印を正確に読むため）。

usage: python3 zoom.py out.png IMG CX CY [IMG CX CY ...]
各 300×300 を 2 倍に拡大、目盛り 50 画素。CX, CY はその画像の画素
（ページ画像 render220/*.png ならページ画素、*_gsi.png なら地理院画像の画素）。
*_page.png は地図部分を切り抜いているので使わないこと（座標がずれる）。
"""
import sys

import cv2
import numpy as np

out = sys.argv[1]
args = sys.argv[2:]
H = 300
tiles = []
for i in range(0, len(args), 3):
    img = cv2.imread(args[i])
    cx, cy = int(float(args[i + 1])), int(float(args[i + 2]))
    x0, y0 = max(0, cx - H // 2), max(0, cy - H // 2)
    crop = img[y0:y0 + H, x0:x0 + H].copy()
    crop = cv2.copyMakeBorder(crop, 0, H - crop.shape[0], 0, H - crop.shape[1], cv2.BORDER_CONSTANT,
                              value=(255, 255, 255))
    crop = cv2.resize(crop, None, fx=2, fy=2, interpolation=cv2.INTER_NEAREST)
    for x in range((x0 // 50 + 1) * 50, x0 + H, 50):
        cv2.line(crop, ((x - x0) * 2, 0), ((x - x0) * 2, 2 * H), (255, 0, 255), 1)
        cv2.putText(crop, str(x), ((x - x0) * 2 + 2, 12), 0, 0.4, (255, 0, 255), 1)
    for y in range((y0 // 50 + 1) * 50, y0 + H, 50):
        cv2.line(crop, (0, (y - y0) * 2), (2 * H, (y - y0) * 2), (255, 0, 255), 1)
        cv2.putText(crop, str(y), (2, (y - y0) * 2 - 3), 0, 0.4, (255, 0, 255), 1)
    cv2.putText(crop, f"#{i // 3}", (2 * H - 40, 2 * H - 8), 0, 0.6, (0, 0, 0), 2)
    tiles.append(crop)
rows = [np.hstack(tiles[i:i + 2] + [np.full_like(tiles[0], 255)] * (2 - len(tiles[i:i + 2])))
        for i in range(0, len(tiles), 2)]
cv2.imwrite(out, np.vstack(rows))
