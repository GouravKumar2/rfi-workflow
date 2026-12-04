import { describe, it, expect } from "vitest";
import { parse, format } from "../../src/domain/chainage.js";

describe("Chainage conversion", () => {
  it("parses km+m into integer metres", () => {
    expect(parse("12+300")).toBe(12300);
  });

  it("formats integer metres into km+m", () => {
    expect(format(12300)).toBe("12+300");
  });

  it("handles zero", () => {
    expect(parse("0+000")).toBe(0);
    expect(format(0)).toBe("0+000");
  });

  it("handles kilometre boundaries", () => {
    expect(parse("10+000")).toBe(10000);
    expect(format(10000)).toBe("10+000");
  });

  it("trims surrounding whitespace", () => {
    expect(parse(" 12+300 ")).toBe(12300);
  });

  it("rejects invalid formats", () => {
    expect(() => parse("12.3")).toThrow();
    expect(() => parse("12+1000")).toThrow();
    expect(() => parse("-1+200")).toThrow();
    expect(() => parse("abc")).toThrow();
    expect(() => parse(12300)).toThrow();
  });

  it("rejects invalid metre values", () => {
    expect(() => format(-100)).toThrow();
    expect(() => format(1.5)).toThrow();
    expect(() => format(Number.MAX_SAFE_INTEGER + 1)).toThrow();
  });
});
