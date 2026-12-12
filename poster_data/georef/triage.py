"""区ごとに、いまの変換で略図を地理院地図に重ねた確認画像を一括で作る（ずれているページを目で探すため）。

usage: python3 triage.py --pages id_pages.csv --render RENDER_DIR [--fits fits.csv] [--only 12,13] PDF OUT_DIR
各ページ: OUT_DIR/<page>_page.png, <page>_gsi.png(.json), <page>_warp.png（赤 = 地理院の道路の縁）
変換は fits.csv にあればそれを、無ければ identify.py のものを使う。
"""
import argparse
import csv
import json
import os
import subprocess
import sys

from pages import load_page_transform

HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--pages", required=True)
ap.add_argument("--render", required=True)
ap.add_argument("--fits")
ap.add_argument("--only")
ap.add_argument("--margin", default="250")
ap.add_argument("pdf")
ap.add_argument("out")
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
fits = {}
if a.fits:
    base = os.path.dirname(os.path.abspath(a.fits))
    fits = {r["page"]: os.path.join(base, r["json"]) for r in csv.DictReader(open(a.fits, encoding="utf-8"))
            if r["pdf"] == a.pdf}
only = set(a.only.split(",")) if a.only else None
for r in csv.DictReader(open(a.pages, encoding="utf-8")):
    pg = r["page"]
    if r["pdf"] != a.pdf or (only and pg not in only):
        continue
    t = fits.get(pg)
    if t is None:
        tt = load_page_transform(a.pages, a.pdf, pg)
        if tt is None:
            continue
        t = os.path.join(a.out, f"{pg}_init.json")
        json.dump(tt, open(t, "w"))
    pre = os.path.join(a.out, pg)
    r1 = subprocess.run([sys.executable, f"{HERE}/pair_imgs.py", "--pages", a.pages, "--render", a.render,
                         "--transform", t, "--margin", a.margin, a.pdf, pg, pre], capture_output=True, text=True)
    r2 = subprocess.run([sys.executable, f"{HERE}/warp_check.py", "--render", a.render, a.pdf, pg, t,
                         pre + "_gsi.png", pre + "_warp.png"], capture_output=True, text=True)
    print(pg, "fit" if pg in fits else "identify", r1.stdout.strip() or r1.stderr.strip()[-200:],
          "" if r2.returncode == 0 else r2.stderr.strip()[-200:], flush=True)
