import { describe, expect, it } from "vitest";
import {
  parsePlanCsv,
  buildPlanActualSeries,
  findStuckStretches,
} from "../../src/domain/planAnalytics.js";

describe("parsePlanCsv", () => {
  it("parses valid monthly plan rows", () => {
    expect(
      parsePlanCsv(
        "month,layerCode,plannedKm\n2026-12,GSB,1.5\n2027-01,WMM,2",
      ),
    ).toEqual([
      { month: "2026-12", layerCode: "GSB", plannedKm: 1.5 },
      { month: "2027-01", layerCode: "WMM", plannedKm: 2 },
    ]);
  });

  it("rejects an incorrect header", () => {
    expect(() =>
      parsePlanCsv("date,layer,km\n2026-12,GSB,1"),
    ).toThrow("CSV headers must be exactly");
  });

  it("rejects invalid months", () => {
    expect(() =>
      parsePlanCsv("month,layerCode,plannedKm\n2026-13,GSB,1"),
    ).toThrow("Invalid month");
  });

  it("rejects invalid planned kilometres", () => {
    expect(() =>
      parsePlanCsv("month,layerCode,plannedKm\n2026-12,GSB,0"),
    ).toThrow("plannedKm");
  });

  it("rejects rows with missing columns", () => {
    expect(() =>
      parsePlanCsv("month,layerCode,plannedKm\n2026-12,GSB"),
    ).toThrow("Invalid CSV row");
  });
});

describe("buildPlanActualSeries", () => {
  it("builds cumulative planned and actual progress by month", () => {
    const result = buildPlanActualSeries(
      [
        { month: new Date("2026-11-01T00:00:00.000Z"), plannedKm: 1 },
        { month: new Date("2026-12-01T00:00:00.000Z"), plannedKm: 2 },
      ],
      [
        {
          fromChainage: 0,
          toChainage: 500,
          approvedAt: new Date("2026-11-15T00:00:00.000Z"),
        },
        {
          fromChainage: 500,
          toChainage: 1500,
          approvedAt: new Date("2026-12-10T00:00:00.000Z"),
        },
      ],
      new Date("2026-12-20T00:00:00.000Z"),
    );

    expect(result.series).toEqual([
      {
        month: "2026-11",
        plannedMonthlyKm: 1,
        actualMonthlyKm: 0.5,
        plannedCumulativeKm: 1,
        actualCumulativeKm: 0.5,
      },
      {
        month: "2026-12",
        plannedMonthlyKm: 2,
        actualMonthlyKm: 1,
        plannedCumulativeKm: 3,
        actualCumulativeKm: 1.5,
      },
    ]);

    expect(result.actualTodayKm).toBe(1.5);
    expect(result.totalPlannedKm).toBe(3);
    expect(result.plannedDateForActual).toBeTruthy();
  });

  it("reports a shortfall when the plan never reaches actual progress", () => {
    const result = buildPlanActualSeries(
      [{ month: new Date("2026-12-01T00:00:00.000Z"), plannedKm: 0.5 }],
      [{
        fromChainage: 0,
        toChainage: 1000,
        approvedAt: new Date("2026-12-10T00:00:00.000Z"),
      }],
      new Date("2026-12-20T00:00:00.000Z"),
    );

    expect(result.planShortfallKm).toBe(0.5);
    expect(result.plannedDateForActual).toBeNull();
    expect(result.daysBehind).toBeNull();
  });
});

describe("findStuckStretches", () => {
  const now = new Date("2026-12-04T12:00:00.000Z");

  const layers = [
    { id: "gsb", name: "GSB", order: 3 },
    { id: "wmm", name: "WMM", order: 4 },
  ];

  it("finds old approved stretches where the next layer has not started", () => {
    const result = findStuckStretches(
      [{
        id: "rfi-1",
        number: "PKG1/GSB/0001",
        layerId: "gsb",
        fromChainage: 1000,
        toChainage: 1500,
        status: "APPROVED",
        approvedAt: new Date("2026-10-01T00:00:00.000Z"),
      }],
      layers,
      now,
    );

    expect(result.stuckApprovals).toHaveLength(1);
    expect(result.stuckApprovals[0].nextLayerName).toBe("WMM");
  });

  it("does not flag a stretch when the next layer has started there", () => {
    const result = findStuckStretches(
      [
        {
          id: "rfi-1",
          number: "PKG1/GSB/0001",
          layerId: "gsb",
          fromChainage: 1000,
          toChainage: 1500,
          status: "APPROVED",
          approvedAt: new Date("2026-10-01T00:00:00.000Z"),
        },
        {
          id: "rfi-2",
          number: "PKG1/WMM/0001",
          layerId: "wmm",
          fromChainage: 1200,
          toChainage: 1400,
          status: "SUBMITTED",
          submittedAt: new Date("2026-12-03T00:00:00.000Z"),
        },
      ],
      layers,
      now,
    );

    expect(result.stuckApprovals).toHaveLength(0);
  });

  it("finds RFIs waiting more than 48 hours for inspection", () => {
    const result = findStuckStretches(
      [{
        id: "rfi-3",
        number: "PKG1/WMM/0003",
        layerId: "wmm",
        fromChainage: 2000,
        toChainage: 2200,
        status: "SUBMITTED",
        submittedAt: new Date("2026-12-02T00:00:00.000Z"),
      }],
      layers,
      now,
    );

    expect(result.waitingInspections).toHaveLength(1);
    expect(result.waitingInspections[0].waitingHours).toBe(60);
  });

  it("does not flag RFIs waiting less than 48 hours", () => {
    const result = findStuckStretches(
      [{
        id: "rfi-4",
        number: "PKG1/WMM/0004",
        layerId: "wmm",
        fromChainage: 2000,
        toChainage: 2200,
        status: "SUBMITTED",
        submittedAt: new Date("2026-12-03T00:00:00.000Z"),
      }],
      layers,
      now,
    );

    expect(result.waitingInspections).toHaveLength(0);
  });
});