"""全PDFの全ページを高解像度で描画し、青い点と黒いラベル「投票区名(20-7)」を読む。
usage: python3 labels_all.py <raw_dir> <render_dir> <out.json> [dpi] [procs]
出力: {pdf: [{page, width, height, dots: [{x,y,area,w,h}], labels: [{x0,y0,x1,y1,code,raw,conf}]}]}
座標はすべて描画した画像のピクセル。
"""
import glob
import json
import os
import re
import subprocess
import sys
from multiprocessing import Pool

import cv2
import numpy as np

raw_dir, render_dir, out = sys.argv[1:4]
DPI = int(sys.argv[4]) if len(sys.argv) > 4 else 220
PROCS = int(sys.argv[5]) if len(sys.argv) > 5 else 6
S = DPI / 100.0
os.makedirs(render_dir, exist_ok=True)
LABEL_RE = re.compile(r"(\d{1,2})\s*[-~—–_]\s*(\d{1,2})")


def detect_dots(img):
    b, g, r = img[..., 0].astype(int), img[..., 1].astype(int), img[..., 2].astype(int)
    mask = ((b > 130) & (b - r > 70) & (b - g > 60) & (r < 100) & (g < 130)).astype(np.uint8)
    n, lab, stats, cent = cv2.connectedComponentsWithStats(mask, connectivity=4)
    dots = []
    for i in range(1, n):
        x, y, w, h, area = stats[i]
        if area < 12 * S * S or max(w, h) > 40 * S:
            continue
        if area / (w * h) < 0.5 or not (0.5 <= w / h <= 2.0):
            continue
        dots.append(dict(x=float(cent[i][0]), y=float(cent[i][1]), area=int(area), w=int(w), h=int(h)))
    return dots


def read_labels(img, tmp):
    black = img.max(axis=2) < 50
    cv2.imwrite(tmp, np.where(black, 0, 255).astype(np.uint8))
    tsv = subprocess.run(["tesseract", tmp, "-", "--psm", "11", "-l", "eng", "tsv"],
                         capture_output=True, text=True).stdout
    labels = []
    for line in tsv.splitlines()[1:]:
        f = line.split("\t")
        if len(f) < 12:
            continue
        text = f[11].strip()
        m = LABEL_RE.search(text)
        # 一覧表の「20-7」（括弧なし）と区別するため、括弧のあるものだけ
        if not m or ("(" not in text and ")" not in text):
            continue
        x, y, w, h = map(int, f[6:10])
        labels.append(dict(x0=x, y0=y, x1=x + w, y1=y + h, code=f"{int(m.group(1))}-{int(m.group(2))}",
                           raw=text, conf=float(f[10])))
    os.remove(tmp)
    return labels


def work(args):
    pdf, page, png = args
    img = cv2.imread(png)
    dots = detect_dots(img)
    labels = read_labels(img, png.replace(".png", ".mask.png")) if dots else []
    return pdf, dict(page=page, width=img.shape[1], height=img.shape[0], dots=dots, labels=labels)


jobs = []
for pdf in sorted(glob.glob(os.path.join(raw_dir, "*.pdf"))):
    name = os.path.basename(pdf)
    prefix = os.path.join(render_dir, name.replace(".pdf", ""))
    if not glob.glob(prefix + "-*.png"):
        subprocess.run(["pdftoppm", "-r", str(DPI), "-png", pdf, prefix], check=True)
    for png in glob.glob(prefix + "-*.png"):
        if png.endswith(".mask.png"):
            continue
        jobs.append((name, int(png.rsplit("-", 1)[1].split(".")[0]), png))

result = {}
with Pool(PROCS) as pool:
    for pdf, page in pool.imap_unordered(work, jobs):
        result.setdefault(pdf, []).append(page)
for pdf in result:
    result[pdf].sort(key=lambda p: p["page"])
    nd = sum(len(p["dots"]) for p in result[pdf])
    nl = sum(len(p["labels"]) for p in result[pdf])
    print(pdf, "pages", len(result[pdf]), "dots", nd, "labels", nl)
json.dump(result, open(out, "w"), ensure_ascii=False)
