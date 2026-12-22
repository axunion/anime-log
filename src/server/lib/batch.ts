import type { BatchItem } from "drizzle-orm/batch";
import type { DB } from "../db/client";

export function asBatch(
  items: BatchItem<"sqlite">[],
): [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]] {
  return items as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]];
}

// Drizzle's delete statement type doesn't satisfy BatchItem<"sqlite"> directly.
export function asDeleteBatch(stmt: unknown): BatchItem<"sqlite"> {
  return stmt as BatchItem<"sqlite">;
}

// Splits rows for multi-row statements: D1 allows 100 bound parameters per
// statement, so a chunk holds at most floor(100 / parameters per row) rows.
export function chunk<T>(rows: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

// Runs every statement in one db.batch() call, which D1 executes as a single
// transaction: on any failure none of them take effect. D1 documents no limit
// on statements per batch, and a batch counts as one query against the
// per-invocation query limit.
export async function batchAll(
  db: DB,
  stmts: BatchItem<"sqlite">[],
): Promise<void> {
  if (stmts.length === 0) return;
  await db.batch(asBatch(stmts));
}
