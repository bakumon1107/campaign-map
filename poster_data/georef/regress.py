"""採用しているページ変換の回帰チェック。変換を足したり手法を変えたら必ず回す。

usage: python3 regress.py fits.csv [--update]

fits.csv: pdf,page,json,check,method,note（パスは fits.csv のあるディレクトリから）
  json   : 採用する変換 {s,a,b,q}
  check  : 検証点 [[x, y, lat, lng, 名前], ...]
           method=blocknum なら街区番号の一致点（変換と独立）、anchor なら目で拾った目印（非独立）
各ページの検証点とのずれ（RMS・最大）を出し、基準（fits.csv と同じ所の baseline.json）より
RMS が 2m 以上悪化、または 15m 超なら NG。--update で基準を書き換える（新しいページは自動で基準に入る）。
"""
import csv
import json
import math
import os
import sys

from geo import dist_m, page_to_latlng

WORSE_M, MAX_M = 2.0, 15.0


def errors(t, pts):
    return [dist_m(*page_to_latlng(t, x, y), lat, lng) for x, y, lat, lng, *_ in pts]


def main():
    cfg = sys.argv[1]
    update = "--update" in sys.argv
    base_dir = os.path.dirname(os.path.abspath(cfg))
    baseline_path = os.path.join(base_dir, "baseline.json")
    baseline = json.load(open(baseline_path)) if os.path.exists(baseline_path) else {}
    results, ng = {}, 0
    for r in csv.DictReader(open(cfg, encoding="utf-8")):
        key = f"{r['pdf']}:{r['page']}"
        if not r["check"]:
            print(f"{key:<22} 検証点なし  {r['note']}")
            continue
        t = json.load(open(os.path.join(base_dir, r["json"])))
        pts = json.load(open(os.path.join(base_dir, r["check"]), encoding="utf-8"))
        errs = errors(t, pts)
        rms = round(math.sqrt(sum(d * d for d in errs) / len(errs)), 1)
        mx = round(max(errs), 1)
        results[key] = dict(rms=rms, max=mx)
        b = baseline.get(key)
        bad = rms > MAX_M or (b is not None and rms > b["rms"] + WORSE_M)
        ng += bad
        print(f"{key:<22} {r['method']:<8} 検証点 {len(pts):>2} RMS {rms:5.1f}m 最大 {mx:5.1f}m"
              f" | 基準 {b['rms'] if b else '-':>5} {'NG' if bad else 'OK'}  {r['note']}")
    if update or any(k not in baseline for k in results):
        merged = dict(baseline) if not update else {}
        merged.update(results if update else {k: v for k, v in results.items() if k not in baseline})
        json.dump(merged, open(baseline_path, "w"), indent=1, sort_keys=True)
        print("基準を更新しました" if update else "新しいページを基準に追加しました")
    print("NG", ng)
    sys.exit(1 if ng else 0)


if __name__ == "__main__":
    main()
