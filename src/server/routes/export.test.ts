import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { callApp } from "../../../test/helpers/app.ts";
import {
  applySchema,
  seedCast,
  seedHistory,
  seedTitle,
} from "../../../test/helpers/d1.ts";

describe("GET /api/export/data", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns titles with nested cast as [actor, char] tuples", async () => {
    const id = await seedTitle(env.DB, { title: "Eva", year: 1995 });
    await seedCast(env.DB, id, [
      { actor_name: "Ogata Megumi", character_name: "Shinji" },
      { actor_name: "Mitsuishi Kotono", character_name: "Misato" },
    ]);

    const res = await callApp(env, { path: "/export/data" });
    const data = (await res.json()) as {
      title: string;
      year: number;
      cast: [string, string][];
    }[];
    expect(res.status).toBe(200);
    expect(data).toHaveLength(1);
    expect(data[0].title).toBe("Eva");
    expect(data[0].cast).toEqual([
      ["Ogata Megumi", "Shinji"],
      ["Mitsuishi Kotono", "Misato"],
    ]);
  });

  it("includes title with empty cast array when no cast_members exist", async () => {
    await seedTitle(env.DB, { title: "No Cast Title", year: 2000 });

    const res = await callApp(env, { path: "/export/data" });
    const data = (await res.json()) as { title: string; cast: unknown[] }[];
    expect(data[0].title).toBe("No Cast Title");
    expect(data[0].cast).toEqual([]);
  });
});

describe("GET /api/export/history", () => {
  beforeEach(() => applySchema(env.DB));

  it("omits name field when display_name is null", async () => {
    const id = await seedTitle(env.DB, { title: "OP", year: 1999 });
    await seedHistory(env.DB, [{ title_id: id, year: 2020 }]);

    const res = await callApp(env, { path: "/export/history" });
    const data = (await res.json()) as Record<string, unknown>[];
    expect(data[0]).toEqual({ title: "OP", year: 2020 });
    expect("name" in data[0]).toBe(false);
  });

  it("includes name field when display_name is set", async () => {
    const id = await seedTitle(env.DB, { title: "OP", year: 1999 });
    await seedHistory(env.DB, [
      { title_id: id, display_name: "劇場版", year: 2021 },
    ]);

    const res = await callApp(env, { path: "/export/history" });
    const data = (await res.json()) as Record<string, unknown>[];
    expect(data[0]).toEqual({ title: "OP", name: "劇場版", year: 2021 });
  });
});
