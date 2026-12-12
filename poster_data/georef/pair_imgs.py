"""目印を目で拾うための画像2枚を作る：略図（ページ画素の目盛り付き）と、同じ範囲の国土地理院の標準地図（画素の目盛り付き）。

usage: python3 pair_imgs.py --pages id_pages.csv --render RENDER_DIR [--margin 250] [--transform t.json] PDF PAGE OUT_PREFIX
出力: OUT_PREFIX_page.png（目盛り = ページ画素）、OUT_PREFIX_gsi.png（目盛り = 地理院画像の画素）と OUT_PREFIX_gsi.png.json
地理院地図の範囲はいまの変換（--transform か identify.py）で決め、ずれていても入るよう margin 広げる。
"""
import argparse
import json
import math

import cv2

import gsitiles
from geo import page_to_latlng, render_path
from pages import load_page_transform, load_transform, map_region

GRID_RED = (0, 0, 255)
GRID_GREEN = (0, 120, 0)


def grid(img, x0, y0, step, color):
    """img（左上がページ画素 (x0, y0)）に、元の画素座標の目盛りを描く"""
    h, w = img.shape[:2]
    for x in range((x0 // step + 1) * step, x0 + w, step):
        cv2.line(img, (x - x0, 0), (x - x0, h), color, 1)
        cv2.putText(img, str(x), (x - x0 + 2, 14), 0, 0.45, color, 1)
    for y in range((y0 // step + 1) * step, y0 + h, step):
        cv2.line(img, (0, y - y0), (w, y - y0), color, 1)
        cv2.putText(img, str(y), (2, y - y0 - 3), 0, 0.45, color, 1)
    return img


def gsi_image(lat, lng, hw, hh, z, out):
    """中心 (lat, lng)、半幅 hw・半高 hh（m）の地理院標準地図。範囲を out.json に書く"""
    k = 111320 * math.cos(math.radians(lat))
    x0, y0 = gsitiles.lonlat_to_px(lng - hw / k, lat + hh / 110574, z)
    x1, y1 = gsitiles.lonlat_to_px(lng + hw / k, lat - hh / 110574, z)
    img = gsitiles.mosaic("std", z, x0, y0, x1, y1).copy()
    cv2.imwrite(out, grid(img, 0, 0, 100, GRID_GREEN))
    json.dump(dict(x0=x0, y0=y0, z=z), open(out + ".json", "w"))
    return img


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--pages", required=True)
    ap.add_argument("--render", required=True)
    ap.add_argument("--margin", type=float, default=250)
    ap.add_argument("--transform")
    ap.add_argument("--region", help="地図の範囲 x0,y0,x1,y1（ページ画素）。色の少ない地図で自動判定が狭くなるとき")
    ap.add_argument("pdf")
    ap.add_argument("page")
    ap.add_argument("out")
    a = ap.parse_args()
    t = load_transform(a.transform) if a.transform else load_page_transform(a.pages, a.pdf, a.page)
    if t is None:
        raise SystemExit("変換がありません（--transform で概略の変換を渡してください）")
    img = cv2.imread(render_path(a.render, a.pdf, a.page))
    x0, y0, x1, y1 = map(int, a.region.split(",")) if a.region else map_region(img)
    cv2.imwrite(a.out + "_page.png", grid(img[y0:y1, x0:x1].copy(), x0, y0, 100, GRID_RED))
    (la0, lo0), (la1, lo1) = page_to_latlng(t, x0, y0), page_to_latlng(t, x1, y1)
    lat, lng = (la0 + la1) / 2, (lo0 + lo1) / 2
    hw = abs(lo1 - lo0) * 111320 * math.cos(math.radians(lat)) / 2 + a.margin
    hh = abs(la0 - la1) * 110574 / 2 + a.margin
    z = 17 if max(hw, hh) < 750 else 16
    gsi_image(lat, lng, hw, hh, z, a.out + "_gsi.png")
    print("page", x0, y0, x1, y1, "gsi z", z, "half", round(hw), round(hh))
