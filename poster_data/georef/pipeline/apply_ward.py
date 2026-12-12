"""今のソースのうち、指定した区の行だけを新しい版に置き換える（小さい区域で試すため）。
usage: python3 apply_ward.py current.csv new.csv ward out.csv
"""
import csv
import sys

cur_path, new_path, ward, out = sys.argv[1:5]
new = {r["number"]: r for r in csv.DictReader(open(new_path, encoding="utf-8"))}
rows = list(csv.DictReader(open(cur_path, encoding="utf-8")))
changed = 0
for i, r in enumerate(rows):
    if r["address"].startswith(ward):
        n = new[r["number"]]
        if (n["lat"], n["long"], n["coord_source"]) != (r["lat"], r["long"], r["coord_source"]):
            changed += 1
        rows[i] = n
with open(out, "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    w.writeheader()
    w.writerows(rows)
print(ward, "changed", changed)
