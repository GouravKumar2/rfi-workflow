import { describe, it, expect } from "vitest";

import {
  overlaps,
  mergeIntervals,
  subtractIntervals,
  totalLength,
  splitRange
} from "../../src/domain/intervals.js";

describe("Interval overlap", () => {
  it("detects overlapping intervals", () => {
    expect(
      overlaps(
        { from: 10000, to: 10500 },
        { from: 10400, to: 10700 }
      )
    ).toBe(true);
  });

  it("does not treat touching intervals as overlapping", () => {
    expect(
      overlaps(
        { from: 10000, to: 10500 },
        { from: 10500, to: 10700 }
      )
    ).toBe(false);
  });

  it("detects contained intervals", () => {
    expect(
      overlaps(
        { from: 10000, to: 11000 },
        { from: 10200, to: 10300 }
      )
    ).toBe(true);
  });

  it("rejects invalid intervals", () => {
    expect(() =>
      overlaps(
        { from: 100, to: 100 },
        { from: 200, to: 300 }
      )
    ).toThrow();
  });
});

describe("Interval merging", () => {
  it("merges overlapping intervals", () => {
    expect(
      mergeIntervals([
        { from: 10000, to: 10500 },
        { from: 10400, to: 10800 }
      ])
    ).toEqual([
      { from: 10000, to: 10800 }
    ]);
  });

  it("merges adjacent intervals", () => {
    expect(
      mergeIntervals([
        { from: 10000, to: 10500 },
        { from: 10500, to: 10700 }
      ])
    ).toEqual([
      { from: 10000, to: 10700 }
    ]);
  });

  it("sorts intervals before merging", () => {
    expect(
      mergeIntervals([
        { from: 11000, to: 11500 },
        { from: 10000, to: 10500 },
        { from: 10400, to: 11000 }
      ])
    ).toEqual([
      { from: 10000, to: 11500 }
    ]);
  });

  it("handles an empty array", () => {
    expect(mergeIntervals([])).toEqual([]);
  });

  it("does not mutate the input", () => {
    const input = [
      { from: 200, to: 300 },
      { from: 100, to: 200 }
    ];

    const original = structuredClone(input);

    mergeIntervals(input);

    expect(input).toEqual(original);
  });
});

describe("Interval subtraction", () => {
  it("finds a missing middle stretch", () => {
    expect(
      subtractIntervals(
        { from: 10000, to: 11000 },
        [
          { from: 10000, to: 10500 },
          { from: 10700, to: 11000 }
        ]
      )
    ).toEqual([
      { from: 10500, to: 10700 }
    ]);
  });

  it("returns multiple missing stretches", () => {
    expect(
      subtractIntervals(
        { from: 100, to: 1000 },
        [
          { from: 200, to: 300 },
          { from: 500, to: 600 }
        ]
      )
    ).toEqual([
      { from: 100, to: 200 },
      { from: 300, to: 500 },
      { from: 600, to: 1000 }
    ]);
  });

  it("returns the complete target when nothing is covered", () => {
    expect(
      subtractIntervals(
        { from: 100, to: 200 },
        []
      )
    ).toEqual([
      { from: 100, to: 200 }
    ]);
  });

  it("returns empty when the target is fully covered", () => {
    expect(
      subtractIntervals(
        { from: 100, to: 300 },
        [{ from: 50, to: 350 }]
      )
    ).toEqual([]);
  });

  it("handles touching boundaries correctly", () => {
    expect(
      subtractIntervals(
        { from: 100, to: 300 },
        [{ from: 300, to: 400 }]
      )
    ).toEqual([
      { from: 100, to: 300 }
    ]);
  });
});

describe("Total interval length", () => {
  it("counts overlapping stretches only once", () => {
    expect(
      totalLength([
        { from: 10000, to: 10500 },
        { from: 10300, to: 10800 }
      ])
    ).toBe(800);
  });

  it("counts adjacent intervals correctly", () => {
    expect(
      totalLength([
        { from: 10000, to: 10500 },
        { from: 10500, to: 11000 }
      ])
    ).toBe(1000);
  });

  it("returns zero for an empty array", () => {
    expect(totalLength([])).toBe(0);
  });
});

describe("Partial approval splitting", () => {
  it("splits a range with a middle rejection", () => {
    expect(
      splitRange(
        { from: 10000, to: 11000 },
        { from: 10300, to: 10700 }
      )
    ).toEqual({
      approved: { from: 10300, to: 10700 },
      rejected: [
        { from: 10000, to: 10300 },
        { from: 10700, to: 11000 }
      ]
    });
  });

  it("handles approval at the beginning", () => {
    expect(
      splitRange(
        { from: 10000, to: 10500 },
        { from: 10000, to: 10300 }
      )
    ).toEqual({
      approved: { from: 10000, to: 10300 },
      rejected: [
        { from: 10300, to: 10500 }
      ]
    });
  });

  it("handles approval at the end", () => {
    expect(
      splitRange(
        { from: 10000, to: 10500 },
        { from: 10300, to: 10500 }
      )
    ).toEqual({
      approved: { from: 10300, to: 10500 },
      rejected: [
        { from: 10000, to: 10300 }
      ]
    });
  });

  it("rejects an approval outside the original range", () => {
    expect(() =>
      splitRange(
        { from: 10000, to: 10500 },
        { from: 9900, to: 10300 }
      )
    ).toThrow();
  });
});
