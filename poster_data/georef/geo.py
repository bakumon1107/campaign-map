"""略図の位置合わせで共通に使う座標の換算。

ページ変換の形（すべてのスクリプトで共通）:
    E = s * x + a
    N = -s * q * y + b
  x, y : 略図ページを 220dpi で描画した画像の画素
  E, N : 原点 (LAT0, LNG0) からの東・北方向の距離（m、局所的な平面近似）
  s    : 縮尺（m/画素）、q : 縦横比（略図の地図画像は縦横の解像度が違うことがある）

保存した変換（fits/*.json）はこの原点に依存するので、LAT0 / LNG0 は変えないこと。
福岡県内（北九州でも）なら平面近似の誤差は 0.5% 未満。
"""
import math
import os

LAT0, LNG0 = 33.58, 130.37
KX = 111320 * math.cos(math.radians(LAT0))  # 経度 1度あたりの m
KY = 110574  # 緯度 1度あたりの m

HERE = os.path.dirname(os.path.abspath(__file__))
# 作り直せる中間ファイル（ページ画像・地理院タイル・OCR結果）の置き場。コミットしない
CACHE = os.environ.get("GEOREF_CACHE", os.path.join(HERE, ".cache"))


def to_en(lat, lng):
    return (lng - LNG0) * KX, (lat - LAT0) * KY


def to_latlng(e, n):
    return LAT0 + n / KY, LNG0 + e / KX


def page_to_en(t, x, y):
    """t: {"s", "a", "b", "q"[, "r"]}。r は地図の傾き（ラジアン、反時計回りが正。無ければ 0）"""
    u, v = t["s"] * x, -t["s"] * t["q"] * y
    r = t.get("r", 0.0)
    if r:
        u, v = math.cos(r) * u - math.sin(r) * v, math.sin(r) * u + math.cos(r) * v
    return u + t["a"], v + t["b"]


def page_to_latlng(t, x, y):
    return to_latlng(*page_to_en(t, x, y))


def en_to_page(t, e, n):
    """page_to_en の逆。e, n は数値でも numpy 配列でもよい"""
    u, v = e - t["a"], n - t["b"]
    r = t.get("r", 0.0)
    if r:
        u, v = math.cos(r) * u + math.sin(r) * v, -math.sin(r) * u + math.cos(r) * v
    return u / t["s"], -v / (t["s"] * t["q"])


def latlng_to_page(t, lat, lng):
    return en_to_page(t, *to_en(lat, lng))


def dist_m(lat1, lng1, lat2, lng2):
    return math.hypot((lng1 - lng2) * KX, (lat1 - lat2) * KY)


def render_path(render_dir, pdf, page):
    """描画したページ画像のパス（pdf は "05-1_jounan.pdf" のようなファイル名）"""
    return os.path.join(render_dir, f"{pdf[:-4]}-{int(page):02d}.png")
