import { hexToLab, labDistance, itemDistance, isHex, normalizeHex, inkFor } from "./colour";

describe("hexToLab", () => {
  it("maps black and white to the ends of the lightness axis", () => {
    const [blackL] = hexToLab("#000000");
    const [whiteL, whiteA, whiteB] = hexToLab("#ffffff");
    expect(blackL).toBeCloseTo(0, 3);
    expect(whiteL).toBeCloseTo(100, 1);
    expect(Math.abs(whiteA)).toBeLessThan(0.5);
    expect(Math.abs(whiteB)).toBeLessThan(0.5);
  });

  it("matches reference values for sRGB red", () => {
    const [l, a, b] = hexToLab("#ff0000");
    expect(l).toBeCloseTo(53.24, 1);
    expect(a).toBeCloseTo(80.09, 0);
    expect(b).toBeCloseTo(67.2, 0);
  });
});

describe("labDistance", () => {
  it("is zero for identical colours and symmetric in hue terms", () => {
    const red = hexToLab("#aa2222");
    expect(labDistance(red, red)).toBe(0);
  });

  it("treats dark and light versions of a hue as closer than a different hue", () => {
    const darkRed = hexToLab("#5a1010");
    const lightRed = hexToLab("#d04040");
    const darkBlue = hexToLab("#10105a");
    expect(labDistance(darkRed, lightRed)).toBeLessThan(labDistance(darkRed, darkBlue));
  });
});

describe("itemDistance", () => {
  const item = { primaryColor: "#aa2222", secondaryColors: ["#2222aa", "#22aa22"] };

  it("uses only the primary colour at weight 0", () => {
    expect(itemDistance(hexToLab("#aa2222"), item, 0)).toBe(0);
  });

  it("uses the closest secondary at weight 1", () => {
    expect(itemDistance(hexToLab("#22aa22"), item, 1)).toBe(0);
  });

  it("falls back to the primary when there are no secondaries", () => {
    const plain = { primaryColor: "#aa2222", secondaryColors: [] };
    expect(itemDistance(hexToLab("#aa2222"), plain, 1)).toBe(0);
  });
});

describe("hex helpers", () => {
  it.each([
    ["#abc", "#aabbcc"],
    ["ABCDEF", "#abcdef"],
    ["  #A1b2C3 ", "#a1b2c3"],
    ["#ggg", null],
    ["", null],
    [null, null],
  ])("normalizeHex(%j) → %j", (input, expected) => {
    expect(normalizeHex(input)).toBe(expected);
  });

  it("isHex only accepts six-digit hex", () => {
    expect(isHex("#a1b2c3")).toBe(true);
    expect(isHex("#abc")).toBe(false);
    expect(isHex(123)).toBe(false);
  });

  it("inkFor picks dark ink on light colours and light ink on dark", () => {
    expect(inkFor("#ffffff")).toBe("#14110d");
    expect(inkFor("#000000")).toBe("#f6f2ea");
  });
});
