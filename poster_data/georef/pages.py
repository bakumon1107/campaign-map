"""略図ページの共通処理：ページ変換の読み書き、地図部分の範囲、地図画像の解像度。"""
import csv
import json

import numpy as np


def load_page_transform(pages_csv, pdf, page):
    """identify.py が出す <out>_pages.csv から、ページの変換 {s,a,b,q} を読む（無ければ None）"""
    for r in csv.DictReader(open(pages_csv, encoding="utf-8")):
        if r["pdf"] == pdf and str(r["page"]) == str(page):
            if not r["scale"]:
                return None
            return dict(s=float(r["scale"]), a=float(r["a"]), b=float(r["b"]), q=float(r["aspect"]))
    return None


def load_transform(path):
    t = json.load(open(path, encoding="utf-8"))
    return dict(s=t["s"], a=t["a"], b=t["b"], q=t["q"], r=t.get("r", 0.0))


def map_region(img):
    """ページの中の地図の範囲 (x0, y0, x1, y1)。地図は色が付いている（一覧表は白黒）"""
    colored = (img.max(axis=2).astype(int) - img.min(axis=2)) > 25
    ys = np.where(colored.mean(axis=1) > 0.05)[0]
    xs = np.where(colored.mean(axis=0) > 0.05)[0]
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def map_ppi(ppi_txt, pdf, page):
    """ページに埋め込まれた地図画像（いちばん大きい画像）の (xppi, yppi)。ppi_txt は pdfimages -list の要約
    （1行 = "pdf page width height xppi yppi"）"""
    rows = [l.split() for l in open(ppi_txt, encoding="utf-8") if l.split()[:2] == [pdf, str(page)]]
    if not rows:
        return None
    _, _, w, h, xppi, yppi = max(rows, key=lambda t: int(t[2]) * int(t[3]))
    return float(xppi), float(yppi)
