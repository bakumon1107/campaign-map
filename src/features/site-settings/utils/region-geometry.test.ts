import {
  bboxIntersects,
  bboxToLatLngBounds,
  buildOutsideMaskLatLngs,
  combineToMultiPolygon,
  computeBBox,
  computeGeometryBBox,
  countPoints,
  expandBBox,
  isPointInBBox,
  isPolygonLike,
} from "./region-geometry";

describe("bboxIntersects / computeGeometryBBox", () => {
  it("重なる・接する範囲は true、離れた範囲は false", () => {
    expect(bboxIntersects([0, 0, 2, 2], [1, 1, 3, 3])).toBe(true);
    expect(bboxIntersects([0, 0, 1, 1], [1, 1, 2, 2])).toBe(true);
    expect(bboxIntersects([0, 0, 1, 1], [0, 0.5, 0.5, 0.6])).toBe(true);
    expect(bboxIntersects([0, 0, 1, 1], [2, 0, 3, 1])).toBe(false);
    expect(bboxIntersects([0, 0, 1, 1], [0, 2, 1, 3])).toBe(false);
  });

  it("Polygon と MultiPolygon の範囲", () => {
    expect(
      computeGeometryBBox({
        type: "Polygon",
        coordinates: [
          [
            [1, 2],
            [3, 2],
            [3, 5],
            [1, 2],
          ],
        ],
      }),
    ).toEqual([1, 2, 3, 5]);
    expect(
      computeGeometryBBox({
        type: "MultiPolygon",
        coordinates: [
          [
            [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 0],
            ],
          ],
          [
            [
              [5, 5],
              [6, 5],
              [6, 7],
              [5, 5],
            ],
          ],
        ],
      }),
    ).toEqual([0, 0, 6, 7]);
  });
});

const ring = (x: number, y: number) => [
  [x, y],
  [x + 1, y],
  [x + 1, y + 1],
  [x, y + 1],
  [x, y],
];

const polyA = { type: "Polygon" as const, coordinates: [ring(139, 35)] };
const multiB = {
  type: "MultiPolygon" as const,
  coordinates: [[ring(141, 36)], [ring(142, 37)]],
};

describe("isPolygonLike", () => {
  it("Polygon / MultiPolygon を受け付ける", () => {
    expect(isPolygonLike(polyA)).toBe(true);
    expect(isPolygonLike(multiB)).toBe(true);
  });

  it("不正な形・範囲外の座標は弾く", () => {
    expect(isPolygonLike({ type: "Point", coordinates: [139, 35] })).toBe(
      false,
    );
    expect(isPolygonLike({ type: "Polygon", coordinates: [[[0, 0]]] })).toBe(
      false,
    );
    expect(
      isPolygonLike({ type: "Polygon", coordinates: [ring(200, 35)] }),
    ).toBe(false);
    expect(isPolygonLike(null)).toBe(false);
  });
});

describe("combineToMultiPolygon / countPoints / computeBBox", () => {
  const combined = combineToMultiPolygon([polyA, multiB]);

  it("複数の地域を1つの MultiPolygon にまとめる", () => {
    expect(combined.type).toBe("MultiPolygon");
    expect(combined.coordinates).toHaveLength(3);
    expect(countPoints(combined)).toBe(15);
  });

  it("全体の範囲を求める", () => {
    expect(computeBBox(combined)).toEqual([139, 35, 143, 38]);
  });
});

describe("expandBBox / bboxToLatLngBounds / isPointInBBox", () => {
  it("各方向に割合で広げる", () => {
    expect(expandBBox([139, 35, 141, 36], 0.5)).toEqual([138, 34.5, 142, 36.5]);
  });

  it("経緯度の限界を超えない", () => {
    expect(expandBBox([-179, -89, 179, 89], 1)).toEqual([-180, -90, 180, 90]);
  });

  it("Leaflet 形式に変換する", () => {
    expect(bboxToLatLngBounds([139, 35, 141, 36])).toEqual([
      [35, 139],
      [36, 141],
    ]);
  });

  it("点が範囲内か判定する", () => {
    expect(isPointInBBox(35.5, 140, [139, 35, 141, 36])).toBe(true);
    expect(isPointInBBox(37, 140, [139, 35, 141, 36])).toBe(false);
  });
});

describe("buildOutsideMaskLatLngs", () => {
  it("外周＋各地域の穴を [lat, lng] で返す", () => {
    const geo = combineToMultiPolygon([polyA]);
    const mask = buildOutsideMaskLatLngs(geo, computeBBox(geo));
    expect(mask).toHaveLength(2);
    expect(mask[0]).toHaveLength(4);
    // 穴は地域の外周（lng/lat を入れ替え）
    expect(mask[1][1]).toEqual([35, 140]);
  });
});
