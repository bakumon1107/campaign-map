"""略図の点を、掲示場の基準座標に当てはめる（北が上・等縮尺）。

1. ページ×投票区の全組について、その投票区の掲示場の組から変換の候補を作り、
   当てはまりの良さ（その投票区の掲示場がいくつ点に当たるか＋他の投票区の当たり×0.3）を出す
2. 「ページが進むと投票区は同じか先へ進む」制約で、合計点が最大になる対応を動的計画法で決める
3. 決まった変換で、点ごとに緯度経度を出し、掲示場ごとに基準座標とのずれを出す

usage: python3 register.py dots.json official_check.csv out_prefix [pdf名の一部]
"""
import csv
import json
import math
import sys

import numpy as np

dots_path, check_path, out = sys.argv[1:4]
only = sys.argv[4] if len(sys.argv) > 4 else None

WARD_OF_PDF = {
    "01-1_higashi.pdf": "東区", "02-1_hakata.pdf": "博多区", "03-1_chuou.pdf": "中央区",
    "04-1_minami.pdf": "南区", "05-1_jounan.pdf": "城南区", "06-1_sawara.pdf": "早良区",
    "07-1_nishi.pdf": "西区",
}
LAT0, LNG0 = 33.58, 130.37
KX = 111320 * math.cos(math.radians(LAT0))
KY = 110574
TOL = 80.0                  # 当てはまったとみなす距離（m）。基準座標に数十mの誤差がある
ANGLE_TOL = math.radians(8)
SCALE_RANGE = (0.3, 20.0)   # m/px（100dpi）
OTHER_WEIGHT = 0.3


def to_xy(lat, lng):
    return ((lng - LNG0) * KX, (lat - LAT0) * KY)


def to_latlng(e, n):
    return (n / KY + LAT0, e / KX + LNG0)


# ---- 掲示場と基準座標 ----
boards = []
for r in csv.DictReader(open(check_path, encoding="utf-8")):
    has_cur = r["lat"] != ""
    gsi = r["geocode_lat"] != ""
    if has_cur and r["verdict"] in ("ok", "check"):
        lat, lng, src = float(r["lat"]), float(r["long"]), "current"
    elif gsi and r["geocode_level"] == "block":
        lat, lng, src = float(r["geocode_lat"]), float(r["geocode_long"]), "gsi"
    elif has_cur:
        lat, lng, src = float(r["lat"]), float(r["long"]), "current_weak"
    elif gsi:
        lat, lng, src = float(r["geocode_lat"]), float(r["geocode_long"]), "gsi_town"
    else:
        lat = lng = None
        src = "none"
    e, n = to_xy(lat, lng) if lat is not None else (float("nan"), float("nan"))
    number = r["number"]
    boards.append(dict(ward=r["district"].replace("福岡市", ""), number=number,
                       precinct=number.rsplit("-", 1)[0], address=r["address"], name=r["name"],
                       e=e, n=n, src=src, verdict=r["verdict"],
                       cur_lat=r["lat"], cur_lng=r["long"], gsi_lat=r["geocode_lat"],
                       gsi_lng=r["geocode_long"], gsi_level=r["geocode_level"]))


def precinct_order(p):
    # "春吉第一-1" → 1
    return int(p.rsplit("-", 1)[1])


def apply(t, D):
    s, a, b = t
    return np.stack([s * D[:, 0] + a, -s * D[:, 1] + b], 1)


def fit(D, M):
    mx, my = D[:, 0].mean(), D[:, 1].mean()
    me, mn = M[:, 0].mean(), M[:, 1].mean()
    num = ((D[:, 0] - mx) * (M[:, 0] - me) - (D[:, 1] - my) * (M[:, 1] - mn)).sum()
    den = ((D[:, 0] - mx) ** 2 + (D[:, 1] - my) ** 2).sum()
    s = num / den
    return (s, me - s * mx, mn + s * my)


def match(P, B):
    """1対1の対応（近い組から確定）。戻り値: 点ごとの (距離 or inf, 掲示場添字 or -1)"""
    d = np.sqrt(((P[:, None, :] - B[None, :, :]) ** 2).sum(-1))
    d = np.where(np.isnan(d), np.inf, d)
    dist = np.full(len(P), np.inf)
    j = np.full(len(P), -1)
    used_b = set()
    for f in np.argsort(d, axis=None):
        p, b = divmod(int(f), d.shape[1])
        if d[p, b] >= TOL:
            break
        if j[p] >= 0 or b in used_b:
            continue
        used_b.add(b)
        dist[p], j[p] = d[p, b], b
    return dist, j


