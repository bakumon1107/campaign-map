"""triage.py の重ね合わせ画像から、各ページの中央付近を等倍で切り出して 2×2 に並べた一覧を作る。
赤い線（地理院の道路の縁）が略図の道路の帯に沿っていないページを、少ない枚数で見つけるため。

usage: python3 contact.py TRIAGE_DIR OUT_PREFIX [--size 480] [--only 12,13]
出力: OUT_PREFIX_01.png, ...（各ページの切り出しの左上にページ番号）
"""
import argparse
import glob
import os

import cv2
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument("dir")
ap.add_argument("out")
ap.add_argument("--size", type=int, default=480)
ap.add_argument("--only")
a = ap.parse_args()
only = set(a.only.split(",")) if a.only else None
pages = sorted((int(os.path.basename(p).split("_")[0]), p) for p in glob.glob(os.path.join(a.dir, "*_warp.png")))
tiles = []
for pg, path in pages:
    if only and str(pg) not in only:
        continue
    img = cv2.imread(path)
    # 略図が写っている（白でない）部分の中心で切る
    body = np.where((img < 250).any(axis=2))
    cy, cx = (int(np.median(body[0])), int(np.median(body[1]))) if len(body[0]) else (img.shape[0] // 2, img.shape[1] // 2)
    h = a.size // 2
    y0, x0 = max(0, cy - h), max(0, cx - h)
    crop = img[y0:y0 + a.size, x0:x0 + a.size]
    crop = cv2.copyMakeBorder(crop, 0, a.size - crop.shape[0], 0, a.size - crop.shape[1], cv2.BORDER_CONSTANT,
                              value=(255, 255, 255))
    cv2.rectangle(crop, (0, 0), (70, 26), (0, 0, 0), -1)
    cv2.putText(crop, f"p{pg}", (4, 20), 0, 0.7, (255, 255, 255), 2)
    cv2.rectangle(crop, (0, 0), (a.size - 1, a.size - 1), (0, 0, 0), 1)
    tiles.append(crop)
blank = np.full((a.size, a.size, 3), 255, np.uint8)
for i in range(0, len(tiles), 4):
    t = tiles[i:i + 4] + [blank] * (4 - len(tiles[i:i + 4]))
    cv2.imwrite(f"{a.out}_{i // 4 + 1:02d}.png", np.vstack([np.hstack(t[:2]), np.hstack(t[2:])]))
print(len(tiles), "pages", (len(tiles) + 3) // 4, "sheets")
