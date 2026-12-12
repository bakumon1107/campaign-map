"""1点（他のページで位置決めした掲示場など）を固定し、縮尺 s と縦横比 q を与えてページ変換を作る。

usage: python3 pin.py X Y LAT LNG S Q out.json

目印が取れないページの仮の変換や、method=visual の変換（重ね画像で確かめて採用するもの）に使う。
作った変換は warp_check.py で必ず重ねて確かめること。
"""
import json
import sys

from geo import to_en

x, y, lat, lng, s, q = map(float, sys.argv[1:7])
e, n = to_en(lat, lng)
t = {"s": s, "a": e - s * x, "b": n + s * q * y, "q": q}
with open(sys.argv[7], "w", encoding="utf-8") as fp:
    json.dump(t, fp)
print(t)
