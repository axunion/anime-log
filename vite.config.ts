import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

const shared = resolve(__dirname, "src/shared");

// `--mode e2e` (used by `pnpm e2e:server`) runs the Worker from e2e/wrangler.toml
// against its own D1 state, leaving the developer's local data untouched.
export default defineConfig(({ mode }) => {
  const e2e = mode === "e2e";
  return {
    root: "src/client",
    resolve: {
      alias: {
        "@shared": shared,
      },
    },
    plugins: [
      vue(),
      cloudflare({
        configPath: resolve(
          __dirname,
          e2e ? "e2e/wrangler.toml" : "wrangler.toml",
        ),
        persistState: {
          path: resolve(
            __dirname,
            e2e ? ".wrangler/e2e-state" : ".wrangler/state",
          ),
        },
      }),
    ],
    css: {
      transformer: "lightningcss",
    },
    build: {
      outDir: resolve(__dirname, "dist"),
      cssMinify: "lightningcss",
    },
    environments: {
      client: {
        build: {
          outDir: resolve(__dirname, "dist/client"),
          emptyOutDir: true,
          rollupOptions: {
            input: {
              main: resolve(__dirname, "src/client/index.html"),
              admin: resolve(__dirname, "src/client/admin.html"),
            },
          },
        },
      },
    },
  };
});
