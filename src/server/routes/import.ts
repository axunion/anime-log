import {
  MAX_CAST_PER_TITLE,
  MAX_IMPORT_ROWS,
  MAX_NAME_LENGTH,
  MAX_YEAR,
  MIN_YEAR,
} from "@shared/schemas/common";
import { sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { createInsertSchema } from "drizzle-zod";
import { Hono } from "hono";
import { z } from "zod";
import { getDb } from "../db/client";
import { history, titles } from "../db/schema";
import { asDeleteBatch, batchAll } from "../lib/batch";
import { buildCastInsertStmts, castRows } from "../lib/cast";
import { authMiddleware } from "../middleware/auth";

export const importRoutes = new Hono<{ Bindings: Env }>();

const importName = z.string().min(1).max(MAX_NAME_LENGTH);
const importYear = z.coerce.number().int().min(MIN_YEAR).max(MAX_YEAR);

const importDataItem = createInsertSchema(titles, {
  title: importName,
  year: importYear,
})
  .pick({ title: true, year: true })
  .extend({
    cast: z
      .array(z.tuple([importName, importName]))
      .max(MAX_CAST_PER_TITLE)
      .default([]),
  });
const importDataSchema = z.array(importDataItem).max(MAX_IMPORT_ROWS);

const importHistoryItem = createInsertSchema(history, {
  year: importYear,
})
  .pick({ year: true })
  .extend({
    title: importName,
    name: importName.optional(),
  });
const importHistorySchema = z.array(importHistoryItem).max(MAX_IMPORT_ROWS);

importRoutes.post("/data", authMiddleware, async (c) => {
  if (c.req.query("confirm") !== "replace-all") {
    return c.json(
      { error: "Missing confirmation: add ?confirm=replace-all" },
      400,
    );
  }
  const body = importDataSchema.parse(await c.req.json());

  // Detect duplicate titles before any destructive operation.
  const titleSet = new Set(body.map((e) => e.title));
  if (titleSet.size !== body.length) {
    return c.json({ error: "Duplicate titles in payload" }, 400);
  }

  const db = getDb(c.env.DB);

  // D1 limits bound parameters to 100 per statement; titles has 2 columns → max 50 rows per chunk.
  const TITLE_CHUNK = 50;
  const chunks = Array.from(
    { length: Math.ceil(body.length / TITLE_CHUNK) },
    (_, i) => body.slice(i * TITLE_CHUNK, (i + 1) * TITLE_CHUNK),
  );

  // Delete all titles (cascading to cast and history), then insert the new
  // titles and their cast in the same transaction, so a failure rolls the
  // delete back too. Cast rows find their title by its unique name.
  const titleInsertStmts = chunks.map((chunk) =>
    db
      .insert(titles)
      .values(chunk.map((e) => ({ title: e.title, year: e.year }))),
  ) as BatchItem<"sqlite">[];
  const castStmts = buildCastInsertStmts(
    db,
    body.flatMap((entry) =>
      castRows(
        sql`(SELECT ${titles.id} FROM ${titles} WHERE ${titles.title} = ${entry.title})`,
        entry.cast.map(([actor_name, character_name]) => ({
          actor_name,
          character_name,
        })),
      ),
    ),
  );
  await batchAll(db, [
    asDeleteBatch(db.delete(titles)),
    ...titleInsertStmts,
    ...castStmts,
  ]);

  return c.json({ imported: body.length });
});

importRoutes.post("/history", authMiddleware, async (c) => {
  if (c.req.query("confirm") !== "replace-all") {
    return c.json(
      { error: "Missing confirmation: add ?confirm=replace-all" },
      400,
    );
  }
  const body = importHistorySchema.parse(await c.req.json());
  const db = getDb(c.env.DB);

  const allTitles = await db
    .select({ id: titles.id, title: titles.title })
    .from(titles);
  const titleMap = new Map(allTitles.map((t) => [t.title, t.id]));

  const orphan = body.find((e) => !titleMap.has(e.title));
  if (orphan) {
    return c.json({ error: "Unknown title", title: orphan.title }, 400);
  }

  // Delete old history and insert the new entries in one transaction.
  const insertStmts = body.map((e, i) =>
    db.insert(history).values({
      // biome-ignore lint/style/noNonNullAssertion: guaranteed non-null by orphan check above
      title_id: titleMap.get(e.title)!,
      display_name: e.name ?? null,
      year: e.year,
      sort_order: i,
    }),
  ) as BatchItem<"sqlite">[];
  await batchAll(db, [asDeleteBatch(db.delete(history)), ...insertStmts]);

  return c.json({ imported: body.length });
});
