"""掲示場の座標を「元データ / v1 / 最新」の3つで重ねて見る地図（1ファイルの HTML）を作る。

略図 PDF のページ単位で絞り込め、前後のページへ順に送れる（人の目での確認用）。
GitHub Pages などにそのまま置ける静的ファイル。地図は国土地理院タイル、描画は Leaflet（CDN）。

usage: python3 compare_map.py ORIGINAL.csv V1.csv LATEST.csv official.csv id_obs.csv checklist.csv out.html [compare.csv]
  ORIGINAL.csv : clone 時の元データ（prefecture,city,number,address,name,lat,long,...）
  V1.csv       : source_v1.csv（official.csv と同じ行順）
  LATEST.csv   : 最新の版（同じ行順。リポジトリの poster_data/sources/<県>/<市>_normalized.csv）
  official.csv : 選管一覧（ward,precinct_no,precinct_name,board_no,address,name）
  id_obs.csv   : identify.py の _obs.csv（掲示場がどのページに写っているか）
  checklist.csv: ページ単位のチェックリスト（区,PDF,ページ,投票区,...）
  compare.csv  : pipeline/compare.py の出力（official と同じ行順）。元データの旧番号 cur_number で対応づける。
                 ない場合は住所＋名称で対応づける（名称や番号が変わった掲示場は対応が取れない）
選管一覧で新設された掲示場は、元データに対応がないので「元データ」の点を出さない。
"""
import csv
import json
import math
import sys

orig_p, v1_p, latest_p, official_p, obs_p, check_p, out = sys.argv[1:8]
K = 111320 * math.cos(math.radians(33.58))


def rows(p):
    return list(csv.DictReader(open(p, encoding="utf-8-sig")))


def ll(r):
    try:
        return [round(float(r["lat"]), 7), round(float(r["long"]), 7)]
    except (KeyError, ValueError):
        return None


def dist(a, b):
    if not a or not b:
        return None
    return round(math.hypot((a[1] - b[1]) * K, (a[0] - b[0]) * 110574))


def page_key(pdf, page):
    return f"{pdf[:2]}_{page}"


official = rows(official_p)
v1 = rows(v1_p)
latest = rows(latest_p)
assert len(official) == len(v1) == len(latest), "official / v1 / latest の行数が違う"
orig = rows(orig_p)
orig_by_an = {(r["address"], r["name"]): r for r in orig}
orig_by_no = {r["number"]: r for r in orig}
comp = rows(sys.argv[8]) if len(sys.argv) > 8 else None
if comp:
    assert len(comp) == len(official), "compare.csv の行数が official と違う"

idx = {(o["ward"], o["precinct_no"], o["board_no"]): i for i, o in enumerate(official)}
pages_of = [set() for _ in official]
for r in rows(obs_p):
    i = idx.get((r["ward"], r["pno"], r["bno"]))
    if i is not None:
        pages_of[i].add(page_key(r["pdf"], r["page"]))

boards = []
for i, (o, a, b) in enumerate(zip(official, v1, latest)):
    assert a["number"] == b["number"]
    if comp:
        c = comp[i]
        cn = c["cur_number"]
        # 旧番号が元データにあればその座標、なければ compare の座標（元データに修正指示を当てたもの）
        orr = orig_by_no.get(cn) or (c if cn else None)
    else:
        orr = orig_by_an.get((b["address"], b["name"]))
    po, p1, pl = ll(orr) if orr else None, ll(a), ll(b)
    boards.append(dict(
        n=b["number"], w=o["ward"], nm=b["name"], ad=b["address"],
        # 略図 PDF のラベル（区の中で「投票区番号-番号」）
        lb=f"{o['precinct_no']}-{o['board_no']}", pn=int(o["precinct_no"]), pr=o["precinct_name"],
        o=po, v=p1, vs=a.get("coord_source", ""), l=pl, ls=b.get("coord_source", ""),
        dol=dist(po, pl), dvl=dist(p1, pl), pg=sorted(pages_of[i]),
    ))

pages = []
for r in rows(check_p):
    pages.append(dict(
        k=page_key(r["PDF"], r["ページ"]), w=r["区"], pdf=r["PDF"], page=int(r["ページ"]), pr=r["投票区"],
        st=r.get("自動判定", ""), mt=r.get("位置合わせの方法", ""), memo=r.get("精度メモ", ""),
        vis=r.get("目視チェック（重ね画像）", ""),
    ))
pages.sort(key=lambda p: (p["pdf"], p["page"]))

html = open(__file__.replace("compare_map.py", "compare_map.html"), encoding="utf-8").read()
html = html.replace("/*DATA*/", "const BOARDS=" + json.dumps(boards, ensure_ascii=False, separators=(",", ":"))
                    + ";\nconst PAGES=" + json.dumps(pages, ensure_ascii=False, separators=(",", ":")) + ";")
open(out, "w", encoding="utf-8").write(html)
print(out, "boards", len(boards), "pages", len(pages),
      "no original", sum(1 for b in boards if not b["o"]), "no page", sum(1 for b in boards if not b["pg"]))