def evaluate(t, D, B, prec, target):
    P = apply(t, D)
    dist, j = match(P, B)
    ok = j >= 0
    main = sum(1 for k in np.nonzero(ok)[0] if prec[j[k]] == target)
    other = int(ok.sum()) - main
    cost = float(np.where(ok, dist, TOL).sum())
    return main + OTHER_WEIGHT * other, -cost, dist, j


def best_for_precinct(D, B, prec, target, target_idx):
    """投票区 target の掲示場の組から変換の候補を作り、最良のものを返す"""
    T = B[target_idx]
    if len(T) < 2 or len(D) < 2:
        return None
    pi, pj = np.triu_indices(len(D), 1)
    dv = D[pj] - D[pi]
    dl = np.hypot(dv[:, 0], dv[:, 1])
    keep = dl > 20
    pi, pj, dv, dl = pi[keep], pj[keep], dv[keep], dl[keep]
    if len(pi) == 0:
        return None
    dang = np.arctan2(-dv[:, 1], dv[:, 0])
    bi, bj = np.nonzero(~np.eye(len(T), dtype=bool))
    bv = T[bj] - T[bi]
    bl = np.hypot(bv[:, 0], bv[:, 1])
    bang = np.arctan2(bv[:, 1], bv[:, 0])
    good = bl > 25  # 同じ地点に重なった掲示場の組は向きが決まらない
    bi, bj, bl, bang = bi[good], bj[good], bl[good], bang[good]
    if len(bi) == 0:
        return None
    # 全組み合わせ（点の組 × 掲示場の組）
    s = bl[None, :] / dl[:, None]
    da = np.abs((bang[None, :] - dang[:, None] + np.pi) % (2 * np.pi) - np.pi)
    kk, cc = np.nonzero((da < ANGLE_TOL) & (s > SCALE_RANGE[0]) & (s < SCALE_RANGE[1]))
    if len(kk) == 0:
        return None
    sc = s[kk, cc]
    a = T[bi[cc], 0] - sc * D[pi[kk], 0]
    b = T[bi[cc], 1] + sc * D[pi[kk], 1]
    # 粗い採点: 投票区の掲示場への最近傍距離が TOL 未満の点の数
    E = sc[:, None] * D[None, :, 0] + a[:, None]
    N = -sc[:, None] * D[None, :, 1] + b[:, None]
    dd = np.sqrt((E[:, :, None] - T[None, None, :, 0]) ** 2 + (N[:, :, None] - T[None, None, :, 1]) ** 2)
    rough = (np.nanmin(dd, 2) < TOL).sum(1)
    best = None
    for c in np.argsort(-rough)[:40]:
        t = (float(sc[c]), float(a[c]), float(b[c]))
        for _ in range(3):
            sc1, _c, dist, j = evaluate(t, D, B, prec, target)
            ok = j >= 0
            if ok.sum() < 2:
                break
            t2 = fit(D[ok], B[j[ok]])
            if not (SCALE_RANGE[0] < t2[0] < SCALE_RANGE[1]):
                break
            t = t2
        sc1, cost, dist, j = evaluate(t, D, B, prec, target)
        key = (sc1, cost)
        if best is None or key > best[0]:
            best = (key, t)
    return best


data = json.load(open(dots_path))
pages_out, dots_out = [], []
obs = {}

