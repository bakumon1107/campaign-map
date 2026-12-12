"""点ごとに周りを切り出して拡大し、ラベル「(20-7)」を読む。
usage: python3 ocr_dots.py labels.json render_dir out.json [procs]
labels.json の点（dots）を使う。出力は {pdf: {page: [{x0,y0,x1,y1,code,raw,conf}]}}（ページ画素、重複は除く）
"""
import json
import os
import re
import subprocess
import sys
from multiprocessing import Pool

import cv2
import numpy as np

labels_path, render_dir, out = sys.argv[1:4]
PROCS = int(sys.argv[4]) if len(sys.argv) > 4 else 6
LABEL_RE = re.compile(r"\(?\s*(\d{1,2})\s*[-~—–_=]\s*(\d{1,2})\s*\)?")
# 点から見た切り出し範囲（220dpi の画素）。ラベルは点の右上〜右下
LEFT, RIGHT, UP, DOWN = 10, 330, 60, 70
UP_SCALE = 3
THRESHOLDS = (150, 110)


def ocr(img):
    tsv = subprocess.run(["tesseract", "stdin", "-", "--psm", "11", "-l", "eng", "tsv"],
                         input=cv2.imencode(".png", img)[1].tobytes(), capture_output=True).stdout.decode()
    for line in tsv.splitlines()[1:]:
        f = line.split("\t")
        if len(f) < 12:
            continue
        text = f[11].strip()
        m = LABEL_RE.search(text)
        if not m or ("(" not in text and ")" not in text and "-" not in text):
            continue
        yield tuple(map(int, f[6:10])), m, text, float(f[10])


def work(args):
    pdf, page, dots = args
    img = cv2.imread(os.path.join(render_dir, f"{pdf[:-4]}-{page:02d}.png"))
    H, W = img.shape[:2]
    b, g, r = (img[..., i].astype(int) for i in range(3))
    blue = (b > 130) & (b - r > 70) & (b - g > 60) & (r < 100) & (g < 130)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    gray[blue] = 255
    found = []
    for d in dots:
        x0, y0 = max(0, int(d["x"]) - LEFT), max(0, int(d["y"]) - UP)
        x1, y1 = min(W, int(d["x"]) + RIGHT), min(H, int(d["y"]) + DOWN)
        crop = cv2.resize(gray[y0:y1, x0:x1], None, fx=UP_SCALE, fy=UP_SCALE, interpolation=cv2.INTER_CUBIC)
        for th in THRESHOLDS:
            binimg = np.where(crop < th, 0, 255).astype(np.uint8)
            for (x, y, w, h), m, text, conf in ocr(binimg):
                found.append(dict(x0=x0 + x / UP_SCALE, y0=y0 + y / UP_SCALE, x1=x0 + (x + w) / UP_SCALE,
                                  y1=y0 + (y + h) / UP_SCALE, code=f"{int(m.group(1))}-{int(m.group(2))}",
                                  raw=text, conf=conf))
    # 同じラベルを複数の切り出しで読んだものはまとめる（重なる箱・同じ番号）
    uniq = []
    for f in sorted(found, key=lambda f: -f["conf"]):
        if any(u["code"] == f["code"] and abs(u["y0"] - f["y0"]) < 15 and abs(u["x1"] - f["x1"]) < 40 for u in uniq):
            continue
        uniq.append(f)
    return pdf, page, uniq


data = json.load(open(labels_path, encoding="utf-8"))
jobs = [(pdf, p["page"], p["dots"]) for pdf, pages in data.items() for p in pages if p["dots"]]
result = {}
with Pool(PROCS) as pool:
    for pdf, page, labs in pool.imap_unordered(work, jobs):
        result.setdefault(pdf, {})[str(page)] = labs
for pdf in sorted(result):
    print(pdf, "labels", sum(len(v) for v in result[pdf].values()),
          "dots", sum(len(p["dots"]) for p in data[pdf]))
json.dump(result, open(out, "w"), ensure_ascii=False)
