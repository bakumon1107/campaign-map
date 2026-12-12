"""選管一覧（2026年）から福岡市の掲示場ソースCSVを作る。
usage: python3 build_source.py official.csv compare.csv resolved.csv current.csv out.csv

座標の優先順:
  map     : 略図の点と1対1で対応がとれた位置（matched）
  current : 現データの座標（compare で対応した行。修正指示を当てた後のもの）
  gsi     : 国土地理院の住所検索
  （どれもなければ空）
"""
import csv
import re
import sys
from collections import Counter

official_path, compare_path, resolved_path, current_path, out = sys.argv[1:6]
# 任意: identify.py の掲示場ごとの位置（番号の読み取り＋縦横比を入れた位置合わせ）。あれば最優先
ident = {}
if len(sys.argv) > 6:
    for r in csv.DictReader(open(sys.argv[6], encoding="utf-8")):
        if r["lat"]:
            ident[(r["ward"], r["precinct_no"], r["board_no"])] = r

official = list(csv.DictReader(open(official_path, encoding="utf-8")))
compare = {(r["precinct_name"], r["board_no"]): r for r in csv.DictReader(open(compare_path, encoding="utf-8"))}
resolved = {r["number"]: r for r in csv.DictReader(open(resolved_path, encoding="utf-8"))}
current = {}
for r in csv.DictReader(open(current_path, encoding="utf-8")):
    current.setdefault(r["number"], []).append(r)

def one_line(s):
    """Excel のセル内改行を空白1つにする"""
    return re.sub(r"\s*\n\s*", " ", s).strip()


rows = []
sources = Counter()
for o in official:
    key = f"{o['precinct_name']}-{o['precinct_no']}-{o['board_no']}"
    res = resolved[key]
    c = compare[(o["precinct_name"], o["board_no"])]
    lat = lng = ""
    src = "none"
    idr = ident.get((o["ward"], o["precinct_no"], o["board_no"]))
    if idr:
        # map_label: 略図のラベル（番号）で点を特定。map: 点の並びの照合で特定
        lat, lng, src = idr["lat"], idr["lng"], "map_label" if idr["src"] == "label" else "map"
    elif res["map_source"] == "matched":
        lat, lng, src = res["map_lat"], res["map_lng"], "map"
    else:
        # 現データには同じ番号の重複行（座標あり・なし）がある。座標のある行を使い、座標が食い違えば止める
        cur = [r for r in current.get(c["cur_number"], []) if r["lat"]] if c["cur_number"] else []
        if len({(r["lat"], r["long"]) for r in cur}) > 1:
            raise SystemExit(f"current coords disagree: {c['cur_number']}")
        if cur:
            lat, lng, src = cur[0]["lat"], cur[0]["long"], "current"
        elif res["gsi_lat"]:
            lat, lng, src = res["gsi_lat"], res["gsi_lng"], "gsi"
    sources[src] += 1
    rows.append(dict(prefecture="福岡県", city="福岡市",
                     number=f"{o['precinct_name']}-{o['board_no']}",
                     address=one_line(o["address"]), name=one_line(o["name"]), lat=lat, long=lng, note="",
                     coord_source=src, previous_number=c["cur_number"] or ""))

numbers = Counter(r["number"] for r in rows)
dups = [n for n, v in numbers.items() if v > 1]
if dups:
    raise SystemExit(f"duplicate numbers: {dups[:5]}")

with open(out, "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    w.writeheader()
    w.writerows(rows)
print(len(rows), dict(sources))
