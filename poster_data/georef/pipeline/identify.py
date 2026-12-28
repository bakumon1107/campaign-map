"""ラベルで特定した略図の点から、掲示場の位置を求める。
usage: python3 identify.py labels.json official.csv resolved.csv out_prefix

1. ラベル「(投票区番号-掲示場番号)」を、その左上にある青い点に結びつける
2. ページごとに、特定できた点の画素位置と事前の座標（元データ・住所検索）から
   北が上・縦横同じ縮尺の変換を、外れ値に強いやり方で求める
3. 掲示場ごとに、写っている全ページの位置の中央値を取る

出力:
  <out>_obs.csv    : 点の観測（ページ・画素・ラベル・変換後の座標・残差）
  <out>_pages.csv  : ページごとの変換と当てはまり
  <out>_boards.csv : 掲示場ごとの位置
"""
import csv
import json
import math
import os
import re
import sys
from collections import defaultdict

import numpy as np

labels_path, official_path, resolved_path, out = sys.argv[1:5]
ocr_path = sys.argv[5] if len(sys.argv) > 5 else None
ppi_path = sys.argv[6] if len(sys.argv) > 6 else None

# 略図の地図画像は縦横で違う倍率で貼られている（pdfimages -list の x-ppi と y-ppi が違う）。
# ページ画素の縦1画素あたりの距離は、横1画素の yppi/xppi 倍。ページで一番大きい画像の値を使う
ASPECT = {}
if ppi_path:
    best = {}
    for line in open(ppi_path, encoding="utf-8"):
        pdf_, page_, w_, h_, xppi, yppi = line.split()
        k = (pdf_, int(page_))
        area = int(w_) * int(h_)
        if area > best.get(k, (0,))[0]:
            best[k] = (area, int(xppi), int(yppi))
    ASPECT_POWER = float(os.environ.get("ASPECT_POWER", "1"))
    ASPECT = {k: (v[2] / v[1]) ** ASPECT_POWER for k, v in best.items()}
LAT0, LNG0 = 33.58, 130.37
KX = 111320 * math.cos(math.radians(LAT0))
KY = 110574
WARD = {"01-1_higashi.pdf": "東区", "02-1_hakata.pdf": "博多区", "03-1_chuou.pdf": "中央区",
        "04-1_minami.pdf": "南区", "05-1_jounan.pdf": "城南区", "06-1_sawara.pdf": "早良区",
        "07-1_nishi.pdf": "西区"}
# 点から見た「(20-7)」部分の左端・縦中央の位置（220dpi の画素）。
# 前に漢字の投票区名があるので、点より右に名前の幅だけ離れる。上下は点の右上〜右下
DX = (0, 330)
DY = (-60, 70)


# ラベル「投票区名(20-7)」は点の右下（中央区は右横のことも）。読めるのは「(20-7)」だけなので、
# 「(」の位置は点から投票区名の文字数ぶん右にずれる。文字の高さ h を単位に、実測から
#   横: 1.15 × 文字数 + 0.6、縦: 1.4（中央区は 0.2 も）
DY_MODES = {"03-1_chuou.pdf": (1.38, 0.2)}
# 組み合わせは安い順に決めるので、上限を緩めても良い組が先に取られる
MAX_COST = 15.0


def label_cost(d, lab, pdf, nchar):
    dx = lab["x0"] - d["x"]
    dy = (lab["y0"] + lab["y1"]) / 2 - d["y"]
    if not (DX[0] <= dx <= DX[1] and DY[0] <= dy <= DY[1]):
        return None
    h = max(lab["y1"] - lab["y0"], 8)
    cx = abs(dx / h - (1.15 * nchar + 0.6)) / (0.25 + 0.12 * nchar)
    cy = min(abs(dy / h - m) for m in DY_MODES.get(pdf, (1.4,))) / 0.15
    c = cx + cy
    return c if c < MAX_COST else None


def en(lat, lng):
    return (lng - LNG0) * KX, (lat - LAT0) * KY


def latlng(e, n):
    return LAT0 + n / KY, LNG0 + e / KX


def page_en(s, a, b, q, x, y, r=0.0):
    """ページ画素 → (E, N)。r は傾き（geo.page_to_en と同じ定義）"""
    u, v = s * x, -s * q * y
    if r:
        u, v = math.cos(r) * u - math.sin(r) * v, math.sin(r) * u + math.cos(r) * v
    return u + a, v + b


