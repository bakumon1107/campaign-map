"""国土地理院タイルの取得（キャッシュ付き）と、緯度経度⇔タイル画素の変換。"""
import math
import os
import time
import urllib.request

import cv2
import numpy as np

from geo import CACHE

USER_AGENT = "poster-map-georef/0.1"
_last = [0.0]


def lonlat_to_px(lng, lat, z):
    """Webメルカトルの全体画素座標"""
    n = 256 * 2 ** z
    x = (lng + 180) / 360 * n
    s = math.sin(math.radians(lat))
    y = (0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * n
    return x, y


def px_to_lonlat(x, y, z):
    n = 256 * 2 ** z
    lng = x / n * 360 - 180
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))
    return lng, lat


def fetch(url, path):
    """url をキャッシュ path に保存して中身を返す（取得は 0.2 秒に 1 回まで。失敗時は空）"""
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        wait = 0.2 - (time.time() - _last[0])
        if wait > 0:
            time.sleep(wait)
        try:
            data = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}),
                                          timeout=30).read()
        except Exception:
            data = b""
        _last[0] = time.time()
        with open(path, "wb") as f:
            f.write(data)
    with open(path, "rb") as f:
        return f.read()


def tile(layer, z, tx, ty):
    path = os.path.join(CACHE, "tiles", layer, str(z), str(tx), f"{ty}.png")
    data = fetch(f"https://cyberjapandata.gsi.go.jp/xyz/{layer}/{z}/{tx}/{ty}.png", path)
    img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR) if data else None
    return img if img is not None else np.full((256, 256, 3), 255, np.uint8)


def mosaic(layer, z, x0, y0, x1, y1):
    """全体画素座標の矩形 [x0,x1)×[y0,y1) の画像"""
    tx0, ty0, tx1, ty1 = int(x0 // 256), int(y0 // 256), int(x1 // 256), int(y1 // 256)
    rows = []
    for ty in range(ty0, ty1 + 1):
        rows.append(np.hstack([tile(layer, z, tx, ty) for tx in range(tx0, tx1 + 1)]))
    big = np.vstack(rows)
    ox, oy = int(x0) - tx0 * 256, int(y0) - ty0 * 256
    return big[oy:oy + int(y1 - y0), ox:ox + int(x1 - x0)]


def road_lines(lat_lo, lng_lo, lat_hi, lng_hi, z=16):
    """範囲内の道路中心線（experimental_rdcl）。[(np.array([[lng, lat], ...]), properties), ...]"""
    import json
    x0, y0 = lonlat_to_px(lng_lo, lat_hi, z)
    x1, y1 = lonlat_to_px(lng_hi, lat_lo, z)
    out = []
    for tx in range(int(x0 // 256), int(x1 // 256) + 1):
        for ty in range(int(y0 // 256), int(y1 // 256) + 1):
            path = os.path.join(CACHE, "tiles", "rdcl", f"{z}_{tx}_{ty}.geojson")
            data = fetch(f"https://cyberjapandata.gsi.go.jp/xyz/experimental_rdcl/{z}/{tx}/{ty}.geojson", path)
            try:
                feats = json.loads(data)["features"] if data else []
            except ValueError:
                feats = []
            for f in feats:
                g = f["geometry"]
                parts = [g["coordinates"]] if g["type"] == "LineString" else \
                    g["coordinates"] if g["type"] == "MultiLineString" else []
                for part in parts:
                    out.append((np.array(part, dtype=float), f["properties"]))
    return out
