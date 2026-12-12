"""選管一覧（official.csv）と現データ（福岡市_normalized.csv）を突き合わせる。

対応の取り方（区の中で、上から順に）:
  1. 住所＋名称が一致（表記ゆれは正規化）
  2. 投票区名＋番号が一致し、住所が一致（名称だけ変わった）
  3. 投票区名＋番号が一致し、名称が一致（住所の表記だけ変わった）
  4. 住所だけ一致（同じ投票区内）
残った選管一覧の行は「新規・移設」、残った現データの行は「廃止・移設前」。

出力: compare.csv（選管一覧の各行に、対応する現データの行と判定を付けたもの）、compare-removed.csv
"""
import csv
import re
import sys
import unicodedata
from collections import Counter

official_path, current_path, out = sys.argv[1:4]

KANJI = "〇一二三四五六七八九"
NAME_FIX = {"日佐": "曰佐", "桶井川": "樋井川"}


def nfkc(s):
    return unicodedata.normalize("NFKC", s).strip()


def norm_addr(s):
    s = nfkc(s).replace(" ", "").replace("　", "")
    s = re.sub(r"^福岡市", "", s)
    s = re.sub(r"(地先|付近|先)$", "", s)
    s = s.replace("番地", "番").replace("大字", "").replace("日佐", "曰佐")
    s = re.sub(r"(\d+)丁目", lambda m: "".join(KANJI[int(d)] for d in m.group(1)) + "丁目", s)
    s = re.sub(r"(\d+)号$", r"\1", s)
    return s


def norm_name(s):
    s = nfkc(s)
    s = re.sub(r"[\s・()（）]", "", s)
    return s.replace("日佐", "曰佐")


def parse_number(number):
    n = nfkc(number)
    m = re.match(r"^(.*?)[-]?(\d+)$", n)
    if not m:
        return None, None
    head = re.sub(r"第(\d)", lambda mm: "第" + KANJI[int(mm.group(1))], m.group(1))
    name = re.sub(r"[-\d]+$", "", head).rstrip("-")
    return NAME_FIX.get(name, name), int(m.group(2))


official = list(csv.DictReader(open(official_path, encoding="utf-8")))
current = list(csv.DictReader(open(current_path, encoding="utf-8")))
for c in current:
    c["_ward"] = c["district"].replace("福岡市", "")
    c["_precinct"], c["_board"] = parse_number(c["number"])
    c["_addr"], c["_name"] = norm_addr(c["address"]), norm_name(c["name"])
for o in official:
    o["_addr"], o["_name"] = norm_addr(o["address"]), norm_name(o["name"])

used = set()
match = {}


def run(step, keyfn_o, keyfn_c):
    index = {}
    for i, c in enumerate(current):
        if i not in used:
            index.setdefault(keyfn_c(c), []).append(i)
    for j, o in enumerate(official):
        if j in match:
            continue
        for i in index.get(keyfn_o(o), []):
            if i not in used:
                used.add(i)
                match[j] = (i, step)
                break


run("same", lambda o: (o["ward"], o["_addr"], o["_name"]), lambda c: (c["_ward"], c["_addr"], c["_name"]))
run("name_changed", lambda o: (o["ward"], o["precinct_name"], int(o["board_no"]), o["_addr"]),
    lambda c: (c["_ward"], c["_precinct"], c["_board"], c["_addr"]))
run("address_notation", lambda o: (o["ward"], o["precinct_name"], int(o["board_no"]), o["_name"]),
    lambda c: (c["_ward"], c["_precinct"], c["_board"], c["_name"]))
run("name_changed", lambda o: (o["ward"], o["precinct_name"], o["_addr"]),
    lambda c: (c["_ward"], c["_precinct"], c["_addr"]))

rows = []
for j, o in enumerate(official):
    i, step = match.get(j, (None, "new_or_moved"))
    c = current[i] if i is not None else None
    renumbered = c is not None and (c["_precinct"], c["_board"]) != (o["precinct_name"], int(o["board_no"]))
    rows.append({k: v for k, v in o.items() if not k.startswith("_")} | {
        "cur_number": c["number"] if c else "",
        "cur_address": c["address"] if c else "",
        "cur_name": c["name"] if c else "",
        "lat": c["lat"] if c else "",
        "long": c["long"] if c else "",
        "renumbered": "yes" if renumbered else "",
        "verdict": step,
    })
removed = [{k: v for k, v in c.items() if not k.startswith("_")} for i, c in enumerate(current) if i not in used]

with open(out, "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    w.writeheader()
    w.writerows(rows)
with open(out.replace(".csv", "-removed.csv"), "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=list(removed[0].keys()))
    w.writeheader()
    w.writerows(removed)

print("判定:", Counter(r["verdict"] for r in rows))
print("番号が変わったもの:", sum(1 for r in rows if r["renumbered"]))
print("新規・移設（区別）:", Counter(r["ward"] for r in rows if r["verdict"] == "new_or_moved"))
print("現データにだけあるもの（区別）:", Counter((r["district"], "座標なし" if not r["lat"] else "座標あり") for r in removed))
