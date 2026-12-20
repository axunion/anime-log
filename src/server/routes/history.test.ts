import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { callApp } from "../../../test/helpers/app.ts";
import {
  applySchema,
  recordBatches,
  seedHistory,
  seedManyHistory,
  seedTitle,
} from "../../../test/helpers/d1.ts";

describe("GET /api/history", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns history entries sorted by sort_order", async () => {
    const id = await seedTitle(env.DB, { title: "OP", year: 1999 });
    await seedHistory(env.DB, [
      { title_id: id, year: 2020 },
      { title_id: id, year: 2021 },
      { title_id: id, year: 2022 },
    ]);

    const res = await callApp(env, { path: "/history" });
    const data = (await res.json()) as { year: number }[];
    expect(res.status).toBe(200);
    expect(data.map((h) => h.year)).toEqual([2020, 2021, 2022]);
  });
});

describe("POST /api/history", () => {
  beforeEach(() => applySchema(env.DB));

  it("appends with MAX(sort_order)+1", async () => {
    const id = await seedTitle(env.DB, { title: "OP", year: 1999 });
    for (const year of [2020, 2021, 2022]) {
      await callApp(env, {
        method: "POST",
        path: "/history",
        auth: true,
        body: { title_id: id, year },
      });
    }

    const { results } = await env.DB.prepare(
      "SELECT sort_order FROM history ORDER BY sort_order",
    ).all<{ sort_order: number }>();
    expect(results.map((r) => r.sort_order)).toEqual([0, 1, 2]);
  });
});

describe("PUT /api/history/reorder", () => {
  beforeEach(() => applySchema(env.DB));

  it("reorder route is handled before /:id (regression guard)", async () => {
    const id = await seedTitle(env.DB, { title: "OP", year: 1999 });
    await seedHistory(env.DB, [
      { title_id: id, year: 2020 },
      { title_id: id, year: 2021 },
      { title_id: id, year: 2022 },
    ]);

    const rows = await env.DB.prepare(
      "SELECT id FROM history ORDER BY sort_order",
    ).all<{ id: number }>();
    const [a, b, c] = rows.results.map((r) => r.id);

    const res = await callApp(env, {
      method: "PUT",
      path: "/history/reorder",
      auth: true,
      body: { ids: [c, a, b] },
    });
    expect(res.status).toBe(200);

    const updated = await env.DB.prepare(
      "SELECT id FROM history ORDER BY sort_order",
    ).all<{ id: number }>();
    expect(updated.results.map((r) => r.id)).toEqual([c, a, b]);
  });

  it("reorders 1,000 entries in one batch of multi-row updates", async () => {
    const id = await seedTitle(env.DB, { title: "OP", year: 1999 });
    await seedManyHistory(env.DB, id, 1000);
    const { DB, sizes } = recordBatches(env.DB);
    const rows = await env.DB.prepare(
      "SELECT id FROM history ORDER BY id",
    ).all<{
      id: number;
    }>();
    const reversed = rows.results.map((r) => r.id).reverse();

    const res = await callApp(
      { ...env, DB },
      {
        method: "PUT",
        path: "/history/reorder",
        auth: true,
        body: { ids: reversed },
      },
    );
    expect(res.status).toBe(200);
    // 33 ids per UPDATE statement.
    expect(sizes).toEqual([Math.ceil(1000 / 33)]);

    const updated = await env.DB.prepare(
      "SELECT id FROM history ORDER BY sort_order",
    ).all<{ id: number }>();
    expect(updated.results.map((r) => r.id)).toEqual(reversed);
  });
});

describe("PATCH /api/history/:id", () => {
  beforeEach(() => applySchema(env.DB));

  it("updates display_name and year", async () => {
    const titleId = await seedTitle(env.DB, { title: "OP", year: 1999 });
    await seedHistory(env.DB, [{ title_id: titleId, year: 2020 }]);
    const row = await env.DB.prepare("SELECT id FROM history LIMIT 1").first<{
      id: number;
    }>();

    await callApp(env, {
      method: "PATCH",
      path: `/history/${row?.id}`,
      auth: true,
      body: { display_name: "劇場版", year: 2021 },
    });

    const updated = await env.DB.prepare(
      "SELECT display_name, year FROM history WHERE id = ?",
    )
      .bind(row?.id)
      .first<{ display_name: string | null; year: number }>();
    expect(updated?.display_name).toBe("劇場版");
    expect(updated?.year).toBe(2021);
  });

  it("keeps year unchanged when omitted", async () => {
    const titleId = await seedTitle(env.DB, { title: "OP", year: 1999 });
    await seedHistory(env.DB, [{ title_id: titleId, year: 2020 }]);
    const row = await env.DB.prepare("SELECT id FROM history LIMIT 1").first<{
      id: number;
    }>();

    await callApp(env, {
      method: "PATCH",
      path: `/history/${row?.id}`,
      auth: true,
      body: { display_name: "劇場版" },
    });

    const updated = await env.DB.prepare(
      "SELECT display_name, year FROM history WHERE id = ?",
    )
      .bind(row?.id)
      .first<{ display_name: string | null; year: number }>();
    expect(updated?.display_name).toBe("劇場版");
    expect(updated?.year).toBe(2020);
  });
});

