function validateInterval(interval) {
  if (
    !interval ||
    !Number.isSafeInteger(interval.from) ||
    !Number.isSafeInteger(interval.to) ||
    interval.from < 0 ||
    interval.to <= interval.from
  ) {
    throw new Error("Invalid interval: expected non-negative integers with from < to");
  }
}

function validateIntervals(intervals) {
  if (!Array.isArray(intervals)) {
    throw new TypeError("Intervals must be an array");
  }

  intervals.forEach(validateInterval);
}

/**
 * Check whether two half-open intervals overlap.
 * Touching intervals do not overlap.
 * @param {{from:number,to:number}} a
 * @param {{from:number,to:number}} b
 * @returns {boolean}
 */
export function overlaps(a, b) {
  validateInterval(a);
  validateInterval(b);

  return a.from < b.to && b.from < a.to;
}

/**
 * Merge overlapping and adjacent intervals.
 * Returns a new sorted array without mutating the input.
 * @param {Array<{from:number,to:number}>} intervals
 * @returns {Array<{from:number,to:number}>}
 */
export function mergeIntervals(intervals) {
  validateIntervals(intervals);

  if (intervals.length === 0) {
    return [];
  }

  const sorted = intervals
    .map(({ from, to }) => ({ from, to }))
    .sort((a, b) => a.from - b.from || a.to - b.to);

  const merged = [{ ...sorted[0] }];

  for (let i = 1; i < sorted.length; i++) {
    const current = sorted[i];
    const last = merged[merged.length - 1];

    if (current.from <= last.to) {
      last.to = Math.max(last.to, current.to);
    } else {
      merged.push({ ...current });
    }
  }

  return merged;
}

/**
 * Subtract covered intervals from one target interval.
 * Returns the uncovered portions of the target.
 * @param {{from:number,to:number}} target
 * @param {Array<{from:number,to:number}>} covered
 * @returns {Array<{from:number,to:number}>}
 */
export function subtractIntervals(target, covered) {
  validateInterval(target);
  validateIntervals(covered);

  const merged = mergeIntervals(covered);
  const result = [];
  let cursor = target.from;

  for (const interval of merged) {
    if (interval.to <= cursor) {
      continue;
    }

    if (interval.from >= target.to) {
      break;
    }

    if (interval.from > cursor) {
      result.push({
        from: cursor,
        to: Math.min(interval.from, target.to)
      });
    }

    cursor = Math.max(cursor, interval.to);

    if (cursor >= target.to) {
      break;
    }
  }

  if (cursor < target.to) {
    result.push({
      from: cursor,
      to: target.to
    });
  }

  return result;
}

/**
 * Calculate total length without counting overlaps twice.
 * @param {Array<{from:number,to:number}>} intervals
 * @returns {number}
 */
export function totalLength(intervals) {
  return mergeIntervals(intervals).reduce(
    (total, interval) => total + interval.to - interval.from,
    0
  );
}

/**
 * Split a source interval into its approved intersection and
 * rejected remainders.
 * The accepted interval must be completely inside the source.
 * @param {{from:number,to:number}} range
 * @param {{from:number,to:number}} approvedRange
 * @returns {{approved:{from:number,to:number},rejected:Array<{from:number,to:number}>}}
 */
export function splitRange(range, approvedRange) {
  validateInterval(range);
  validateInterval(approvedRange);

  if (
    approvedRange.from < range.from ||
    approvedRange.to > range.to
  ) {
    throw new Error("Approved range must be inside the original range");
  }

  return {
    approved: {
      from: approvedRange.from,
      to: approvedRange.to
    },
    rejected: subtractIntervals(range, [approvedRange])
  };
}
