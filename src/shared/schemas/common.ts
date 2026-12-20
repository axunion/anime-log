import { z } from "zod";
import { MAX_YEAR, MIN_YEAR } from "../constants";

export const idParam = z.coerce.number().int().positive();

// Input size caps shared across validation schemas. Defense in depth: bound
// per-request payload size even for token-authenticated write endpoints.
export const MAX_NAME_LENGTH = 200;
export const MAX_CAST_PER_TITLE = 500;
export const MAX_IMPORT_ROWS = 10000;

export { MAX_YEAR, MIN_YEAR };
export const yearInput = z.number().int().min(MIN_YEAR).max(MAX_YEAR);
