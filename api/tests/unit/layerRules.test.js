import { describe, it, expect } from "vitest";
import {
  findMissingCoverage,
  formatMissingCoverage,
  findOverlappingRfis
} from "../../src/domain/layerRules.js";

describe("Layer dependency coverage", () => {
  const requested = {
    from: 10000,
    to: 11000
  };

  it("finds the exact missing GSB stretch", () => {
    const missing = findMissingCoverage(requested, [
      { from: 10000, to: 10500 },
      { from: 10700, to: 11000 }
    ]);

    expect(missing).toEqual([
      { from: 10500, to: 10700 }
    ]);
  });

  it("formats missing coverage using chainage notation", () => {
    const message = formatMissingCoverage("GSB", [
      { from: 10500, to: 10700 }
    ]);

    expect(message).toBe(
      "GSB not approved on 10+500 to 10+700"
    );
  });

  it("accepts complete approved coverage", () => {
    expect(
      findMissingCoverage(requested, [
        { from: 10000, to: 10500 },
        { from: 10500, to: 11000 }
      ])
    ).toEqual([]);
  });

  it("merges overlapping approvals before checking coverage", () => {
    expect(
      findMissingCoverage(requested, [
        { from: 10000, to: 10600 },
        { from: 10500, to: 11000 }
      ])
    ).toEqual([]);
  });

  it("handles multiple missing stretches", () => {
    expect(
      findMissingCoverage(
        { from: 10000, to: 12000 },
        [
          { from: 10200, to: 10500 },
          { from: 10800, to: 11000 }
        ]
      )
    ).toEqual([
      { from: 10000, to: 10200 },
      { from: 10500, to: 10800 },
      { from: 11000, to: 12000 }
    ]);
  });
});

describe("RFI overlap detection", () => {
  const existing = [
    {
      id: "rfi-1",
      number: "PKG1/WMM/0001",
      fromChainage: 10000,
      toChainage: 10500,
      status: "SUBMITTED"
    },
    {
      id: "rfi-2",
      number: "PKG1/WMM/0002",
      fromChainage: 10700,
      toChainage: 11000,
      status: "APPROVED"
    }
  ];

  it("finds an overlapping RFI", () => {
    const conflicts = findOverlappingRfis(
      { from: 10400, to: 10800 },
      existing
    );

    expect(conflicts).toHaveLength(2);
  });

  it("does not flag adjacent RFIs", () => {
    const conflicts = findOverlappingRfis(
      { from: 10500, to: 10700 },
      existing
    );

    expect(conflicts).toHaveLength(0);
  });

  it("excludes the current RFI when checking itself", () => {
    const conflicts = findOverlappingRfis(
      { from: 10000, to: 10500 },
      existing,
      "rfi-1"
    );

    expect(conflicts).toHaveLength(0);
  });

  it("detects approved RFI conflicts", () => {
    const conflicts = findOverlappingRfis(
      { from: 10900, to: 11500 },
      existing
    );

    expect(conflicts.map((item) => item.number)).toContain(
      "PKG1/WMM/0002"
    );
  });
});