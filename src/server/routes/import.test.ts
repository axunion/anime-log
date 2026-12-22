import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { callApp } from "../../../test/helpers/app.ts";
import {
  applySchema,
  recordBatches,
  seedCast,
  seedHistory,
  seedTitle,
} from "../../../test/helpers/d1.ts";

describe("POST /api/import/data", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns 401 without auth token", async () => {
    const res = await callApp(env, {
      method: "POST",
      path: "/import/data",
      body: [],
    });
    expect(res.status).toBe(401);
  });

  it("returns 400 when confirm param is missing", async () => {
    const res = await callApp(env, {
      method: "POST",
      path: "/import/data",
      auth: true,
      body: [],
    });
    expect(res.status).toBe(400);
    const data = (await res.json()) as { error: string };
    expect(data.error).toMatch(/Missing confirmation/);
  });

  it("returns 400 when confirm param has wrong value", async () => {
    const res = await callApp(env, {
      method: "POST",
      path: "/import/data?confirm=wrong",
      auth: true,
      body: [],
    });
    expect(res.status).toBe(400);
  });

  it("replaces all titles and cast with imported data", async () => {
    await seedTitle(env.DB, { title: "Old Anime", year: 2000 });

    const res = await callApp(env, {
      method: "POST",
      path: "/import/data?confirm=replace-all",
      auth: true,
      body: [
        {
          title: "New Anime",
          year: 2024,
          cast: [
            ["Actor A", "Char A"],
            ["Actor B", "Char B"],
          ],
        },
      ],
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as { imported: number };
    expect(data.imported).toBe(1);

    const exported = await callApp(env, { path: "/export/data" });
    const rows = (await exported.json()) as {
      title: string;
      year: number;
      cast: [string, string][];
    }[];
    expect(rows).toHaveLength(1);
    expect(rows[0].title).toBe("New Anime");
    expect(rows[0].cast).toEqual([
      ["Actor A", "Char A"],
      ["Actor B", "Char B"],
    ]);
  });

  it("cascades: existing history is removed when data is replaced", async () => {
    const id = await seedTitle(env.DB, {
      title: "Has History",
      year: 2010,
    });
    await seedHistory(env.DB, [{ title_id: id, year: 2020 }]);

    const res = await callApp(env, {
      method: "POST",
      path: "/import/data?confirm=replace-all",
      auth: true,
      body: [{ title: "Fresh Title", year: 2024, cast: [] }],
    });
    expect(res.status).toBe(200);

    const histRes = await callApp(env, { path: "/export/history" });
    const history = (await histRes.json()) as unknown[];
    expect(history).toHaveLength(0);
  });

  it("returns 400 for duplicate titles in payload", async () => {
    const res = await callApp(env, {
      method: "POST",
      path: "/import/data?confirm=replace-all",
      auth: true,
      body: [
        { title: "Same Anime", year: 2024, cast: [] },
        { title: "Same Anime", year: 2025, cast: [] },
      ],
    });
    expect(res.status).toBe(400);
    const data = (await res.json()) as { error: string };
    expect(data.error).toMatch(/Duplicate/);
  });

  it("preserves existing data when payload has duplicate titles", async () => {
    await seedTitle(env.DB, { title: "Existing Anime", year: 2000 });

    const res = await callApp(env, {
      method: "POST",
      path: "/import/data?confirm=replace-all",
      auth: true,
      body: [
        { title: "Dup", year: 2024, cast: [] },
        { title: "Dup", year: 2025, cast: [] },
      ],
    });
    expect(res.status).toBe(400);

    // Existing data must be untouched — the duplicate check fires before deletion.
    const exported = await callApp(env, { path: "/export/data" });
    const rows = (await exported.json()) as { title: string }[];
    expect(rows).toHaveLength(1);
    expect(rows[0].title).toBe("Existing Anime");
  });

  it("returns 400 for invalid body (empty title)", async () => {
    const res = await callApp(env, {
      method: "POST",
      path: "/import/data?confirm=replace-all",
      auth: true,
      body: [{ title: "", year: 2024, cast: [] }],
    });
    expect(res.status).toBe(400);
  });

  it("returns 400 for malformed cast tuple", async () => {
    const res = await callApp(env, {
      method: "POST",
      path: "/import/data?confirm=replace-all",
      auth: true,
      body: [{ title: "Anime", year: 2024, cast: [["Actor Only"]] }],
    });
    expect(res.status).toBe(400);
  });

  it("handles titles with no cast", async () => {
    const res = await callApp(env, {
      method: "POST",
      path: "/import/data?confirm=replace-all",
      auth: true,
      body: [{ title: "No Cast", year: 2024 }],
    });
    expect(res.status).toBe(200);

    const exported = await callApp(env, { path: "/export/data" });
    const rows = (await exported.json()) as {
      title: string;
      cast: unknown[];
    }[];
    expect(rows[0].cast).toEqual([]);
  });

  it("replaces titles and their cast in one atomic batch at real-library size", async () => {
    const old = await seedTitle(env.DB, { title: "Old Anime", year: 2000 });
    await seedCast(env.DB, old, [
      { actor_name: "Old Actor", character_name: "Old Char" },
    ]);
    // A second batch call would run outside the first one's transaction, so a
    // failure there could leave the new titles without their cast.
    const { DB, sizes } = recordBatches(env.DB);
    // About the size of the owner's library: 400 titles, 16,000 cast rows.
    const body = Array.from({ length: 400 }, (_, t) => ({
      title: `Title ${t}`,
      year: 2000,
      cast: Array.from(
        { length: 40 },
        (_, c) => [`Actor ${t}-${c}`, `Char ${t}-${c}`] as [string, string],
      ),
    }));

    const res = await callApp(
      { ...env, DB },
      {
        method: "POST",
        path: "/import/data?confirm=replace-all",
        auth: true,
        body,
      },
    );
    expect(res.status).toBe(200);
    expect(sizes).toHaveLength(1);

    const exported = await callApp(env, { path: "/export/data" });
    const rows = (await exported.json()) as {
      title: string;
      cast: [string, string][];
    }[];
    expect(rows).toHaveLength(400);
    expect(rows.every((r) => r.cast.length === 40)).toBe(true);
    expect(rows.find((r) => r.title === "Title 7")?.cast[3]).toEqual([
      "Actor 7-3",
      "Char 7-3",
    ]);
  });

  it("handles a title with more than 100 cast members (several insert statements)", async () => {
    const cast: [string, string][] = Array.from({ length: 105 }, (_, i) => [
      `Actor ${i}`,
      `Char ${i}`,
    ]);

    const res = await callApp(env, {
      method: "POST",
      path: "/import/data?confirm=replace-all",
      auth: true,
      body: [{ title: "Big Cast", year: 2024, cast }],
    });
    expect(res.status).toBe(200);

    const exported = await callApp(env, { path: "/export/data" });
    const rows = (await exported.json()) as { cast: [string, string][] }[];
    expect(rows[0].cast).toEqual(cast);
  });
});