official = {}
official_name = {}
for r in csv.DictReader(open(official_path, encoding="utf-8")):
    official[(r["ward"], int(r["precinct_no"]), int(r["board_no"]))] = r
    official_name[(r["ward"], int(r["precinct_no"]))] = r["precinct_name"]
resolved = {}
for r in csv.DictReader(open(resolved_path, encoding="utf-8")):
    p, pno, bno = r["number"].rsplit("-", 2)
    resolved[(r["ward"], int(pno), int(bno))] = r


def prior(key):
    """事前の座標と重み。元データの座標が住所検索と近ければ重く、どちらか一方なら軽く"""
    r = resolved.get(key)
    if not r:
        return None
    cur = (float(r["cur_lat"]), float(r["cur_lng"])) if r["cur_lat"] else None
    gsi = (float(r["gsi_lat"]), float(r["gsi_lng"])) if r["gsi_lat"] else None
    if cur and gsi:
        d = math.dist(en(*cur), en(*gsi))
        if d < 150:
            return en(*cur), 1.0
        return en(*cur), 0.3
    if cur:
        return en(*cur), 0.5
    if gsi:
        return en(*gsi), 0.5 if r["gsi_level"] == "block" else 0.1
    return None


data = json.load(open(labels_path, encoding="utf-8"))
ocr = json.load(open(ocr_path, encoding="utf-8")) if ocr_path else None
obs = []
assoc_stats = defaultdict(int)
for pdf, pages in data.items():
    ward = WARD[pdf]
    for pg in pages:
        dots = pg["dots"]
        if ocr is not None:
            pg["labels"] = ocr.get(pdf, {}).get(str(pg["page"]), [])
        # 一覧にない番号（誤読）は最初から除く
        pg["labels"] = [l for l in pg["labels"]
                        if (ward, *map(int, l["code"].split("-"))) in official]
        used = set()
        cands = []
        for li, lab in enumerate(pg["labels"]):
            nchar = len(official_name[(ward, int(lab["code"].split("-")[0]))])
            for di, d in enumerate(dots):
                c = label_cost(d, lab, pdf, nchar)
                if c is not None:
                    cands.append((c, li, di))
        cands.sort()
        used_l = set()
        for _, li, di in cands:
            if li in used_l or di in used:
                continue
            used_l.add(li)
            used.add(di)
            lab, d = pg["labels"][li], dots[di]
            pno, bno = map(int, lab["code"].split("-"))
            key = (ward, pno, bno)
            if key not in official:
                assoc_stats["label_not_in_list"] += 1
                continue
            obs.append(dict(pdf=pdf, page=pg["page"], ward=ward, pno=pno, bno=bno, x=d["x"], y=d["y"],
                            dx=round(lab["x0"] - d["x"]), dy=round((lab["y0"] + lab["y1"]) / 2 - d["y"]),
                            raw=lab["raw"]))
        assoc_stats["labels"] += len(pg["labels"])
        assoc_stats["labels_without_dot"] += len(pg["labels"]) - len(used_l)
        assoc_stats["dots"] += len(dots)
        assoc_stats["dots_without_label"] += len(dots) - len(used)
print(dict(assoc_stats))

# 同じページで同じ掲示場が2回読まれたら（誤読）両方捨てる
dup = defaultdict(list)
for o in obs:
    dup[(o["pdf"], o["page"], o["ward"], o["pno"], o["bno"])].append(o)
obs = [o for k, v in dup.items() if len(v) == 1 for o in v]


def fit(points):
    """points: [(x, y, e, n, w)] → s, a, b（E = s*x + a, N = -s*y + b）。
    2点ずつで変換を作り、80m以内に入る重みの合計が最大のものを選んでから、IRLS（Huber 40m）で仕上げる"""
    P = np.array(points, dtype=float)
    best, best_score = None, -1
    for i in range(len(P)):
        for j in range(i + 1, len(P)):
            dxy = math.hypot(P[j, 0] - P[i, 0], P[j, 1] - P[i, 1])
            if dxy < 20:
                continue
            s = math.hypot(P[j, 2] - P[i, 2], P[j, 3] - P[i, 3]) / dxy
            if not (0.2 < s < 20):
                continue
            a = P[i, 2] - s * P[i, 0]
            b = P[i, 3] + s * P[i, 1]
            r = np.hypot(s * P[:, 0] + a - P[:, 2], -s * P[:, 1] + b - P[:, 3])
            score = P[r < 80, 4].sum()
            if score > best_score:
                best_score, best = score, (s, a, b)
    if best is None:
        return None, None
    s, a, b = best
    r = np.hypot(s * P[:, 0] + a - P[:, 2], -s * P[:, 1] + b - P[:, 3])
    inl = r < 80
    if inl.sum() < 3:
        return None, None
    w = np.where(inl, P[:, 4], 0.0)
    for _ in range(20):
        A = np.zeros((2 * len(P), 3))
        A[0::2, 0], A[0::2, 1] = P[:, 0], 1
        A[1::2, 0], A[1::2, 2] = -P[:, 1], 1
        y = np.empty(2 * len(P))
        y[0::2], y[1::2] = P[:, 2], P[:, 3]
        W = np.repeat(np.sqrt(w), 2)
        sol = np.linalg.lstsq(A * W[:, None], y * W, rcond=None)[0]
        res = (A @ sol - y).reshape(-1, 2)
        r = np.hypot(res[:, 0], res[:, 1])
        w = np.where(r < 150, P[:, 4] * np.where(r < 40, 1.0, 40 / np.maximum(r, 1e-9)), 0.0)
    return sol, r


