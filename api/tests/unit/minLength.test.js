
import { describe, it, expect } from "vitest";
import { isValidRfiLength } from "../../src/variants/minLength.js";

describe("Variant D: minimum RFI length", () => {
  it("rejects a 99m RFI without an exact short-gap fill", () => {
    expect(
      isValidRfiLength({ from: 10000, to: 10099 }, []),
    ).toBe(false);
  });

  it("allows a 100m RFI", () => {
    expect(
      isValidRfiLength({ from: 10000, to: 10100 }, []),
    ).toBe(true);
  });

  it("allows a 150m RFI", () => {
    expect(
      isValidRfiLength({ from: 10000, to: 10150 }, []),
    ).toBe(true);
  });

  it("allows a 50m RFI that exactly fills a gap between approved stretches", () => {
    expect(
      isValidRfiLength(
        { from: 10100, to: 10150 },
        [
          { from: 10000, to: 10100 },
          { from: 10150, to: 10300 },
        ],
      ),
    ).toBe(true);
  });

  it("rejects a 50m RFI that touches only one approved stretch", () => {
    expect(
      isValidRfiLength(
        { from: 10100, to: 10150 },
        [{ from: 10000, to: 10100 }],
      ),
    ).toBe(false);
  });

  it("rejects a 50m RFI that touches neither approved stretch", () => {
    expect(
      isValidRfiLength(
        { from: 10120, to: 10170 },
        [
          { from: 10000, to: 10100 },
          { from: 10200, to: 10300 },
        ],
      ),
    ).toBe(false);
  });

  it("allows a 100m RFI that exactly fills a 100m gap", () => {
    expect(
      isValidRfiLength(
        { from: 10100, to: 10200 },
        [
          { from: 10000, to: 10100 },
          { from: 10200, to: 10300 },
        ],
      ),
    ).toBe(true);
  });
});
