import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { callApp } from "../../../test/helpers/app.ts";
import { applySchema, seedCast, seedTitle } from "../../../test/helpers/d1.ts";

describe("GET /api/titles", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns titles sorted alphabetically by title", async () => {
    await seedTitle(env.DB, { title: "Zoro", year: 2020 });
    await seedTitle(env.DB, { title: "Alpha", year: 2021 });

    const res = await callApp(env, { path: "/titles" });
    const data = (await res.json()) as { title: string }[];
    expect(res.status).toBe(200);
    expect(data.map((t) => t.title)).toEqual(["Alpha", "Zoro"]);
  });
});

describe("GET /api/titles/:id", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns title with nested cast array", async () => {
    const id = await seedTitle(env.DB, { title: "One Piece", year: 1999 });
    await seedCast(env.DB, id, [
      { actor_name: "Tanaka Mayumi", character_name: "Luffy" },
    ]);

    const res = await callApp(env, { path: `/titles/${id}` });
    const data = (await res.json()) as {
      title: string;
      cast: { actor_name: string }[];
    };
    expect(res.status).toBe(200);
    expect(data.title).toBe("One Piece");
    expect(data.cast).toHaveLength(1);
    expect(data.cast[0].actor_name).toBe("Tanaka Mayumi");
  });

  it("returns 404 for unknown id", async () => {
    const res = await callApp(env, { path: "/titles/9999" });
    expect(res.status).toBe(404);
  });
});

describe("POST /api/titles", () => {
  beforeEach(() => applySchema(env.DB));

  it("creates title and returns id with 201", async () => {
    const res = await callApp(env, {
      method: "POST",
      path: "/titles",
      auth: true,
      body: { title: "Naruto", year: 2002 },
    });
    const data = (await res.json()) as { id: number };
    expect(res.status).toBe(201);
    expect(data.id).toBeTypeOf("number");
  });

  it("creates title with cast in a single batch", async () => {
    const res = await callApp(env, {
      method: "POST",
      path: "/titles",
      auth: true,
      body: {
        title: "Bleach",
        year: 2004,
        cast: [
          { actor_name: "Morita Masakazu", character_name: "Ichigo" },
          { actor_name: "Orikasa Fumiko", character_name: "Rukia" },
        ],
      },
    });
    const data = (await res.json()) as { id: number };
    expect(res.status).toBe(201);

    const detail = await callApp(env, { path: `/titles/${data.id}` });
    const detailData = (await detail.json()) as { cast: unknown[] };
    expect(detailData.cast).toHaveLength(2);
  });
});

describe("PATCH /api/titles/:id", () => {
  beforeEach(() => applySchema(env.DB));

  it("updates only the provided field, preserving others via COALESCE", async () => {
    const id = await seedTitle(env.DB, { title: "Old Title", year: 1990 });

    await callApp(env, {
      method: "PATCH",
      path: `/titles/${id}`,
      auth: true,
      body: { title: "New Title" },
    });

    const res = await callApp(env, { path: `/titles/${id}` });
    const data = (await res.json()) as { title: string; year: number };
    expect(data.title).toBe("New Title");
    expect(data.year).toBe(1990);
  });
});

describe("POST /api/titles validation", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns 400 when title is missing", async () => {
    const res = await callApp(env, {
      method: "POST",
      path: "/titles",
      auth: true,
      body: { year: 2000 },
    });
    expect(res.status).toBe(400);
  });

  it("returns 400 when year is outside 1900-2100", async () => {
    for (const year of [1899, 2101]) {
      const res = await callApp(env, {
        method: "POST",
        path: "/titles",
        auth: true,
        body: { title: `Test ${year}`, year },
      });
      expect(res.status).toBe(400);
    }
  });

  it("accepts the boundary years 1900 and 2100", async () => {
    for (const year of [1900, 2100]) {
      const res = await callApp(env, {
        method: "POST",
        path: "/titles",
        auth: true,
        body: { title: `Test ${year}`, year },
      });
      expect(res.status).toBe(201);
    }
  });

  it("returns 400 when PATCH sets year outside 1900-2100", async () => {
    const id = await seedTitle(env.DB, { title: "Test", year: 2000 });
    const res = await callApp(env, {
      method: "PATCH",
      path: `/titles/${id}`,
      auth: true,
      body: { year: 2101 },
    });
    expect(res.status).toBe(400);
  });

  it("returns 400 when year is a string", async () => {
    const res = await callApp(env, {
      method: "POST",
      path: "/titles",
      auth: true,
      body: { title: "Test", year: "not-a-number" },
    });
    expect(res.status).toBe(400);
  });
});

describe("POST /api/titles UNIQUE constraint", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns 409 when creating a title that already exists", async () => {
    await seedTitle(env.DB, { title: "Duplicate", year: 2000 });

    const res = await callApp(env, {
      method: "POST",
      path: "/titles",
      auth: true,
      body: { title: "Duplicate", year: 2001 },
    });
    const data = (await res.json()) as { error: string };
    expect(res.status).toBe(409);
    expect(data.error).toBe("Already exists");
  });
});

describe("PATCH /api/titles/:id UNIQUE constraint", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns 409 when renaming to a title that already exists", async () => {
    await seedTitle(env.DB, { title: "Existing", year: 2000 });
    const id = await seedTitle(env.DB, { title: "Target", year: 2001 });

    const res = await callApp(env, {
      method: "PATCH",
      path: `/titles/${id}`,
      auth: true,
      body: { title: "Existing" },
    });
    const data = (await res.json()) as { error: string };
    expect(res.status).toBe(409);
    expect(data.error).toBe("Already exists");
  });
});

describe("DELETE /api/titles/:id", () => {
  beforeEach(() => applySchema(env.DB));

  it("deletes the title and cascades to cast_members", async () => {
    const id = await seedTitle(env.DB, { title: "To Delete", year: 2000 });
    await seedCast(env.DB, id, [
      { actor_name: "Someone", character_name: "Hero" },
    ]);

    const res = await callApp(env, {
      method: "DELETE",
      path: `/titles/${id}`,
      auth: true,
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });

    const castCount = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM cast_members WHERE title_id = ?",
    )
      .bind(id)
      .first<{ n: number }>();
    expect(castCount?.n).toBe(0);
  });
});

describe("input size limits", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns 400 when title exceeds max length", async () => {
    const res = await callApp(env, {
      method: "POST",
      path: "/titles",
      auth: true,
      body: { title: "x".repeat(201), year: 2024 },
    });
    expect(res.status).toBe(400);
  });

  it("returns 400 when cast replacement exceeds max entries", async () => {
    const id = await seedTitle(env.DB, { title: "Big Cast", year: 2024 });
    const cast = Array.from({ length: 501 }, (_, i) => ({
      actor_name: `Actor ${i}`,
      character_name: `Role ${i}`,
    }));

    const res = await callApp(env, {
      method: "PUT",
      path: `/titles/${id}/cast`,
      auth: true,
      body: { cast },
    });
    expect(res.status).toBe(400);
  });
});

describe("PATCH/DELETE /api/titles/:id on a missing id", () => {
  beforeEach(() => applySchema(env.DB));

  it("returns 404 for PATCH", async () => {
    const res = await callApp(env, {
      method: "PATCH",
      path: "/titles/999",
      auth: true,
      body: { year: 2000 },
    });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  });

  it("returns 404 for DELETE", async () => {
    const res = await callApp(env, {
      method: "DELETE",
      path: "/titles/999",
      auth: true,
    });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  });
});
