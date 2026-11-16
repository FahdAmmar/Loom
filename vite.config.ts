/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import path from "node:path";

// Node 25+ enables an experimental `localStorage` global by default. Without
// --localstorage-file it is unusable, it logs an ExperimentalWarning in every
// test worker, and it stops jsdom from installing its own Storage. Turn it off
// for the workers. The flag is skipped when this Node does not know it (Node 20).
const workerExecArgv = process.allowedNodeEnvironmentFlags.has("--experimental-webstorage")
  ? ["--no-experimental-webstorage"]
  : [];

/**
 * KaTeX lists woff2, woff and ttf for every font. Every browser that can run Loom reads woff2,
 * so the other two formats only add ~800 kB of files that are never requested.
 */
function katexWoff2Only(): Plugin {
  return {
    name: "loom:katex-woff2-only",
    enforce: "pre",
    transform(code, id) {
      if (!/katex(?:-swap)?\.min\.css$/.test(id.split("?")[0])) return null;
      return code.replace(/,url\([^)]+\.(?:woff|ttf)\) format\("(?:woff|truetype)"\)/g, "");
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    katexWoff2Only(),
    react(),
    tailwindcss(),
    VitePWA({
      // "prompt": a new build waits until the person accepts it (see UpdatePrompt),
      // so an in-progress edit is never interrupted by a reload.
      registerType: "prompt",
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      workbox: {
        // Fonts are cached on first use, so unused unicode-range files are never downloaded.
        runtimeCaching: [
          {
            urlPattern: /\.woff2$/,
            handler: "CacheFirst",
            options: {
              cacheName: "fonts",
              expiration: { maxEntries: 8, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
      manifest: {
        name: "Loom",
        short_name: "Loom",
        description: "A calm knowledge workspace weaving pages into a living graph of ideas.",
        start_url: "/",
        display: "standalone",
        background_color: "#f5f3ee",
        theme_color: "#187e5e",
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          {
            src: "maskable-icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        // Stable vendor chunks cache well across releases and load in parallel.
        codeSplitting: {
          groups: [
            {
              name: "react",
              test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/,
            },
            { name: "radix", test: /node_modules[\\/]@radix-ui[\\/]/ },
            { name: "dnd", test: /node_modules[\\/]@dnd-kit[\\/]/ },
            // The editor engine changes far less often than the editor code itself.
            {
              name: "tiptap",
              test: /node_modules[\\/](@tiptap|prosemirror-[^\\/]+|orderedmap|rope-sequence|w3c-keyname|linkifyjs)[\\/]/,
            },
          ],
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    // Windows cannot load the plugin's virtual module in a test worker; see the stub's own comment.
    alias: {
      "virtual:pwa-register/react": path.resolve(
        import.meta.dirname,
        "./src/test/pwaRegisterStub.ts",
      ),
    },
    execArgv: workerExecArgv,
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    // `.kilo/worktrees/` holds a duplicate checkout of this repo. Without
    // this, vitest collects a second, stale copy of every test file and
    // roughly doubles the reported failure count.
    // Vendored skills under `.claude/skills/` ship their own `node:test` files;
    // they are not part of the app and must not run (or fail) under Vitest.
    exclude: ["**/node_modules/**", "**/dist/**", "**/.kilo/**", "**/.claude/skills/**"],
  },
});
