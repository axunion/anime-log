import type { CastInput } from "@shared/types";

// The server requires both names, so a row missing one is reported by its
// 1-based position instead of being sent (which would reject the whole request).
export function validateCast(rows: CastInput[]): {
  cast: CastInput[];
  invalid: number[];
} {
  const cast: CastInput[] = [];
  const invalid: number[] = [];
  rows.forEach((row, i) => {
    const actor_name = row.actor_name.trim();
    const character_name = row.character_name.trim();
    if (actor_name && character_name) {
      cast.push({ actor_name, character_name });
    } else if (actor_name || character_name) {
      invalid.push(i + 1);
    }
  });
  return { cast, invalid };
}

// One "actor<TAB>character" pair per line; positions in `invalid` are line numbers.
export function parseCastTsv(text: string) {
  return validateCast(
    text.split("\n").map((line) => {
      const [actor_name = "", character_name = ""] = line.split("\t");
      return { actor_name, character_name };
    }),
  );
}
