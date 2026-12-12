import {
  normalizeAreaCode,
  parseBlockHouseholdCsv,
  parseCount,
  parseHouseholdCsv,
  splitCsvLine,
} from "./households-csv";

// 基本単位区の表（調査区ごとに行が分かれる。先頭列は行番号）
const BLOCK_SAMPLE = [
  "1,【原数値】令和７年国勢調査　小地域集計　（総務省統計局）,,,,,,,,,,,,",
  "2,第1-1表　男女別人口及び世帯数－基本単位区,,,,,,,,,,,,",
  "3,,,,,,,,,,1) 「人口集中地区符号」は…,,,",
  "4,,,,,,,,,,人口,人口,人口,世帯数",
  "5,市区町村コード,基本単位区番号,調査区番号,都道府県名,政令市・郡・振興局名,市区町村名,大字・町名,字・丁目名,人口集中地区符号,総数,男,女,-",
  '6,"40131","-","-","福岡県","福岡市","福岡市東区","-","-","",339502,164406,175096,170587',
  '7,"40131","001001010"," 442.1.  ","福岡県","福岡市","福岡市東区","箱崎","一丁目","01",71,23,48,60',
  '8,"40131","001001010"," 443.1.  ","福岡県","福岡市","福岡市東区","箱崎","一丁目","01",90,40,50,75',
  '9,"40131","001001020"," 440.1.  ","福岡県","福岡市","福岡市東区","箱崎","一丁目","01",-,-,-,-',
  '10,"40131","001001030"," 440.2.  ","福岡県","福岡市","福岡市東区","箱崎","一丁目","01",X,X,X,X',
].join("\r\n");

// e-Stat 配布CSVの先頭部分と同じ形（先頭列は行番号）
const SAMPLE = [
  "1,【原数値】令和７年国勢調査　小地域集計　（総務省統計局）,,,,,,,,,,,",
  "2,第1-2表　男女別人口及び世帯数－町丁・字等,,,,,,,,,,,",
  "3,,,,,,,,,人口,人口,人口,世帯数",
  "4,市区町村コード,町丁字コード,地域階層レベル,都道府県名,政令市・郡・振興局名,市区町村名,大字・町名,字・丁目名,総数,男,女,-",
  '5,"40131","-","1","福岡県","福岡市","福岡市東区","-","-",339502,164406,175096,170587',
  '6,"40131","0010","3","福岡県","福岡市","福岡市東区","箱崎","-",23235,11146,12089,14451',
  '7,"40131","001001","4","福岡県","福岡市","福岡市東区","箱崎","一丁目",5703,2700,3003,3859',
  '8,"40131","0030","2","福岡県","福岡市","福岡市東区","貝塚団地","-",1200,600,600,512',
  '9,"40131","071004","4","福岡県","福岡市","福岡市東区","みなと香椎","四丁目",X,X,X,X',
].join("\r\n");

describe("splitCsvLine", () => {
  it("ダブルクオートとエスケープされた引用符を扱える", () => {
    expect(splitCsvLine('"a","b,c","d""e",f')).toEqual([
      "a",
      "b,c",
      'd"e',
      "f",
    ]);
  });
});

describe("normalizeAreaCode", () => {
  it("4桁（町）と6桁（丁目）はそのまま返す", () => {
    expect(normalizeAreaCode("0010")).toBe("0010");
    expect(normalizeAreaCode("001001")).toBe("001001");
  });

  it("合計行の '-' や桁数違いは null", () => {
    expect(normalizeAreaCode("-")).toBeNull();
    expect(normalizeAreaCode("00100")).toBeNull();
  });
});

describe("parseHouseholdCsv", () => {
  const rows = parseHouseholdCsv(SAMPLE);

  it("市区町村の合計行を除き、町丁ごとの行を読む", () => {
    expect(rows.map((r) => r.key)).toEqual([
      "401310010",
      "40131001001",
      "401310030",
      "40131071004",
    ]);
  });

  it("世帯数・階層・名前を読む", () => {
    expect(rows[1]).toEqual({
      key: "40131001001",
      cityCode: "40131",
      level: 4,
      cityName: "福岡市東区",
      name: "箱崎一丁目",
      households: 3859,
    });
    expect(rows[2].name).toBe("貝塚団地");
    expect(rows[2].households).toBe(512);
  });

  it("秘匿値（X）は null にする", () => {
    expect(rows[3].households).toBeNull();
  });

  it("見出し行がなければエラー", () => {
    expect(() => parseHouseholdCsv("a,b,c\n1,2,3")).toThrow(
      "見出し行（市区町村コード）が見つかりません",
    );
  });
});

describe("parseCount", () => {
  it("'-'（該当数値なし）は0、秘匿などは null", () => {
    expect(parseCount("120")).toBe(120);
    expect(parseCount("1,234")).toBe(1234);
    expect(parseCount("-")).toBe(0);
    expect(parseCount("X")).toBeNull();
    expect(parseCount("…")).toBeNull();
    expect(parseCount(undefined)).toBeNull();
  });
});

describe("parseBlockHouseholdCsv", () => {
  const rows = parseBlockHouseholdCsv(BLOCK_SAMPLE);

  it("調査区ごとに分かれた行を基本単位区ごとに合算する", () => {
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual({
      key: "40131001001010",
      cityCode: "40131",
      level: 4,
      cityName: "福岡市東区",
      name: "箱崎一丁目",
      households: 135,
    });
  });

  it("世帯のない区画は0、秘匿は null", () => {
    expect(rows[1].households).toBe(0);
    expect(rows[2].households).toBeNull();
  });
});
