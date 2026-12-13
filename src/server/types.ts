import type { InferSelectModel } from "drizzle-orm";
import type { cast_members, history, titles } from "./db/schema";

export type Title = InferSelectModel<typeof titles>;
export type CastMember = InferSelectModel<typeof cast_members>;
export type HistoryEntry = InferSelectModel<typeof history>;
