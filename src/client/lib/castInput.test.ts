import { describe, expect, it } from "vitest";
import { parseCastTsv, validateCast } from "./castInput.ts";

describe("validateCast", () => {
  it("trims both fields and keeps complete rows", () => {
    expect(
      validateCast([{ actor_name: " Actor A ", character_name: "\tHero " }]),
    ).toEqual({
      cast: [{ actor_name: "Actor A", character_name: "Hero" }],
      invalid: [],
    });
  });

  it("drops rows with both fields empty", () => {
    expect(
      validateCast([
        { actor_name: " ", character_name: "" },
        { actor_name: "Actor A", character_name: "Hero" },
      ]),
    ).toEqual({
      cast: [{ actor_name: "Actor A", character_name: "Hero" }],
      invalid: [],
    });
  });

  it("reports 1-based positions of rows missing either field", () => {
    const result = validateCast([
      { actor_name: "Actor A", character_name: "" },
      { actor_name: "Actor B", character_name: "Villain" },
      { actor_name: "", character_name: "Sidekick" },
    ]);
    expect(result.invalid).toEqual([1, 3]);
    expect(result.cast).toEqual([
      { actor_name: "Actor B", character_name: "Villain" },
    ]);
  });
});

describe("parseCastTsv", () => {
  it("parses tab-separated lines and skips blank lines", () => {
    expect(parseCastTsv("Actor A\tHero\n\n  \nActor B\tVillain\n")).toEqual({
      cast: [
        { actor_name: "Actor A", character_name: "Hero" },
        { actor_name: "Actor B", character_name: "Villain" },
      ],
      invalid: [],
    });
  });

  it("reports line numbers of lines missing the actor or the character", () => {
    expect(
      parseCastTsv("Actor A\nActor B\tVillain\n\tSidekick").invalid,
    ).toEqual([1, 3]);
  });
});
