const STATUS_PRIORITY = {
  NOT_STARTED: 0,
  REJECTED: 1,
  UNDER_INSPECTION: 2,
  APPROVED: 3,
};

function toInterval(item) {
  return {
    from: item.fromChainage,
    to: item.toChainage,
  };
}

/**
 * Merge overlapping or touching half-open intervals.
 * @param {{from:number,to:number}[]} intervals
 * @returns {{from:number,to:number}[]}
 */
export function mergeIntervals(intervals) {
  const sorted = intervals
    .filter((item) => Number.isInteger(item.from) &&
      Number.isInteger(item.to) &&
      item.to > item.from)
    .map((item) => ({ from: item.from, to: item.to }))
    .sort((a, b) => a.from - b.from || a.to - b.to);

  const merged = [];

  for (const interval of sorted) {
    const previous = merged.at(-1);

    if (!previous || interval.from > previous.to) {
      merged.push(interval);
      continue;
    }

    previous.to = Math.max(previous.to, interval.to);
  }

  return merged;
}

/**
 * Calculate the total length of merged intervals in metres.
 * @param {{from:number,to:number}[]} intervals
 * @returns {number}
 */
export function totalLength(intervals) {
  return mergeIntervals(intervals).reduce(
    (total, interval) => total + interval.to - interval.from,
    0,
  );
}

/**
 * Format integer metres as road chainage, e.g. 12300 -> "12+300".
 * @param {number} metres
 * @returns {string}
 */
export function formatChainage(metres) {
  const kilometres = Math.floor(metres / 1000);
  const remainder = metres % 1000;

  return `${kilometres}+${String(remainder).padStart(3, "0")}`;
}

function getDisplayStatus(rfis) {
  if (rfis.some((rfi) => rfi.status === "APPROVED")) {
    return "APPROVED";
  }

  if (
    rfis.some((rfi) =>
      ["SUBMITTED", "SCHEDULED", "INSPECTED"].includes(rfi.status)
    )
  ) {
    return "UNDER_INSPECTION";
  }

  if (rfis.some((rfi) => rfi.status === "REJECTED")) {
    return "REJECTED";
  }

  return "NOT_STARTED";
}

/**
 * Split a package range into chainage segments for a single layer.
 * Intervals use half-open [from, to) semantics.
 * @param {number} packageStart
 * @param {number} packageEnd
 * @param {object[]} rfis
 * @returns {object[]}
 */
export function buildChainageSegments(packageStart, packageEnd, rfis) {
  const boundaries = new Set([packageStart, packageEnd]);

  for (const rfi of rfis) {
    const from = Math.max(packageStart, rfi.fromChainage);
    const to = Math.min(packageEnd, rfi.toChainage);

    if (to <= from) continue;

    boundaries.add(from);
    boundaries.add(to);
  }

  const sortedBoundaries = [...boundaries].sort((a, b) => a - b);
  const segments = [];

  for (let index = 0; index < sortedBoundaries.length - 1; index += 1) {
    const from = sortedBoundaries[index];
    const to = sortedBoundaries[index + 1];

    if (to <= from) continue;

    const coveringRfis = rfis.filter(
      (rfi) => rfi.fromChainage <= from && rfi.toChainage >= to,
    );

    const status = getDisplayStatus(coveringRfis);
    const rfiSummaries = coveringRfis.map((rfi) => ({
      id: rfi.id,
      number: rfi.number,
      status: rfi.status,
      fromChainage: rfi.fromChainage,
      toChainage: rfi.toChainage,
    }));

    const segment = {
      fromChainage: from,
      toChainage: to,
      fromLabel: formatChainage(from),
      toLabel: formatChainage(to),
      lengthMetres: to - from,
      status,
      rfis: rfiSummaries,
    };

    const previous = segments.at(-1);
    const sameRfis =
      previous &&
      previous.rfis.map((rfi) => rfi.id).join(",") ===
        rfiSummaries.map((rfi) => rfi.id).join(",");

    if (
      previous &&
      previous.toChainage === from &&
      previous.status === status &&
      sameRfis
    ) {
      previous.toChainage = to;
      previous.toLabel = formatChainage(to);
      previous.lengthMetres += segment.lengthMetres;
    } else {
      segments.push(segment);
    }
  }

  return segments;
}

export function getStatusPriority(status) {
  return STATUS_PRIORITY[status] ?? 0;
}

export function getApprovedIntervals(rfis) {
  return mergeIntervals(
    rfis
      .filter((rfi) => rfi.status === "APPROVED")
      .map(toInterval),
  );
}
