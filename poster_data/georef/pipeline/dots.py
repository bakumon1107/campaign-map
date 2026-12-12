"""PPM画像から青い点（略図の掲示場マーカー）を検出して重心を出す。標準ライブラリのみ。
usage: python3 -I dots.py page.ppm [min_y]
"""
import sys
from collections import deque


def read_ppm(path):
    with open(path, "rb") as f:
        data = f.read()
    # header: P6\nW H\n255\n
    parts = []
    idx = 0
    while len(parts) < 4:
        while data[idx:idx + 1].isspace():
            idx += 1
        start = idx
        while not data[idx:idx + 1].isspace():
            idx += 1
        parts.append(data[start:idx])
    idx += 1
    w, h = int(parts[1]), int(parts[2])
    return w, h, data[idx:]


def main():
    w, h, px = read_ppm(sys.argv[1])
    min_y = int(sys.argv[2]) if len(sys.argv) > 2 else 0
    blue = bytearray(w * h)
    for y in range(min_y, h):
        row = y * w * 3
        for x in range(w):
            i = row + x * 3
            r, g, b = px[i], px[i + 1], px[i + 2]
            if b > 180 and r < 60 and g < 60:
                blue[y * w + x] = 1
    seen = bytearray(w * h)
    dots = []
    for start in range(w * h):
        if not blue[start] or seen[start]:
            continue
        q = deque([start])
        seen[start] = 1
        pts = []
        while q:
            p = q.popleft()
            pts.append(p)
            x, y = p % w, p // w
            for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if 0 <= nx < w and 0 <= ny < h:
                    n = ny * w + nx
                    if blue[n] and not seen[n]:
                        seen[n] = 1
                        q.append(n)
        if len(pts) >= 30:
            xs = [p % w for p in pts]
            ys = [p // w for p in pts]
            dots.append((sum(xs) / len(xs), sum(ys) / len(ys), len(pts),
                         max(xs) - min(xs) + 1, max(ys) - min(ys) + 1))
    for d in dots:
        print(f"x={d[0]:.1f} y={d[1]:.1f} n={d[2]} size={d[3]}x{d[4]}")


main()
