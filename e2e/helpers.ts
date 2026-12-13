import { type APIRequestContext, expect } from "@playwright/test";

// Matches the e2e-mode API_TOKEN in cloudflare.config.ts; also the admin page's secret path.
export const API_TOKEN = "e2e-token";

type SeedTitle = { title: string; year: number; cast?: [string, string][] };
type SeedHistory = { title: string; year: number; name?: string };

// Replaces all data through the import API, so each test starts from a known state.
export async function seed(
  request: APIRequestContext,
  data: { titles: SeedTitle[]; history?: SeedHistory[] },
) {
  for (const [kind, body] of [
    ["data", data.titles],
    ["history", data.history ?? []],
  ] as const) {
    const res = await request.post(`/api/import/${kind}?confirm=replace-all`, {
      headers: { Authorization: `Bearer ${API_TOKEN}` },
      data: body,
    });
    expect(res.ok(), await res.text()).toBe(true);
  }
}
