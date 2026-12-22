import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { callApp } from "../../../test/helpers/app.ts";
import { applySchema, seedCast, seedTitle } from "../../../test/helpers/d1.ts";

describe("GET /api/cast", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns 400 when actor query param is missing", async () => {
    const res = await callApp(env, { path: "/cast" });
    expect(res.status).toBe(400);
  });

  it("returns 400 when the actor query is longer than any stored name", async () => {
    const res = await callApp(env, {
      path: `/cast?actor=${"a".repeat(201)}`,
    });
    expect(res.status).toBe(400);
  });

  it("returns matching cast entries across multiple titles", async () => {
    const id1 = await seedTitle(env.DB, { title: "Bleach", year: 2004 });
    const id2 = await seedTitle(env.DB, { title: "Naruto", year: 2002 });
    await seedCast(env.DB, id1, [
      { actor_name: "Morita Masakazu", character_name: "Ichigo" },
    ]);
    await seedCast(env.DB, id2, [
      { actor_name: "Morita Masakazu", character_name: "Kakashi" },
    ]);

    const res = await callApp(env, {
      path: "/cast?actor=Morita%20Masakazu",
    });
    const data = (await res.json()) as { title: string }[];
    expect(res.status).toBe(200);
    expect(data).toHaveLength(2);
    const titles = data.map((d) => d.title).sort();
    expect(titles).toEqual(["Bleach", "Naruto"]);
  });

  it("returns empty array for unknown actor", async () => {
    const res = await callApp(env, { path: "/cast?actor=Unknown" });
    expect(await res.json()).toEqual([]);
  });
});

describe("POST /api/titles/:id/cast", () => {
  beforeEach(() => applySchema(env.DB));

  it("assigns sort_order sequentially via MAX+1", async () => {
    const titleId = await seedTitle(env.DB, {
      title: "One Piece",
      year: 1999,
    });

    for (const [actor, char] of [
      ["A", "X"],
      ["B", "Y"],
      ["C", "Z"],
    ]) {
      await callApp(env, {
        method: "POST",
        path: `/titles/${titleId}/cast`,
        auth: true,
        body: { actor_name: actor, character_name: char },
      });
    }

    const { results } = await env.DB.prepare(
      "SELECT sort_order FROM cast_members WHERE title_id = ? ORDER BY sort_order",
    )
      .bind(titleId)
      .all<{ sort_order: number }>();
    expect(results.map((r) => r.sort_order)).toEqual([0, 1, 2]);
  });
});

describe("PUT /api/titles/:id/cast (replace all)", () => {
  beforeEach(() => applySchema(env.DB));

  it("replaces all cast members for the title", async () => {
    const titleId = await seedTitle(env.DB, { title: "HxH", year: 2011 });
    await seedCast(env.DB, titleId, [
      { actor_name: "Old Actor 1", character_name: "Gon" },
      { actor_name: "Old Actor 2", character_name: "Killua" },
    ]);

    await callApp(env, {
      method: "PUT",
      path: `/titles/${titleId}/cast`,
      auth: true,
      body: {
        cast: [{ actor_name: "New Actor", character_name: "Kurapika" }],
      },
    });

    const { results } = await env.DB.prepare(
      "SELECT actor_name FROM cast_members WHERE title_id = ?",
    )
      .bind(titleId)
      .all<{ actor_name: string }>();
    expect(results).toHaveLength(1);
    expect(results[0].actor_name).toBe("New Actor");
  });

  it("can clear all cast by passing empty array", async () => {
    const titleId = await seedTitle(env.DB, { title: "AoT", year: 2013 });
    await seedCast(env.DB, titleId, [
      { actor_name: "Actor", character_name: "Eren" },
    ]);

    await callApp(env, {
      method: "PUT",
      path: `/titles/${titleId}/cast`,
      auth: true,
      body: { cast: [] },
    });

    const { results } = await env.DB.prepare(
      "SELECT id FROM cast_members WHERE title_id = ?",
    )
      .bind(titleId)
      .all();
    expect(results).toHaveLength(0);
  });
});

describe("PATCH /api/cast/:id", () => {
  beforeEach(() => applySchema(env.DB));

  it("updates individual cast member fields via COALESCE", async () => {
    const titleId = await seedTitle(env.DB, { title: "FMA", year: 2003 });
    await seedCast(env.DB, titleId, [
      { actor_name: "Original Actor", character_name: "Ed" },
    ]);
    const castRow = await env.DB.prepare(
      "SELECT id FROM cast_members WHERE title_id = ?",
    )
      .bind(titleId)
      .first<{ id: number }>();

    await callApp(env, {
      method: "PATCH",
      path: `/cast/${castRow?.id}`,
      auth: true,
      body: { actor_name: "Updated Actor" },
    });

    const updated = await env.DB.prepare(
      "SELECT actor_name, character_name FROM cast_members WHERE id = ?",
    )
      .bind(castRow?.id)
      .first<{ actor_name: string; character_name: string }>();
    expect(updated?.actor_name).toBe("Updated Actor");
    expect(updated?.character_name).toBe("Ed");
  });
});

describe("POST /api/titles/:id/cast validation", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns 400 when actor_name is missing", async () => {
    const titleId = await seedTitle(env.DB, { title: "Test", year: 2000 });
    const res = await callApp(env, {
      method: "POST",
      path: `/titles/${titleId}/cast`,
      auth: true,
      body: { character_name: "Hero" },
    });
    expect(res.status).toBe(400);
  });

  it("returns 404 when title does not exist", async () => {
    const res = await callApp(env, {
      method: "POST",
      path: "/titles/9999/cast",
      auth: true,
      body: { actor_name: "Actor", character_name: "Hero" },
    });
    expect(res.status).toBe(404);
  });
});

describe("PUT /api/titles/:id/cast validation", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns 404 when title does not exist", async () => {
    const res = await callApp(env, {
      method: "PUT",
      path: "/titles/9999/cast",
      auth: true,
      body: { cast: [{ actor_name: "Actor", character_name: "Hero" }] },
    });
    expect(res.status).toBe(404);
  });
});

describe("DELETE /api/cast/:id", () => {
  beforeEach(() => applySchema(env.DB));

  it("deletes single cast member", async () => {
    const titleId = await seedTitle(env.DB, { title: "Eva", year: 1995 });
    await seedCast(env.DB, titleId, [
      { actor_name: "Ogata Megumi", character_name: "Shinji" },
    ]);
    const castRow = await env.DB.prepare(
      "SELECT id FROM cast_members WHERE title_id = ?",
    )
      .bind(titleId)
      .first<{ id: number }>();

    const res = await callApp(env, {
      method: "DELETE",
      path: `/cast/${castRow?.id}`,
      auth: true,
    });
    expect(res.status).toBe(200);

    const count = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM cast_members WHERE id = ?",
    )
      .bind(castRow?.id)
      .first<{ n: number }>();
    expect(count?.n).toBe(0);
  });
});

describe("PATCH/DELETE /api/cast/:id on a missing id", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns 404 for PATCH", async () => {
    const res = await callApp(env, {
      method: "PATCH",
      path: "/cast/999",
      auth: true,
      body: { actor_name: "A" },
    });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  });

  it("returns 404 for DELETE", async () => {
    const res = await callApp(env, {
      method: "DELETE",
      path: "/cast/999",
      auth: true,
    });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  });
});
