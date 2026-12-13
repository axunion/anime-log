import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

const shared = resolve(__dirname, "src/shared");

// `--mode e2e` (used by `pnpm e2e:server`) selects the e2e Worker config in
// cloudflare.config.ts and its own D1 state, leaving the developer's local data untouched.
export default defineConfig(({ mode }) => {
  const e2e = mode === "e2e";
  return {
    publicDir: "src/client/public",
    server: {
      // The Vite root is the project root, so keep personal data and local
      // secrets off the dev server (the first entries are Vite's defaults).
      fs: {
        deny: [
          ".env",
          ".env.*",
          "*.{crt,pem,key,p12,pfx,cer,der}",
          ".npmrc",
          ".yarnrc.yml",
          "**/.git/**",
          ".dev.vars*",
          `${resolve(__dirname, "data")}/**`,
        ],
      },
    },
    resolve: {
      alias: {
        "@shared": shared,
      },
    },
    plugins: [
      vue(),
      cloudflare({
        persistState: {
          path: resolve(
            __dirname,
            e2e ? ".cloudflare/e2e-state" : ".cloudflare/state",
          ),
        },
      }),
    ],
    css: {
      transformer: "lightningcss",
    },
    build: {
      cssMinify: "lightningcss",
    },
    environments: {
      client: {
        build: {
          rollupOptions: {
            input: {
              main: resolve(__dirname, "index.html"),
              admin: resolve(__dirname, "admin.html"),
            },
          },
        },
      },
    },
  };
});
