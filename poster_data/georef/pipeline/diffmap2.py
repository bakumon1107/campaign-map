"""前回のソース（v1）と今回のソースを地図で見比べる HTML を作る（diffmap.template.html を使う）。
要確認（review.csv）は、今の座標 → 採用しなかった略図の候補 を紫の点線で示す。
usage: python3 diffmap2.py source_v1.csv source_v2.csv review.csv out.html
"""
import csv
import json
import math
import sys

v1_path, v2_path, review_path, out = sys.argv[1:5]
K = 111320 * math.cos(math.radians(33.58))
SRC = {"map_label": "略図・番号で特定", "map": "略図・点の並びで特定", "current": "元データの座標", "gsi": "住所検索"}


def dist(a, b):
    return math.hypot((a[1] - b[1]) * K, (a[0] - b[0]) * 110574)


v1 = {r["number"]: r for r in csv.DictReader(open(v1_path, encoding="utf-8"))}
review = {r["number"]: r for r in csv.DictReader(open(review_path, encoding="utf-8"))}
pairs = []
for r in csv.DictReader(open(v2_path, encoding="utf-8")):
    o = v1[r["number"]]
    p = [float(r["lat"]), float(r["long"])]
    op = [float(o["lat"]), float(o["long"])]
    item = dict(n=r["number"], a=r["address"], nm=r["name"], s=r["coord_source"],
                v=f"前回: {SRC.get(o['coord_source'], o['coord_source'])}", p=p,
                on=o["number"], oa=o["address"], onm=o["name"], o=op, d=round(dist(p, op)))
    pairs.append(item)
    rv = review.get(r["number"])
    if rv:
        cand = [float(rv["map_lat"]), float(rv["map_lng"])]
        pairs.append(dict(n=r["number"], a=r["address"], nm=r["name"], s=rv["map_src"],
                          v="要確認: 採用しなかった略図の候補", p=cand, on=r["number"], oa=r["address"],
                          onm=r["name"], o=p, d=round(dist(p, cand)), g=1))

data = json.dumps(dict(pairs=pairs, removed=[]), ensure_ascii=False)
html = open(__file__.replace("diffmap2.py", "diffmap.template.html"), encoding="utf-8").read()
html = (html.replace("/*DATA*/null", data)
        .replace("福岡市 掲示場 新旧比較", "福岡市 掲示場 位置の精度向上（前回 → 今回）")
        .replace("元データ（参院選2025ベース）", "前回の位置")
        .replace("新データ（選管2026一覧）", "今回の位置")
        .replace("推定の対応（住所・名称が変わったもの。近い順に300m以内）", "要確認: 今の位置 → 採用しなかった略図の候補")
        .replace('<option value="map">略図（map）</option>',
                 '<option value="map_label">略図・番号で特定</option><option value="map">略図・点の並びで特定</option>')
        .replace("const SRC = { map: \"略図の点\",", "const SRC = { map_label: \"略図・番号で特定\", map: \"略図・点の並びで特定\",")
        .replace('(p.g ? "推定 " : "")', '(p.g ? "要確認 " : "")')
        .replace("推定 ${nGuess}件", "要確認 ${nGuess}件")
        .replace('${p.g ? "（推定）" : ""}', '${p.g ? "（今の位置）" : "（前回）"}')
        .replace('新: ${esc(p.n)}', '${p.g ? "略図の候補" : "今回"}: ${esc(p.n)}'))
open(out, "w", encoding="utf-8").write(html)
print("pairs", len(pairs), "review", len(review))
