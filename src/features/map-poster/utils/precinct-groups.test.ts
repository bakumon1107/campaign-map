import { getPrecinctName, groupBoardsByPrecinct } from "./precinct-groups";

describe("getPrecinctName", () => {
  it("returns the part before the last hyphen", () => {
    expect(getPrecinctName("馬出第一-3")).toBe("馬出第一");
    expect(getPrecinctName("今宿-第二-12")).toBe("今宿-第二");
  });

  it("returns null when the number is not hyphen-separated", () => {
    expect(getPrecinctName("12")).toBeNull();
    expect(getPrecinctName(12)).toBeNull();
    expect(getPrecinctName(null)).toBeNull();
    expect(getPrecinctName(undefined)).toBeNull();
    expect(getPrecinctName("-3")).toBeNull();
    expect(getPrecinctName("馬出第一-")).toBeNull();
  });
});

describe("groupBoardsByPrecinct", () => {
  it("groups boards and computes bounds, ordered by row_number", () => {
    const groups = groupBoardsByPrecinct([
      { number: "箱崎第一-1", lat: 33.62, long: 130.42, row_number: 10 },
      { number: "馬出第一-2", lat: 33.61, long: 130.43, row_number: 2 },
      { number: "馬出第一-1", lat: 33.6, long: 130.41, row_number: 1 },
    ]);
    expect(groups).toEqual([
      {
        name: "馬出第一",
        count: 2,
        bounds: [
          [33.6, 130.41],
          [33.61, 130.43],
        ],
      },
      {
        name: "箱崎第一",
        count: 1,
        bounds: [
          [33.62, 130.42],
          [33.62, 130.42],
        ],
      },
    ]);
  });

  it("falls back to input order when row_number is missing", () => {
    const groups = groupBoardsByPrecinct([
      { number: "B-1", lat: 1, long: 1 },
      { number: "A-1", lat: 2, long: 2 },
      { number: "B-2", lat: 3, long: 3 },
    ]);
    expect(groups.map((g) => g.name)).toEqual(["B", "A"]);
  });

  it("skips boards without coordinates or a precinct part", () => {
    const groups = groupBoardsByPrecinct([
      { number: "A-1", lat: null, long: 1 },
      { number: "A-2", lat: 1, long: 1 },
      { number: "5", lat: 2, long: 2 },
      { number: "B-1", lat: 3, long: 3 },
    ]);
    expect(groups.map((g) => [g.name, g.count])).toEqual([
      ["A", 1],
      ["B", 1],
    ]);
  });

  it("returns an empty list when there are fewer than two precincts", () => {
    expect(
      groupBoardsByPrecinct([
        { number: "A-1", lat: 1, long: 1 },
        { number: "A-2", lat: 2, long: 2 },
      ]),
    ).toEqual([]);
    expect(groupBoardsByPrecinct([{ number: "1", lat: 1, long: 1 }])).toEqual(
      [],
    );
  });
});
