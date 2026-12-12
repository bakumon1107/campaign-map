"""前回のソース（v1）に、identify.py の位置を安全に重ねる。
usage: python3 merge.py source_v1.csv id_boards.csv official.csv out.csv review.csv

- 前回から 150m 未満の移動はそのまま採用
- 150m 以上は、2ページ以上の観測が 30m 以内で一致したときだけ採用（誤読・位置合わせ外れ対策）
- 採用しなかったものは前回の座標のまま残し、review.csv に出す（目で確かめる候補）
- 環境変数 ACCEPT_FAR に CSV（ward,number,reason）を渡すと、そこに書いた掲示場は距離の制限なしで
  identify の位置を採用する（review_moves と住所検索で目で確かめた大きな移動だけを書く）
- FITTED_OVER_V1=1 にすると、照合済みページで番号から特定した点は、前回が略図由来（map / map_label）でも
  500m まで採用する（v1 は点の並びの照合と仮の変換から作ったもので、照合済みページより弱い）
"""
import csv
import math
import os
import sys
from collections import Counter

v1_path, id_path, official_path, out, review_path = sys.argv[1:6]
K = 111320 * math.cos(math.radians(33.58))
ACCEPT_M = 150
CONFIRM_SPREAD_M = 30
FITTED_ACCEPT_M = 500


def dist(a, b):
    return math.hypot((a[1] - b[1]) * K, (a[0] - b[0]) * 110574)


official = list(csv.DictReader(open(official_path, encoding="utf-8")))
ident = {(r["ward"], r["precinct_no"], r["board_no"]): r for r in csv.DictReader(open(id_path, encoding="utf-8"))}
v1 = list(csv.DictReader(open(v1_path, encoding="utf-8")))
assert len(v1) == len(official)

# 番号で特定した位置の一覧（前回の位置が「別の掲示場の点」に重なっていないかを見るため）
SWAP_M = 25
SWAP_MAX_M = 300
label_pos = [((float(r["lat"]), float(r["lng"])), k) for k, r in ident.items()
             if r["lat"] and r["src"] in ("label", "orphan")]
SRC_NAME = {"label": "map_label", "pattern": "map", "orphan": "map_orphan"}

# 街区番号・道路で位置合わせを確かめたページ（identify.py の pages 出力の road 列）。
# そこで番号から特定した掲示場は、前回が略図由来でも 150m までは採用する
FITTED_OBS = set()
pages_path = id_path.replace("_boards.csv", "_pages.csv")
obs_path = id_path.replace("_boards.csv", "_obs.csv")
fitted_pages = {(r["pdf"], r["page"]) for r in csv.DictReader(open(pages_path, encoding="utf-8"))
                if r.get("road") == "True"}
for r in csv.DictReader(open(obs_path, encoding="utf-8")):
    if (r["pdf"], r["page"]) in fitted_pages and r["src"] == "label":
        FITTED_OBS.add((r["ward"], r["pno"], r["bno"]))
print("boards labelled on fitted pages", len(FITTED_OBS))
ACCEPT_FAR = set()
if os.environ.get("ACCEPT_FAR"):
    ACCEPT_FAR = {(r["ward"], r["number"]) for r in csv.DictReader(open(os.environ["ACCEPT_FAR"], encoding="utf-8"))}
    print("accept far (checked by eye)", len(ACCEPT_FAR))

rows, review = [], []
stat = Counter()
for o, r in zip(official, v1):
    assert r["number"] == f"{o['precinct_name']}-{o['board_no']}"
    row = dict(r)
    idr = ident.get((o["ward"], o["precinct_no"], o["board_no"]))
    if idr and idr["lat"]:
        new = (float(idr["lat"]), float(idr["lng"]))
        old = (float(r["lat"]), float(r["long"]))
        d = dist(new, old)
        src = SRC_NAME[idr["src"]]
        confirmed = int(idr["pages"]) >= 2 and float(idr["spread_m"] or 0) < CONFIRM_SPREAD_M
        # 80〜150m: 前回が略図で確かめた位置（map）なら食い違いなので確認に回す。未確認の座標なら採用
        verified_before = r["coord_source"] == "map" and (o["ward"], o["precinct_no"], o["board_no"]) not in FITTED_OBS
        # 前回の位置が、番号で別の掲示場と特定された点に重なっている → 前回は取り違え
        key = (o["ward"], o["precinct_no"], o["board_no"])
        # 同じ施設の別の面に2つ掲示場があることもある（簀子公園の西側と南入口）。離れすぎた入れ替えは
        # 略図の挿入図（別縮尺の小さな地図）を本図として読んだ誤りのことが多いので採らない
        swapped = idr["src"] == "label" and d < SWAP_MAX_M and any(
            k != key and dist(p, old) < SWAP_M for p, k in label_pos)
        if swapped and not (d < 80 or (d < ACCEPT_M and not verified_before) or confirmed):
            stat[(src, "swap_fixed")] += 1
        # 位置合わせを確かめたページで番号から特定した点は、ページ変換が独立に検証されているので
        # 前回が未確認の座標（current / gsi）なら大きく動いても採用する（review_moves で目で確かめる）
        # v1 の略図由来の位置（map = 点の並び、map_label = 確かめていない仮の変換）も、照合済みページの番号の読みより
        # 弱い（百道-1・高取第一-5 は v1 の位置が隣の点や 60〜100m ずれた所に残っていた）。FITTED_OVER_V1=1 で採用する
        fitted_label = key in FITTED_OBS and d < FITTED_ACCEPT_M and (
            r["coord_source"] not in ("map", "map_label") or os.environ.get("FITTED_OVER_V1") == "1")
        far_ok = (o["ward"], r["number"]) in ACCEPT_FAR
        if far_ok:
            stat[(src, "accept_far")] += 1
        if d < 80 or (d < ACCEPT_M and not verified_before) or confirmed or swapped or fitted_label or far_ok:
            row["lat"], row["long"], row["coord_source"] = idr["lat"], idr["lng"], src
            stat[(src, "moved<30" if d < 30 else "moved<150" if d < ACCEPT_M else "moved150+confirmed")] += 1
        else:
            stat[("kept", r["coord_source"])] += 1
            review.append(dict(ward=o["ward"], number=r["number"], address=r["address"], name=r["name"],
                               kept_source=r["coord_source"], kept_lat=r["lat"], kept_lng=r["long"],
                               map_lat=idr["lat"], map_lng=idr["lng"], map_src=src, pages=idr["pages"],
                               distance_m=round(d)))
    else:
        stat[("no map", r["coord_source"])] += 1
    rows.append(row)

with open(out, "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    w.writeheader()
    w.writerows(rows)
with open(review_path, "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=list(review[0].keys()))
    w.writeheader()
    w.writerows(sorted(review, key=lambda x: -x["distance_m"]))
for k, v in sorted(stat.items()):
    print(k, v)
print("coord_source", Counter(r["coord_source"] for r in rows))
print("review", len(review))
