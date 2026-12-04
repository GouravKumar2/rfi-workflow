
import { describe, it, expect } from "vitest";
import {
  mergeIntervals,
  totalLength,
  formatChainage,
  buildChainageSegments,
  getApprovedIntervals,
} from "../../src/domain/progress.js";

describe("progress interval calculations", () => {
  it("merges overlapping intervals", () => {
    expect(
      mergeIntervals([
        { from: 100, to: 300 },
        { from: 200, to: 400 },
        { from: 500, to: 700 },
      ]),
    ).toEqual([
      { from: 100, to: 400 },
      { from: 500, to: 700 },
    ]);
  });

  it("merges touching half-open intervals without double counting", () => {
    expect(
      mergeIntervals([
        { from: 10000, to: 10500 },
        { from: 10500, to: 10700 },
      ]),
    ).toEqual([
      { from: 10000, to: 10700 },
    ]);
  });

  it("calculates total metres after merging overlaps", () => {
    expect(
      totalLength([
        { from: 10000, to: 10500 },
        { from: 10300, to: 10700 },
        { from: 11000, to: 11200 },
      ]),
    ).toBe(900);
  });

  it("formats integer metres as chainage", () => {
    expect(formatChainage(0)).toBe("0+000");
    expect(formatChainage(12300)).toBe("12+300");
    expect(formatChainage(20000)).toBe("20+000");
  });

  it("calculates approved intervals only", () => {
    const rfis = [
      { fromChainage: 10000, toChainage: 10500, status: "APPROVED" },
      { fromChainage: 10300, toChainage: 10700, status: "APPROVED" },
      { fromChainage: 11000, toChainage: 11500, status: "SUBMITTED" },
    ];

    expect(getApprovedIntervals(rfis)).toEqual([
      { from: 10000, to: 10700 },
    ]);
  });
});

describe("chainage strip segments", () => {
  it("covers the complete package range including not-started stretches", () => {
    const segments = buildChainageSegments(0, 1000, [
      {
        id: "rfi-1",
        number: "PKG1/GSB/0001",
        fromChainage: 100,
        toChainage: 300,
        status: "APPROVED",
      },
      {
        id: "rfi-2",
        number: "PKG1/GSB/0002",
        fromChainage: 500,
        toChainage: 700,
        status: "SUBMITTED",
      },
    ]);

    expect(segments).toHaveLength(5);
    expect(segments.map((segment) => [
      segment.fromChainage,
      segment.toChainage,
      segment.status,
    ])).toEqual([
      [0, 100, "NOT_STARTED"],
      [100, 300, "APPROVED"],
      [300, 500, "NOT_STARTED"],
      [500, 700, "UNDER_INSPECTION"],
      [700, 1000, "NOT_STARTED"],
    ]);
  });

  it("includes RFI details on the matching segment", () => {
    const segments = buildChainageSegments(0, 1000, [
      {
        id: "rfi-1",
        number: "PKG1/WMM/0001",
        fromChainage: 200,
        toChainage: 400,
        status: "REJECTED",
      },
    ]);

    const rejectedSegment = segments.find(
      (segment) => segment.status === "REJECTED",
    );

    expect(rejectedSegment.rfis).toEqual([
      {
        id: "rfi-1",
        number: "PKG1/WMM/0001",
        status: "REJECTED",
        fromChainage: 200,
        toChainage: 400,
      },
    ]);
  });

  it("labels chainage boundaries for strip rendering", () => {
    const segments = buildChainageSegments(10000, 11000, []);

    expect(segments[0].fromLabel).toBe("10+000");
    expect(segments[0].toLabel).toBe("11+000");
    expect(segments[0].lengthMetres).toBe(1000);
  });
});
