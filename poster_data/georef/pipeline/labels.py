"""略図ページの黒い文字（掲示場ラベル「投票区名(20-7)」）を読む。
usage: python3 labels.py page.png [out_mask.png]
出力: 1行1ラベル  x0 y0 x1 y1 text
"""
import re
import subprocess
import sys

import numpy as np
from PIL import Image

png = sys.argv[1]
img = np.asarray(Image.open(png).convert("RGB")).astype(int)
# ラベルは純黒。地図の地名は灰色（80前後）なので落ちる
mask = img.max(axis=2) < 50
out = np.where(mask, 0, 255).astype(np.uint8)
mpath = sys.argv[2] if len(sys.argv) > 2 else png.replace(".png", ".mask.png")
Image.fromarray(out).save(mpath)

tsv = subprocess.run(
    ["tesseract", mpath, "-", "--psm", "11", "-l", "eng", "tsv"],
    capture_output=True, text=True, check=True,
).stdout
for line in tsv.splitlines()[1:]:
    f = line.split("\t")
    if len(f) < 12 or not f[11].strip():
        continue
    m = re.search(r"\(?(\d{1,2})\s*[-~—–]\s*(\d{1,2})\)?", f[11])
    if m and "(" in f[11] or (m and ")" in f[11]):
        x, y, w, h = map(int, f[6:10])
        print(x, y, x + w, y + h, f"{m.group(1)}-{m.group(2)}", f[11], f[10])
