import { parseNominatimSearch } from "./parse-nominatim";

const polygon = {
  type: "Polygon",
  coordinates: [
    [
      [139.1, 35.6],
      [139.4, 35.6],
      [139.4, 35.7],
      [139.1, 35.7],
      [139.1, 35.6],
    ],
  ],
};

const city = {
  osm_type: "relation",
  osm_id: 5301639,
  category: "boundary",
  type: "administrative",
  name: "八王子市",
  display_name: "八王子市, 東京, 日本",
  geojson: polygon,
};

describe("parseNominatimSearch", () => {
  it("行政区域の境界を候補として取り出す", () => {
    expect(parseNominatimSearch([city])).toEqual([
      {
        key: "relation/5301639",
        name: "八王子市",
        displayName: "八王子市, 東京, 日本",
        geojson: polygon,
      },
    ]);
  });

  it("行政区域以外・境界が点のものは除外する", () => {
    expect(
      parseNominatimSearch([
        { ...city, category: "place", type: "city" },
        { ...city, osm_id: 2, geojson: { type: "Point", coordinates: [1, 2] } },
      ]),
    ).toEqual([]);
  });

  it("重複は1件にまとめ、name がなければ display_name の先頭を使う", () => {
    const result = parseNominatimSearch([
      city,
      city,
      { ...city, osm_id: 3, name: "" },
    ]);
    expect(result).toHaveLength(2);
    expect(result[1].name).toBe("八王子市");
  });

  it("配列以外は空", () => {
    expect(parseNominatimSearch({ error: "x" })).toEqual([]);
  });
});
