const CHAINAGE_PATTERN = /^(\d+)\+(\d{1,3})$/;

/**
 * Convert km+m chainage notation into integer metres.
 * @param {string} value
 * @returns {number}
 */
export function parse(value) {
  if (typeof value !== "string") {
    throw new TypeError("Chainage must be a string in km+m format");
  }

  const normalized = value.trim();
  const match = normalized.match(CHAINAGE_PATTERN);

  if (!match) {
    throw new Error(`Invalid chainage format: ${value}`);
  }

  const kilometres = Number(match[1]);
  const metres = Number(match[2]);

  if (!Number.isSafeInteger(kilometres) || metres > 999) {
    throw new Error(`Invalid chainage value: ${value}`);
  }

  const result = kilometres * 1000 + metres;

  if (!Number.isSafeInteger(result)) {
    throw new Error(`Chainage exceeds the supported range: ${value}`);
  }

  return result;
}

/**
 * Convert integer metres into km+m chainage notation.
 * @param {number} value
 * @returns {string}
 */
export function format(value) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error("Chainage must be a non-negative safe integer");
  }

  const kilometres = Math.floor(value / 1000);
  const metres = value % 1000;

  return `${kilometres}+${String(metres).padStart(3, "0")}`;
}