by_page = defaultdict(list)
for o in obs:
    by_page[(o["pdf"], o["page"])].append(o)
# 誤読の直し: 「(」が読めていないラベルは、「(」を「1」と読んだ（先頭の1を取る）か、
# 「1」が落ちた（先頭に1を足す）かもしれない。ページで多数派の投票区番号に合う候補を選ぶ。
# そのうえで、ページに2回以上出てくる投票区の番号だけを残す
def alternatives(o):
    alts = [o["pno"]]
    if not re.search(r"\(\s*\d", o["raw"]):
        if o["pno"] >= 10 and str(o["pno"]).startswith("1"):
            alts.append(int(str(o["pno"])[1:]))
        if o["pno"] < 10:
            alts.append(int("1" + str(o["pno"])))
    return [p for p in alts if (o["ward"], p, o["bno"]) in official]


dropped = 0
for k, os_ in by_page.items():
    support = defaultdict(float)
    for o in os_:
        alts = alternatives(o)
        for i, p in enumerate(alts):
            support[p] += 1.0 if i == 0 else 0.5
    for o in os_:
        alts = alternatives(o)
        if alts:
            o["pno"] = max(alts, key=lambda p: support[p])
    cnt = defaultdict(int)
    for o in os_:
        cnt[o["pno"]] += 1
    # 直したあとで同じ掲示場が2回出たら両方捨てる
    seen = defaultdict(int)
    for o in os_:
        seen[(o["pno"], o["bno"])] += 1
    keep = [o for o in os_ if cnt[o["pno"]] >= 2 and seen[(o["pno"], o["bno"])] == 1]
    dropped += len(os_) - len(keep)
    by_page[k] = keep
for os_ in by_page.values():
    for o in os_:
        o["src"] = "label"

# 番号が読めなかった点は、前回の点の並びによる照合（reg_dots.csv、100dpi）で特定できていれば、
# 位置合わせの目印に加える。同じ点・同じ掲示場が番号で特定済みなら番号を優先する
PREV_SCALE = 2.2
# 点の並びの照合は、地図会社のロゴ（PASCO・GeoTechnologies の青い印）や、ラベルの文字にかかった
# 青い欠片も「点」として拾っていた（早良区 37 の 19-7、東区 33 の 13-4、早良区 19 の 8-2）。
# 220dpi の点の検出（labels.json）に、ページの点の面積の中央値の半分以上の点として見つかるものだけを使う
FULL_DOT_PX = 10
full_dots = {}
for pdf_, pages_ in data.items():
    for pg_ in pages_:
        ds = pg_["dots"]
        if ds:
            med = float(np.median([d_["area"] for d_ in ds]))
            full_dots[(pdf_, pg_["page"])] = [(d_["x"], d_["y"]) for d_ in ds if d_["area"] >= 0.5 * med]
added = 0
rejected_pattern = 0
for d in csv.DictReader(open("reg_dots.csv", encoding="utf-8")):
    if not d["matched"] or d["reliable"] != "True":
        continue
    name, pno, bno = d["matched"].rsplit("-", 2)
    ward = WARD[d["pdf"]]
    key = (ward, int(pno), int(bno))
    if key not in official:
        continue
    page = int(d["page"])
    x, y = float(d["x"]) * PREV_SCALE, float(d["y"]) * PREV_SCALE
    if not any(math.hypot(fx - x, fy - y) < FULL_DOT_PX for fx, fy in full_dots.get((d["pdf"], page), [])):
        rejected_pattern += 1
        continue
    os_ = by_page[(d["pdf"], page)]
    if any(math.hypot(o["x"] - x, o["y"] - y) < 8 or (o["pno"], o["bno"]) == key[1:] for o in os_):
        continue
    os_.append(dict(pdf=d["pdf"], page=page, ward=ward, pno=key[1], bno=key[2], x=x, y=y, dx="", dy="",
                    raw="", src="pattern"))
    added += 1