describe("POST /api/import/history", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns 401 without auth token", async () => {
    const res = await callApp(env, {
      method: "POST",
      path: "/import/history",
      body: [],
    });
    expect(res.status).toBe(401);
  });

  it("returns 400 when confirm param is missing", async () => {
    const res = await callApp(env, {
      method: "POST",
      path: "/import/history",
      auth: true,
      body: [],
    });
    expect(res.status).toBe(400);
    const data = (await res.json()) as { error: string };
    expect(data.error).toMatch(/Missing confirmation/);
  });

  it("returns 400 when confirm param has wrong value", async () => {
    const res = await callApp(env, {
      method: "POST",
      path: "/import/history?confirm=wrong",
      auth: true,
      body: [],
    });
    expect(res.status).toBe(400);
  });

  it("replaces existing history with imported data", async () => {
    const id = await seedTitle(env.DB, { title: "Eva", year: 1995 });
    await seedHistory(env.DB, [{ title_id: id, year: 2020 }]);

    await seedTitle(env.DB, { title: "NGE Rebuild", year: 2007 });

    const res = await callApp(env, {
      method: "POST",
      path: "/import/history?confirm=replace-all",
      auth: true,
      body: [
        { title: "Eva", year: 2023 },
        { title: "NGE Rebuild", name: "序", year: 2024 },
      ],
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as { imported: number };
    expect(data.imported).toBe(2);

    const exported = await callApp(env, { path: "/export/history" });
    const rows = (await exported.json()) as Record<string, unknown>[];
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({ title: "Eva", year: 2023 });
    expect("name" in rows[0]).toBe(false);
    expect(rows[1]).toEqual({ title: "NGE Rebuild", name: "序", year: 2024 });
  });

  it("returns 400 with unknown title in response body", async () => {
    const res = await callApp(env, {
      method: "POST",
      path: "/import/history?confirm=replace-all",
      auth: true,
      body: [{ title: "Unknown Anime", year: 2024 }],
    });
    expect(res.status).toBe(400);
    const data = (await res.json()) as { error: string; title: string };
    expect(data.error).toBe("Unknown title");
    expect(data.title).toBe("Unknown Anime");
  });

  it("does not modify titles or cast_members", async () => {
    const id = await seedTitle(env.DB, { title: "Eva", year: 1995 });
    await seedCast(env.DB, id, [
      { actor_name: "Ogata Megumi", character_name: "Shinji" },
    ]);

    await callApp(env, {
      method: "POST",
      path: "/import/history?confirm=replace-all",
      auth: true,
      body: [{ title: "Eva", year: 2024 }],
    });

    const exported = await callApp(env, { path: "/export/data" });
    const rows = (await exported.json()) as {
      title: string;
      cast: [string, string][];
    }[];
    expect(rows).toHaveLength(1);
    expect(rows[0].title).toBe("Eva");
    expect(rows[0].cast).toHaveLength(1);
  });

  it("imports the maximum history rows in one batch of multi-row inserts", async () => {
    await seedTitle(env.DB, { title: "OP", year: 1999 });
    const { DB, sizes } = recordBatches(env.DB);
    const body = Array.from({ length: 10000 }, (_, i) => ({
      title: "OP",
      year: 1900 + (i % 200),
    }));

    const res = await callApp(
      { ...env, DB },
      {
        method: "POST",
        path: "/import/history?confirm=replace-all",
        auth: true,
        body,
      },
    );
    expect(res.status).toBe(200);
    // One delete plus 25 rows per insert statement.
    expect(sizes).toEqual([1 + 10000 / 25]);

    const exported = await callApp(env, { path: "/export/history" });
    const rows = (await exported.json()) as { year: number }[];
    expect(rows.map((r) => r.year)).toEqual(body.map((e) => e.year));
  });

  it("accepts empty array and clears history", async () => {
    const id = await seedTitle(env.DB, { title: "Eva", year: 1995 });
    await seedHistory(env.DB, [{ title_id: id, year: 2020 }]);

    const res = await callApp(env, {
      method: "POST",
      path: "/import/history?confirm=replace-all",
      auth: true,
      body: [],
    });
    expect(res.status).toBe(200);

    const exported = await callApp(env, { path: "/export/history" });
    const rows = (await exported.json()) as unknown[];
    expect(rows).toHaveLength(0);
  });
});

describe("import size limits", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns 400 when data payload exceeds max rows", async () => {
    const body = Array.from({ length: 10001 }, (_, i) => ({
      title: `Title ${i}`,
      year: 2024,
    }));

    const res = await callApp(env, {
      method: "POST",
      path: "/import/data?confirm=replace-all",
      auth: true,
      body,
    });
    expect(res.status).toBe(400);
  });

  it("returns 400 when history payload exceeds max rows", async () => {
    const body = Array.from({ length: 10001 }, (_, i) => ({
      title: `Title ${i}`,
      year: 2024,
    }));

    const res = await callApp(env, {
      method: "POST",
      path: "/import/history?confirm=replace-all",
      auth: true,
      body,
    });
    expect(res.status).toBe(400);
  });
});
