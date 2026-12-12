"""福岡市選管の掲示場一覧（Excel、区ごとに書式が違う）を1つのCSVに正規化する。
出力列: ward, precinct_no, precinct_name, board_no, address, name
usage: python3 normalize_official.py <raw_dir> <out.csv>
"""
import csv
import re
import sys
import unicodedata

import openpyxl
import xlrd

# 区ごとの列の位置。addr は住所の列（複数なら連結）。start はデータ開始行（0始まり）
WARDS = {
    "東区": dict(file="01-2_higashi.xlsx", start=2, precinct=[0], no=1, addr=[2], name=3),
    "博多区": dict(file="02-2_hakata.xlsx", start=1, precinct=[0], no=1, addr=[2, 3], name=4),
    "中央区": dict(file="03-2_chuou.xlsx", start=2, precinct=[1, 2], no=3, addr=[4], name=5),
    "南区": dict(file="04-2_minami.xls", start=3, precinct=[1], no=2, addr=[3, 4], name=5),
    "城南区": dict(file="05-2_jounan.xlsx", start=3, precinct=[0], no=1, addr=[2, 3], name=4),
    "早良区": dict(file="06-2_sawara.xlsx", start=4, precinct=[1], no=2, addr=[3, 4], name=5),
    "西区": dict(file="07-2_nishi.xls", start=2, precinct=[1], no=2, addr=[3], name=4),
}


def nfkc(s):
    return unicodedata.normalize("NFKC", str(s)).strip()


def read_rows(path):
    if path.endswith(".xls"):
        book = xlrd.open_workbook(path)
        sh = book.sheet_by_name("設置箇所一覧")
        return [[sh.cell_value(r, c) for c in range(sh.ncols)] for r in range(sh.nrows)]
    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb["設置箇所一覧"]
    return [list(row) for row in ws.iter_rows(values_only=True)]


def board_no(value):
    s = nfkc("" if value is None else value)
    m = re.search(r"(\d+)(?:\.0)?$", s)  # "1-3" → 3, "3.0" → 3, "3" → 3
    return int(m.group(1)) if m else None


def main():
    raw_dir, out = sys.argv[1], sys.argv[2]
    result = []
    for ward, cfg in WARDS.items():
        rows = read_rows(f"{raw_dir}/{cfg['file']}")
        precinct_no = 0
        name_parts = []
        current = []
        for row in rows[cfg["start"]:]:
            cell = lambda i: "" if i >= len(row) or row[i] is None else nfkc(row[i])
            no = board_no(cell(cfg["no"]))
            addr = "".join(cell(i) for i in cfg["addr"])
            if no is None or not addr:
                continue
            if no == 1:
                if current:
                    result.extend(finish(current, name_parts))
                precinct_no += 1
                name_parts = []
                current = []
            for i in cfg["precinct"]:
                name_parts.append(cell(i))
            addr = re.sub(r"^福岡市", "", addr)
            if not addr.startswith(ward):
                addr = ward + addr
            current.append(dict(ward=ward, precinct_no=precinct_no, board_no=no,
                                address=addr, name=cell(cfg["name"])))
        if current:
            result.extend(finish(current, name_parts))
    with open(out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["ward", "precinct_no", "precinct_name", "board_no", "address", "name"])
        w.writeheader()
        w.writerows(result)
    by_ward = {}
    for r in result:
        by_ward[r["ward"]] = by_ward.get(r["ward"], 0) + 1
    print(len(result), by_ward)


def finish(rows, name_parts):
    parts = [p for p in name_parts if not re.fullmatch(r"[\d.\s]*", p)]
    # 行ごとに同じ投票区名が入っている書式（中央区）は1つにする
    parts = [p for i, p in enumerate(parts) if p not in parts[:i]] if len(set(parts)) < len(parts) else parts
    text = "".join(parts)
    name = re.sub(r"[\d.\s]", "", text)
    for r in rows:
        r["precinct_name"] = name
    return rows


main()