print("added pattern-matched dots", added, "rejected (not a full-size dot)", rejected_pattern)

# 目で読んだ点（OCR がラベルを読めなかったページ用）。MANUAL_OBS = JSON
# [{"pdf", "page", "pno", "bno", "x", "y"[, "ward"][, "force"]}, ...]（x, y は 220dpi のページ画素）。
# 同じページ・同じ掲示場の自動の読みより優先する。同じ位置（12 画素以内）にある自動の読みは
# 誤読（例: 37-1 を 37-7 と読む）とみなして消す
manual_path = os.environ.get("MANUAL_OBS")
if manual_path:
    n_manual = 0
    for m in json.load(open(manual_path, encoding="utf-8")):
        ward = m.get("ward") or WARD[m["pdf"]]
        key = (ward, int(m["pno"]), int(m["bno"]))
        if key not in official:
            print("manual obs not in official list:", m)
            continue
        page = int(m["page"])
        os_ = by_page[(m["pdf"], page)]
        mx, my = float(m["x"]), float(m["y"])
        os_[:] = [o for o in os_ if (o["ward"], o["pno"], o["bno"]) != key
                  and math.hypot(o["x"] - mx, o["y"] - my) >= 12]
        os_.append(dict(pdf=m["pdf"], page=page, ward=ward, pno=key[1], bno=key[2], x=float(m["x"]),
                        y=float(m["y"]), dx="", dy="", raw=f"({key[1]}-{key[2]})", src="label",
                        force=bool(m.get("force"))))
        n_manual += 1
    print("manual dots", n_manual)
obs = [o for os_ in by_page.values() for o in os_]
print("dropped (rare precinct on page)", dropped)
page_rows = []
positions = defaultdict(list)
page_fit = {}

# 道の形で合わせたページ変換（road_align.py）。一致の山がはっきりしていて、縮尺が探索の端でないものを使う
ROAD = {}
ROT = {}  # 傾いた略図のページ変換の傾き r（ラジアン、geo.page_to_en と同じ定義）
road_dir = os.environ.get("ROAD_DIR")
if road_dir:
    for fn in os.listdir(road_dir):
        if not fn.endswith(".json"):
            continue
        stem = fn[:-5]
        pdf_, page_ = stem.rsplit("-", 1)
        log = open(os.path.join(road_dir, stem + ".log"), encoding="utf-8").read()
        m = re.search(r"best score ([\d.]+) scale x([\d.]+) aspect x([\d.]+) .* second peak ([\d.]+)", log)
        if not m:
            continue
        score, fs, fq, second = map(float, m.groups())
        if score - second < 0.02 or not (0.86 < fs < 1.14) or not (0.91 < fq < 1.09):
            continue
        t = json.load(open(os.path.join(road_dir, fn), encoding="utf-8"))
        ROAD[(pdf_ + ".pdf", int(page_))] = (t["s"], t["a"], t["b"], t["q"])
    print("road-aligned pages", len(ROAD))
# 街区番号などで合わせたページ変換（blocknum.py → road_align.py で仕上げ）。PAGE_FITS = CSV（pdf,page,json）
fits_path = os.environ.get("PAGE_FITS")
if fits_path:
    for r in csv.DictReader(open(fits_path, encoding="utf-8")):
        t = json.load(open(os.path.join(os.path.dirname(os.path.abspath(fits_path)), r["json"]), encoding="utf-8"))
        ROAD[(r["pdf"], int(r["page"]))] = (t["s"], t["a"], t["b"], t["q"])
        if t.get("r"):
            ROT[(r["pdf"], int(r["page"]))] = t["r"]
    print("pages with fitted transform", len(ROAD), "rotated", len(ROT))
# 地図と照合していないページの仮の変換を固定する。PAGE_FROZEN = CSV（pdf,page,s,a,b,q）。
# 仮の変換は元データ・住所検索の座標に合わせて毎回求め直すので、点の読みを直す（manual_obs）と
# 元データの誤差まで拾ってページ全体が数十 m ずれる。目で確かめた版の変換に固定してデグレを防ぐ
FROZEN = {}
frozen_path = os.environ.get("PAGE_FROZEN")
if frozen_path:
    for r in csv.DictReader(open(frozen_path, encoding="utf-8")):
        FROZEN[(r["pdf"], int(r["page"]))] = (float(r["s"]), float(r["a"]), float(r["b"]), float(r["q"]))
    print("pages with frozen provisional transform", len(FROZEN))
