"""全PDFの全ページから略図の青い点（掲示場マーカー）を検出する。
usage: python3 dots_all.py <raw_dir> <render_dir> <out.json> [dpi]
出力: {pdf: [{page, width, height, dots: [{x, y, area, w, h}]}]}
"""
import glob
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image

raw_dir, render_dir, out = sys.argv[1:4]
dpi = int(sys.argv[4]) if len(sys.argv) > 4 else 100
os.makedirs(render_dir, exist_ok=True)


def components(mask):
    """4近傍の連結成分（青い画素だけを対象にした union-find）"""
    ys, xs = np.nonzero(mask)
    idx = {(y, x): i for i, (y, x) in enumerate(zip(ys.tolist(), xs.tolist()))}
    parent = list(range(len(idx)))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for (y, x), i in idx.items():
        for n in ((y, x + 1), (y + 1, x)):
            j = idx.get(n)
            if j is not None:
                ra, rb = find(i), find(j)
                if ra != rb:
                    parent[ra] = rb
    groups = {}
    for (y, x), i in idx.items():
        groups.setdefault(find(i), []).append((x, y))
    return list(groups.values())


result = {}
for pdf in sorted(glob.glob(os.path.join(raw_dir, "*.pdf"))):
    name = os.path.basename(pdf)
    prefix = os.path.join(render_dir, name.replace(".pdf", ""))
    if not glob.glob(prefix + "-*.png"):
        subprocess.run(["pdftoppm", "-r", str(dpi), "-png", pdf, prefix], check=True)
    pages = []
    for png in sorted(glob.glob(prefix + "-*.png"), key=lambda p: int(p.rsplit("-", 1)[1].split(".")[0])):
        page = int(png.rsplit("-", 1)[1].split(".")[0])
        img = np.asarray(Image.open(png).convert("RGB")).astype(int)
        r, g, b = img[..., 0], img[..., 1], img[..., 2]
        # 純粋な青（多くの区）と濃い紺（西区）の両方を拾う。水色の川・海は r,g が高いので除外される
        # 城南区の一部は (0,112,192) の青
        mask = (b > 130) & (b - r > 70) & (b - g > 60) & (r < 100) & (g < 130)
        dots = []
        for comp in components(mask):
            if len(comp) < 12:
                continue
            xs = [p[0] for p in comp]
            ys = [p[1] for p in comp]
            w = max(xs) - min(xs) + 1
            h = max(ys) - min(ys) + 1
            fill = len(comp) / (w * h)
            # 点は中が詰まったほぼ円形。文字・線は細長いか中が空く
            if fill < 0.5 or not (0.5 <= w / h <= 2.0) or max(w, h) > 40:
                continue
            dots.append(dict(x=sum(xs) / len(xs), y=sum(ys) / len(ys), area=len(comp), w=w, h=h))
        pages.append(dict(page=page, width=img.shape[1], height=img.shape[0], dots=dots))
    result[name] = pages
    sizes = sorted(d["area"] for p in pages for d in p["dots"])
    med = sizes[len(sizes) // 2] if sizes else 0
    print(name, "pages", len(pages), "blobs", len(sizes), "median area", med,
          "large(>1.6x)", sum(1 for s in sizes if s > med * 1.6), "small(<0.5x)", sum(1 for s in sizes if s < med * 0.5))

json.dump(result, open(out, "w"), ensure_ascii=False)
