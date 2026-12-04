import { mergeIntervals, subtractIntervals, overlaps } from "./intervals.js";
import { format } from "./chainage.js";

export const OPEN_OR_APPROVED_STATUSES = [
  "SUBMITTED",
  "SCHEDULED",
  "INSPECTED",
  "APPROVED"
];

/**
 * Find portions of a requested interval not covered by approved intervals.
 * @param {{from:number,to:number}} requested
 * @param {Array<{from:number,to:number}>} approved
 * @returns {Array<{from:number,to:number}>}
 */
export function findMissingCoverage(requested, approved) {
  return subtractIntervals(
    requested,
    mergeIntervals(approved)
  );
}

/**
 * Format missing intervals into a human-readable layer error.
 * @param {string} layerName
 * @param {Array<{from:number,to:number}>} missing
 * @returns {string}
 */
export function formatMissingCoverage(layerName, missing) {
  return missing
    .map(
      (interval) =>
        `${layerName} not approved on ${format(interval.from)} to ${format(interval.to)}`
    )
    .join("; ");
}

/**
 * Find conflicts between a requested interval and existing RFIs.
 * @param {{from:number,to:number}} requested
 * @param {Array<{id:string,number:string,fromChainage:number,toChainage:number,status:string}>} existing
 * @param {string} excludeId
 * @returns {Array<object>}
 */
export function findOverlappingRfis(requested, existing, excludeId = null) {
  return existing.filter((rfi) => {
    if (rfi.id === excludeId) {
      return false;
    }

    return overlaps(requested, {
      from: rfi.fromChainage,
      to: rfi.toChainage
    });
  });
}