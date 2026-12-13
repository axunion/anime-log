import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@shared": resolve(__dirname, "src/shared"),
    },
  },
  plugins: [
    // Loads cloudflare.config.ts in its "test" mode (no ASSETS, no rate limiters).
    cloudflareTest({ config: true }),
  ],
  test: {
    name: "server",
    include: ["src/server/**/*.test.ts"],
  },
});
