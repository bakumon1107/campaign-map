"""当てはめ結果（reg_*）の後処理。
ページの投票区で未対応の掲示場と、どの掲示場にも当たらなかった点を、近い順に組み合わせる（500m以内）。
掲示場ごとに、略図由来の位置・基準座標とのずれ・判定を出す。

usage: python3 resolve.py reg_prefix compare.csv out.csv
判定:
  ok          : 略図の位置と現座標が 80m 以内
  shift       : 80〜150m（同じ番地に重なっていた等。略図の位置のほうが細かい）
  far         : 150m 以上（現座標が大きく外れている）
  new         : 現座標なし（新規・移設）。略図の位置が取れた
  unresolved  : 略図の点と対応できなかった
"""
import csv
import math
import sys

reg, compare_path, out = sys.argv[1:4]
LAT0 = 33.58
KX = 111320 * math.cos(math.radians(LAT0))
KY = 110574
MAX_ORPHAN = 500.0


def dist(lat1, lng1, lat2, lng2):
    return math.hypot((lng1 - lng2) * KX, (lat1 - lat2) * KY)


boards = list(csv.DictReader(open(reg + "_boards.csv", encoding="utf-8")))
dots = list(csv.DictReader(open(reg + "_dots.csv", encoding="utf-8")))
comp = {f"{r['precinct_name']}-{r['precinct_no']}-{r['board_no']}": r
        for r in csv.DictReader(open(compare_path, encoding="utf-8"))}
by_number = {b["number"]: b for b in boards}

# 現座標（なければ住所検索）を基準位置にする
def prior(b):
    if b["cur_lat"]:
        return float(b["cur_lat"]), float(b["cur_lng"])
    if b["gsi_lat"]:
        return float(b["gsi_lat"]), float(b["gsi_lng"])
    return None


resolved = {}
for b in boards:
    if b["map_lat"]:
        resolved[b["number"]] = (float(b["map_lat"]), float(b["map_lng"]), "matched")

# ページごとに、未対応の点 × そのページの投票区で未対応の掲示場
pages = {}
for d in dots:
    if d["reliable"] != "True":
        continue
    pages.setdefault((d["pdf"], d["page"], d["page_precinct"]), []).append(d)
for (pdf, page, precinct), ds in pages.items():
    orphans = [d for d in ds if not d["matched"]]
    cands = [b for b in boards if b["number"].rsplit("-", 1)[0] == precinct and b["number"] not in resolved]
    pairs = []
    for d in orphans:
        for b in cands:
            p = prior(b)
            if p is None:
                continue
            pairs.append((dist(float(d["lat"]), float(d["lng"]), *p), id(d), d, b))
    pairs.sort(key=lambda x: x[0])
    used_d = set()
    for m, did, d, b in pairs:
        if m > MAX_ORPHAN:
            break
        if did in used_d or b["number"] in resolved:
            continue
        used_d.add(did)
        resolved[b["number"]] = (float(d["lat"]), float(d["lng"]), "orphan")

rows = []
for b in boards:
    c = comp.get(b["number"], {})
    r = resolved.get(b["number"])
    cur = (float(b["cur_lat"]), float(b["cur_lng"])) if b["cur_lat"] else None
    if r is None:
        verdict, dev = "unresolved", ""
    elif cur is None:
        verdict, dev = "new", ""
    else:
        dev = round(dist(r[0], r[1], *cur), 1)
        verdict = "ok" if dev < 80 else ("shift" if dev < 150 else "far")
    rows.append(dict(ward=b["ward"], number=b["number"], address=b["address"], name=b["name"],
                     compare=c.get("verdict", ""), cur_number=c.get("cur_number", ""),
                     cur_lat=b["cur_lat"], cur_lng=b["cur_lng"],
                     map_lat=round(r[0], 7) if r else "", map_lng=round(r[1], 7) if r else "",
                     map_source=r[2] if r else "", map_vs_current_m=dev,
                     gsi_lat=b["gsi_lat"], gsi_lng=b["gsi_lng"], gsi_level=b["gsi_level"],
                     verdict=verdict))

with open(out, "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    w.writeheader()
    w.writerows(rows)

from collections import Counter
print(Counter(r["verdict"] for r in rows))
print(Counter((r["ward"], r["verdict"]) for r in rows if r["verdict"] in ("far", "unresolved")))