for pdf, pages in data.items():
    if only and only not in pdf:
        continue
    ward = WARD_OF_PDF[pdf]
    idx = [i for i, b in enumerate(boards) if b["ward"] == ward]
    B = np.array([[boards[i]["e"], boards[i]["n"]] for i in idx])
    prec = [boards[i]["precinct"] for i in idx]
    precincts = sorted(set(prec), key=precinct_order)
    pidx = {p: [k for k, q in enumerate(prec) if q == p] for p in precincts}
    pages = [p for p in pages if len(p["dots"]) >= 2]
    print(pdf, "pages with dots:", len(pages), "precincts:", len(precincts), flush=True)

    # 1. ページ×投票区の点数表
    table = []
    for page in pages:
        D = np.array([[d["x"], d["y"]] for d in page["dots"]])
        row = {}
        for p in precincts:
            r = best_for_precinct(D, B, prec, p, pidx[p])
            if r is not None:
                row[p] = r
        table.append((page, D, row))

    # 2. 動的計画法: ページ順に、投票区は同じか先へ。ページを「どの投票区でもない」にもできる（点 0）
    P = len(precincts)
    NEG = -1e9
    score = np.full((len(table) + 1, P + 1), NEG)  # 列 P は「まだどの投票区にも入っていない」
    back = {}
    score[0, P] = 0.0
    for i, (page, D, row) in enumerate(table):
        for prev in range(P + 1):
            if score[i, prev] <= NEG / 2:
                continue
            # このページを捨てる
            if score[i, prev] > score[i + 1, prev]:
                score[i + 1, prev] = score[i, prev]
                back[(i + 1, prev)] = (prev, None)
            # 投票区は飛ばさない: 最初は投票区0から、以降は同じか次の投票区
            options = [0] if prev == P else [prev, prev + 1]
            for q in options:
                if q >= P:
                    continue
                r = row.get(precincts[q])
                gain = r[0][0] if r is not None else 0.0
                v = score[i, prev] + gain
                if v > score[i + 1, q]:
                    score[i + 1, q] = v
                    back[(i + 1, q)] = (prev, q)
    # 復元（最後の投票区まで通ったものを優先）
    end = P - 1 if score[len(table), P - 1] > NEG / 2 else int(np.argmax(score[len(table)]))
    assign = [None] * len(table)
    state = end
    for i in range(len(table), 0, -1):
        prev, q = back.get((i, state), (state, None))
        assign[i - 1] = q
        state = prev

    # 3. 結果
    for (page, D, row), q in zip(table, assign):
        if q is None:
            pages_out.append(dict(pdf=pdf, page=page["page"], dots=len(D), precinct="", matched_main=0,
                                  matched_other=0, main_total=0, scale="", median_resid=""))
            continue
        p = precincts[q]
        if p not in row:
            pages_out.append(dict(pdf=pdf, page=page["page"], dots=len(D), precinct=p, matched_main=0,
                                  matched_other=0, main_total=len(pidx[p]), scale="", median_resid="",
                                  reliable=False))
            continue
        t = row[p][1]
        Pm = apply(t, D)
        dist, j = match(Pm, B)
        ok = j >= 0
        main = [k for k in np.nonzero(ok)[0] if prec[j[k]] == p]
        reliable = len(main) >= max(2, 0.5 * len(pidx[p]))
        resid = float(np.median(dist[ok])) if ok.any() else float("nan")
        pages_out.append(dict(pdf=pdf, page=page["page"], dots=len(D), precinct=p, matched_main=len(main),
                              matched_other=int(ok.sum()) - len(main), main_total=len(pidx[p]),
                              scale=round(t[0], 3), median_resid=round(resid, 1), reliable=reliable))
        for k in range(len(D)):
            lat, lng = to_latlng(Pm[k, 0], Pm[k, 1])
            bidx = idx[j[k]] if j[k] >= 0 else None
            dots_out.append(dict(pdf=pdf, page=page["page"], page_precinct=p, x=round(D[k, 0], 1),
                                 y=round(D[k, 1], 1), lat=round(lat, 7), lng=round(lng, 7),
                                 matched=boards[bidx]["number"] if bidx is not None else "",
                                 matched_m=round(float(dist[k]), 1) if bidx is not None else "",
                                 reliable=reliable))
            if reliable and bidx is not None:
                obs.setdefault(bidx, []).append((Pm[k, 0], Pm[k, 1], float(dist[k]), page["page"]))

boards_out = []
for i, b in enumerate(boards):
    if only and not any(b["ward"] == WARD_OF_PDF[k] for k in WARD_OF_PDF if only in k):
        continue
    o = obs.get(i, [])
    if o:
        e = float(np.median([x[0] for x in o]))
        n = float(np.median([x[1] for x in o]))
        lat, lng = to_latlng(e, n)
        dev = math.hypot(e - b["e"], n - b["n"])
    else:
        lat = lng = dev = None
    boards_out.append(dict(ward=b["ward"], number=b["number"], address=b["address"], name=b["name"],
                           prior_src=b["src"], check_verdict=b["verdict"], observations=len(o),
                           map_lat=round(lat, 7) if lat else "", map_lng=round(lng, 7) if lng else "",
                           prior_vs_map_m=round(dev, 1) if dev is not None else "",
                           cur_lat=b["cur_lat"], cur_lng=b["cur_lng"], gsi_lat=b["gsi_lat"],
                           gsi_lng=b["gsi_lng"], gsi_level=b["gsi_level"]))


def write(path, rows):
    if not rows:
        return
    keys = list(dict.fromkeys(k for r in rows for k in r))
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=keys)
        w.writeheader()
        w.writerows(rows)


write(out + "_pages.csv", pages_out)
write(out + "_dots.csv", dots_out)
write(out + "_boards.csv", boards_out)
print("pages:", len(pages_out), "reliable:", sum(1 for p in pages_out if p.get("reliable")))
print("boards observed:", sum(1 for b in boards_out if b["observations"]), "/", len(boards_out))
