import { defineConfig, devices } from "@playwright/test";

const PORT = 5174;

export default defineConfig({
  testDir: "e2e",
  // Every test reseeds the single E2E database, so tests must not run concurrently.
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "pnpm e2e:server",
    url: `http://localhost:${PORT}`,
    // Never reuse: if `pnpm dev` fell back to this port, tests would hit the dev database.
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
