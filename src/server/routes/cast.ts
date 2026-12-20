import { idParam, MAX_NAME_LENGTH } from "@shared/schemas/common";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { getDb } from "../db/client";
import { cast_members, titles } from "../db/schema";
import { castMemberInput } from "../lib/cast";
import { authMiddleware } from "../middleware/auth";

const updateCastInput = castMemberInput.partial();

// No stored actor name is longer than MAX_NAME_LENGTH, so a longer query can't match.
const actorQuery = z.string().trim().min(1).max(MAX_NAME_LENGTH);

export const castRoutes = new Hono<{ Bindings: Env }>();

castRoutes.get("/", async (c) => {
  const actor = actorQuery.parse(c.req.query("actor") ?? "");

  const db = getDb(c.env.DB);
  const rows = await db
    .select({
      id: cast_members.id,
      character_name: cast_members.character_name,
      title_id: titles.id,
      title: titles.title,
      year: titles.year,
    })
    .from(cast_members)
    .innerJoin(titles, eq(cast_members.title_id, titles.id))
    .where(eq(cast_members.actor_name, actor))
    .orderBy(titles.title);
  return c.json(rows);
});

castRoutes.patch("/:id", authMiddleware, async (c) => {
  const id = idParam.parse(c.req.param("id"));
  const body = updateCastInput.parse(await c.req.json());
  const db = getDb(c.env.DB);

  const existing = await db
    .select({ id: cast_members.id })
    .from(cast_members)
    .where(eq(cast_members.id, id))
    .get();
  if (!existing) return c.json({ error: "Not found" }, 404);

  // COALESCE pattern keeps sql-level semantics; updated_at uses SQLite datetime()
  await c.env.DB.prepare(
    "UPDATE cast_members SET actor_name = COALESCE(?, actor_name), character_name = COALESCE(?, character_name), updated_at = datetime('now') WHERE id = ?",
  )
    .bind(body.actor_name ?? null, body.character_name ?? null, id)
    .run();
  return c.json({ ok: true });
});

castRoutes.delete("/:id", authMiddleware, async (c) => {
  const id = idParam.parse(c.req.param("id"));
  const db = getDb(c.env.DB);

  const existing = await db
    .select({ id: cast_members.id })
    .from(cast_members)
    .where(eq(cast_members.id, id))
    .get();
  if (!existing) return c.json({ error: "Not found" }, 404);

  await db.delete(cast_members).where(eq(cast_members.id, id));
  return c.json({ ok: true });
});