# 略図の挿入図（別縮尺の小さな地図）。PAGE_INSETS = CSV（pdf,page,x0,y0,x1,y1,json）。
# 範囲（ページ画素）の中の点には、本図の変換でなく挿入図の変換をかける
INSETS = defaultdict(list)
insets_path = os.environ.get("PAGE_INSETS")
if insets_path:
    for r in csv.DictReader(open(insets_path, encoding="utf-8")):
        t = json.load(open(os.path.join(os.path.dirname(os.path.abspath(insets_path)), r["json"]), encoding="utf-8"))
        box = tuple(float(r[k]) for k in ("x0", "y0", "x1", "y1"))
        INSETS[(r["pdf"], int(r["page"]))].append((box, (t["s"], t["a"], t["b"], t["q"])))
    print("insets", sum(len(v) for v in INSETS.values()))


def inset_of(pdf, page, x, y):
    for (x0, y0, x1, y1), t in INSETS.get((pdf, page), ()):
        if x0 <= x <= x1 and y0 <= y <= y1:
            return t
    return None


for (pdf, page), os_ in sorted(by_page.items()):
    q = ASPECT.get((pdf, page), 1.0)
    pts = []
    for o in os_:
        p = prior((o["ward"], o["pno"], o["bno"]))
        o["prior"] = p
        if p and not inset_of(pdf, page, o["x"], o["y"]):
            pts.append((o["x"], o["y"] * q, p[0][0], p[0][1], p[1]))
    sol, r = fit(pts) if len(pts) >= 3 else (None, None)
    if (pdf, page) in FROZEN and (pdf, page) not in ROAD:
        s_, a_, b_, q = FROZEN[(pdf, page)]
        sol = (s_, a_, b_)
        r = np.array([math.dist(page_en(s_, a_, b_, q, x, yq / q), (pe, pn)) for x, yq, pe, pn, _ in pts]) \
            if pts else np.array([0.0])
    if sol is None and (pdf, page) in ROAD:
        # 住所と照合できる点が少なくても、位置合わせを確かめたページ変換があればそれを使う
        sol, r = ROAD[(pdf, page)][:3], np.array([0.0])
    if sol is None:
        page_rows.append(dict(pdf=pdf, page=page, n=len(os_), used=len(pts), scale="", median_resid="", ok=False))
        continue
    s, a, b = sol
    med = float(np.median(r[r < 150])) if (r < 150).any() else 999
    # 事前の座標には 30〜60m の誤差があるので、中央値 90m までは受け入れる
    ok = 0.2 < s < 20 and med < 90 and (r < 80).sum() >= 3
    road = (pdf, page) in ROAD
    if road:
        # 道の形で合わせた変換に置き換える。複数ページに載る掲示場では、こちらを優先する（med を小さく）
        s, a, b, q = ROAD[(pdf, page)]
        med, ok = 1.0, True
    page_rows.append(dict(pdf=pdf, page=page, n=len(os_), used=len(pts), scale=round(s, 4),
                          median_resid=round(med, 1), ok=ok, aspect=round(q, 3), a=a, b=b, road=road))
    cnt = defaultdict(int)
    for o in os_:
        cnt[o["pno"]] += 1
    main_pno = max(cnt, key=cnt.get)
    for o in os_:
        ins = inset_of(pdf, page, o["x"], o["y"])
        if ins:
            e, n = ins[0] * o["x"] + ins[1], -ins[0] * o["y"] * ins[3] + ins[2]
        else:
            e, n = page_en(s, a, b, q, o["x"], o["y"], ROT.get((pdf, page), 0.0) if road else 0.0)
        o["lat"], o["lng"] = latlng(e, n)
        o["resid"] = round(math.dist((e, n), o["prior"][0]), 1) if o["prior"] else ""
        o["page_ok"] = ok
        o["scale"] = s
        o["main"] = o["pno"] == main_pno
        # 隣の区の掲示場が描き込まれていることがある（投票区番号は区ごと）。
        # PDFの区として大きく外れ、別の区の同じ番号なら近いときは、そちらに付け替える
        if o["resid"] != "" and o["resid"] > 300 and not o.get("force"):
            for w in set(WARD.values()) - {o["ward"]}:
                p = prior((w, o["pno"], o["bno"]))
                if p and math.dist((e, n), p[0]) < 150:
                    o["ward"], o["resid"], o["main"] = w, round(math.dist((e, n), p[0]), 1), False
                    o["reassigned"] = True
                    break
        # 事前座標から150m以上離れた観測は、そのページの主な投票区のものだけ使う（誤読・取り違え対策）。
        # manual_obs で "force": true を付けた点は、主な投票区でなくても使う
        # （ページの主な投票区が同数で別の区に決まったとき用。付けない点は従来どおり）
        if ok and (o["resid"] == "" or o["resid"] < 150 or o["main"] or o.get("force")):
            positions[(o["ward"], o["pno"], o["bno"])].append((e, n, med, o["src"], o["main"]))
    if ok:
        page_fit[(pdf, page)] = (s, a, b, q, med, sorted(cnt))

