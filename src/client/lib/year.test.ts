import { describe, expect, it } from "vitest";
import { parseYear } from "./year.ts";

describe("parseYear", () => {
  it("accepts integers from 1900 to 2100, ignoring surrounding spaces", () => {
    expect(parseYear("1900")).toBe(1900);
    expect(parseYear(" 2024 ")).toBe(2024);
    expect(parseYear("2100")).toBe(2100);
  });

  it("rejects years outside 1900-2100", () => {
    expect(parseYear("1899")).toBeNull();
    expect(parseYear("2101")).toBeNull();
    expect(parseYear("0")).toBeNull();
  });

  it("rejects empty and non-integer input", () => {
    expect(parseYear("")).toBeNull();
    expect(parseYear("20a4")).toBeNull();
    expect(parseYear("2000.5")).toBeNull();
    expect(parseYear("1e3")).toBeNull();
  });
});
