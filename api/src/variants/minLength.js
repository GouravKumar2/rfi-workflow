
import { mergeIntervals } from "../domain/intervals.js";

const MIN_LEN = 100;

export function isValidRfiLength(requested, approvedIntervals) {
  const length = requested.to - requested.from;

  if (length >= MIN_LEN) {
    return true;
  }

  const merged = mergeIntervals(approvedIntervals);

  for (let i = 0; i < merged.length - 1; i += 1) {
    const previous = merged[i];
    const next = merged[i + 1];

    if (
      previous.to === requested.from &&
      next.from === requested.to &&
      next.from - previous.to < MIN_LEN
    ) {
      return true;
    }
  }

  return false;
}
