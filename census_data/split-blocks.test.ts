import { type BlockFeature, splitBlocksByCity } from "./split-blocks";

const square = (code: string, x: number, y: number): BlockFeature => ({
  type: "Feature",
  geometry: {
    type: "Polygon",
    coordinates: [
      [
        [x, y],
        [x + 1, y],
        [x + 1, y + 1],
        [x, y],
      ],
    ],
  },
  properties: { code, name: code, households: 1, areaM2: 1, density: 1 },
});

describe("splitBlocksByCity", () => {
  it("区画コードの先頭5桁ごとにファイルを分け、範囲を目次に載せる", () => {
    const { index, files } = splitBlocksByCity([
      square("40132000100010", 10, 10),
      square("40131000100010", 0, 0),
      square("40131000200010", 2, 3),
    ]);

    expect(index.chunks).toEqual([
      { city: "40131", file: "40131.geojson", bbox: [0, 0, 3, 4], count: 2 },
      {
        city: "40132",
        file: "40132.geojson",
        bbox: [10, 10, 11, 11],
        count: 1,
      },
    ]);
    expect(files.get("40131.geojson")?.features).toHaveLength(2);
    expect(files.get("40132.geojson")?.features[0].properties.code).toBe(
      "40132000100010",
    );
  });

  it("区画がなければ目次も空", () => {
    const { index, files } = splitBlocksByCity([]);
    expect(index.chunks).toEqual([]);
    expect(files.size).toBe(0);
  });
});