# 番号が読めず、前回の照合でも特定されていない点（残りの点）を、そのページの投票区で
# まだ略図の位置がない掲示場と、事前の座標から近い順に組み合わせる（80m以内・1対1）
ORPHAN_M = 80
dots_by_page = {(pdf, pg["page"]): pg["dots"] for pdf, pages in data.items() for pg in pages}
orphans = 0
for (pdf, page), (s, a, b, q, med, pnos) in sorted(page_fit.items()):
    ward = WARD[pdf]
    taken = by_page[(pdf, page)]
    free = [d for d in dots_by_page.get((pdf, page), [])
            if not any(math.hypot(o["x"] - d["x"], o["y"] - d["y"]) < 8 for o in taken)]
    cands = []
    for key in official:
        if key[0] != ward or key[1] not in pnos:
            continue
        if any(p[3] in ("label", "pattern") for p in positions.get(key, [])):
            continue
        pr = prior(key)
        if not pr:
            continue
        for i, d in enumerate(free):
            e, n = page_en(s, a, b, q, d["x"], d["y"], ROT.get((pdf, page), 0.0))
            dd = math.dist((e, n), pr[0])
            if dd < ORPHAN_M:
                cands.append((dd, i, key, e, n))
    used_d, used_k = set(), set()
    for dd, i, key, e, n in sorted(cands):
        if i in used_d or key in used_k:
            continue
        used_d.add(i)
        used_k.add(key)
        positions[key].append((e, n, med, "orphan"))
        orphans += 1
print("orphan dots assigned", orphans)

board_rows = []
for key, r in official.items():
    ps = positions.get(key, [])
    # 番号で特定した観測があればそれだけを使う。なければ前回の照合による観測
    # 優先: 番号で特定 > 前回の照合で特定 > 残りの点との組み合わせ
    src = ""
    for kind in ("label", "pattern", "orphan"):
        sel = [p for p in ps if p[3] == kind]
        if sel:
            src, ps = kind, sel
            break
    row = dict(ward=key[0], precinct_no=key[1], precinct_name=r["precinct_name"], board_no=key[2],
               address=r["address"], name=r["name"], pages=len(ps), lat="", lng="", spread_m="", src=src)
    if ps:
        if len(ps) >= 3:
            E = np.median([p[0] for p in ps])
            N = np.median([p[1] for p in ps])
        else:
            # 2ページ以下なら、当てはまりの良いページ（残差の中央値が小さい）の位置を使う。
            # 照合済みのページどうし（残差が同じ）なら、その投票区を主に描いたページを優先する
            # （隣の投票区のページの端に描かれた点は、縮尺の誤差が大きく、取り違えも多い）
            E, N = min(ps, key=lambda p: (p[2], not (len(p) > 4 and p[4])))[:2]
        row["lat"], row["lng"] = (round(v, 7) for v in latlng(E, N))
        row["spread_m"] = round(max(math.dist((p[0], p[1]), (E, N)) for p in ps), 1)
    board_rows.append(row)


def write(path, rows):
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()), extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)


write(out + "_obs.csv", [{"lat": "", "lng": "", "resid": "", "page_ok": False, "scale": "", "main": "",
                          "reassigned": False, **o, "prior": ""}
                         for o in obs])
write(out + "_pages.csv", page_rows)
write(out + "_boards.csv", board_rows)
print("obs", len(obs), "pages", len(page_rows), "pages ok", sum(1 for p in page_rows if p["ok"]),
      "boards located", sum(1 for b in board_rows if b["lat"]), "/", len(board_rows))
