import { MAX_NAME_LENGTH } from "@shared/schemas/common";
import type { SQL } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import type { DB } from "../db/client";
import { cast_members } from "../db/schema";

export const castMemberInput = createInsertSchema(cast_members, {
  actor_name: z.string().min(1).max(MAX_NAME_LENGTH),
  character_name: z.string().min(1).max(MAX_NAME_LENGTH),
}).pick({ actor_name: true, character_name: true });

export type CastRowInsert = {
  // A title-name subquery when the title is inserted in the same batch.
  title_id: number | SQL;
  actor_name: string;
  character_name: string;
  sort_order: number;
};

// Each row binds 4 parameters (title id or the subquery's title name, both
// names, sort_order), and D1 allows 100 per statement.
const CAST_ROWS_PER_INSERT = 25;

export function buildCastInsertStmts(
  db: DB,
  rows: CastRowInsert[],
): BatchItem<"sqlite">[] {
  const stmts: BatchItem<"sqlite">[] = [];
  for (let i = 0; i < rows.length; i += CAST_ROWS_PER_INSERT) {
    stmts.push(
      db
        .insert(cast_members)
        .values(rows.slice(i, i + CAST_ROWS_PER_INSERT)) as BatchItem<"sqlite">,
    );
  }
  return stmts;
}

export function castRows(
  titleId: number | SQL,
  members: { actor_name: string; character_name: string }[],
): CastRowInsert[] {
  return members.map((m, i) => ({
    title_id: titleId,
    actor_name: m.actor_name,
    character_name: m.character_name,
    sort_order: i,
  }));
}