describe("POST /api/history validation", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns 400 when year is missing", async () => {
    const id = await seedTitle(env.DB, { title: "OP", year: 1999 });
    const res = await callApp(env, {
      method: "POST",
      path: "/history",
      auth: true,
      body: { title_id: id },
    });
    expect(res.status).toBe(400);
  });
});

describe("history year range", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns 400 when POST year is outside 1900-2100", async () => {
    const id = await seedTitle(env.DB, { title: "OP", year: 1999 });
    const res = await callApp(env, {
      method: "POST",
      path: "/history",
      auth: true,
      body: { title_id: id, year: 1899 },
    });
    expect(res.status).toBe(400);
  });

  it("returns 400 when PATCH year is outside 1900-2100", async () => {
    const titleId = await seedTitle(env.DB, { title: "OP", year: 1999 });
    await seedHistory(env.DB, [{ title_id: titleId, year: 2020 }]);
    const row = await env.DB.prepare("SELECT id FROM history LIMIT 1").first<{
      id: number;
    }>();
    const res = await callApp(env, {
      method: "PATCH",
      path: `/history/${row?.id}`,
      auth: true,
      body: { year: 2101 },
    });
    expect(res.status).toBe(400);
  });
});

describe("PUT /api/history/reorder validation", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns 400 when ids contains non-integers", async () => {
    const res = await callApp(env, {
      method: "PUT",
      path: "/history/reorder",
      auth: true,
      body: { ids: ["a", "b"] },
    });
    expect(res.status).toBe(400);
  });

  it("returns 400 when ids contain unknown ids", async () => {
    const titleId = await seedTitle(env.DB, { title: "OP", year: 1999 });
    await seedHistory(env.DB, [{ title_id: titleId, year: 2020 }]);

    const res = await callApp(env, {
      method: "PUT",
      path: "/history/reorder",
      auth: true,
      body: { ids: [9999] },
    });
    expect(res.status).toBe(400);
  });

  it("returns 400 when ids are missing existing entries", async () => {
    const titleId = await seedTitle(env.DB, { title: "OP", year: 1999 });
    await seedHistory(env.DB, [
      { title_id: titleId, year: 2020 },
      { title_id: titleId, year: 2021 },
    ]);
    const rows = await env.DB.prepare(
      "SELECT id FROM history ORDER BY sort_order",
    ).all<{ id: number }>();
    const [firstId] = rows.results.map((r) => r.id);

    // Provide only one id out of two — should be rejected
    const res = await callApp(env, {
      method: "PUT",
      path: "/history/reorder",
      auth: true,
      body: { ids: [firstId] },
    });
    expect(res.status).toBe(400);
  });

  it("returns 400 when ids repeat one entry in place of another", async () => {
    const titleId = await seedTitle(env.DB, { title: "OP", year: 1999 });
    await seedHistory(env.DB, [
      { title_id: titleId, year: 2020 },
      { title_id: titleId, year: 2021 },
      { title_id: titleId, year: 2022 },
    ]);
    const rows = await env.DB.prepare(
      "SELECT id FROM history ORDER BY sort_order",
    ).all<{ id: number }>();
    const [a, , c] = rows.results.map((r) => r.id);

    const res = await callApp(env, {
      method: "PUT",
      path: "/history/reorder",
      auth: true,
      body: { ids: [a, a, c] },
    });
    expect(res.status).toBe(400);
  });
});

describe("POST /api/history with non-existent title_id", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns 404 when title_id does not exist", async () => {
    const res = await callApp(env, {
      method: "POST",
      path: "/history",
      auth: true,
      body: { title_id: 9999, year: 2020 },
    });
    expect(res.status).toBe(404);
  });
});

describe("DELETE /api/history/:id", () => {
  beforeEach(() => applySchema(env.DB));

  it("deletes the history entry", async () => {
    const titleId = await seedTitle(env.DB, { title: "OP", year: 1999 });
    await seedHistory(env.DB, [{ title_id: titleId, year: 2020 }]);
    const row = await env.DB.prepare("SELECT id FROM history LIMIT 1").first<{
      id: number;
    }>();

    const res = await callApp(env, {
      method: "DELETE",
      path: `/history/${row?.id}`,
      auth: true,
    });
    expect(res.status).toBe(200);

    const count = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM history",
    ).first<{ n: number }>();
    expect(count?.n).toBe(0);
  });
});

describe("PATCH/DELETE /api/history/:id on a missing id", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns 404 for PATCH", async () => {
    const res = await callApp(env, {
      method: "PATCH",
      path: "/history/999",
      auth: true,
      body: { year: 2000 },
    });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  });

  it("returns 404 for DELETE", async () => {
    const res = await callApp(env, {
      method: "DELETE",
      path: "/history/999",
      auth: true,
    });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  });
});
