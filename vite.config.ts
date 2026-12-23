import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";

/** Fills in dist/sw.js and writes dist/offline.json: what the front page needs
 *  straight away, and everything else in the order players are likely to want. */
function offlinePlugin(): Plugin {
  let out = "";
  return {
    name: "tm-offline",
    apply: "build",
    configResolved(c) { out = resolve(c.root, c.build.outDir); },
    closeBundle() {
      const files = (readdirSync(out, { recursive: true }) as string[]).map((f) => f.replaceAll("\\", "/")).filter((f) => statSync(join(out, f)).isFile());
      const html = readFileSync(join(out, "index.html"), "utf8");
      // Every browser the game runs in takes woff2; the Vietnamese cut is never used.
      const assets = files.filter((f) => f.startsWith("assets/") && !f.endsWith(".woff") && !f.includes("vietnamese"));
      const start = assets.filter((f) => html.includes(f) || (/-latin-\d/.test(f) && f.endsWith(".woff2")));
      const extra = /\/(players-|leeds-supplement|pl-player-imagery)/;
      const order = (f: string) => (f.includes("/data-") ? 1 : extra.test(f) ? 2 : 0);
      const later = assets.filter((f) => !start.includes(f)).sort((a, b) => order(a) - order(b) || a.localeCompare(b));
      const cache = "tight-margins-assets";
      writeFileSync(join(out, "offline.json"), JSON.stringify({ cache, files: later.map((f) => [f, statSync(join(out, f)).size]) }));
      const shell = ["index.html", "offline.json", "favicon.svg", "icon.webp", "manifest.webmanifest",
        ...files.filter((f) => /^art\/[^/]+\.webp$/.test(f) || f.startsWith("art/badges/leagues/"))];
      const swPath = join(out, "sw.js");
      const sw = readFileSync(swPath, "utf8");
      const h = createHash("sha256").update(sw);
      for (const f of files.filter((x) => x !== "sw.js").sort()) h.update(f).update(f.startsWith("assets/") || f.endsWith(".mp4") ? "" : readFileSync(join(out, f)));
      writeFileSync(swPath, sw
        .replace("__BUILD__", h.digest("hex").slice(0, 12))
        .replace("__SHELL_FILES__", JSON.stringify(shell))
        .replace("__START_ASSETS__", JSON.stringify(start))
        .replace("__ALL_ASSETS__", JSON.stringify(assets)));
    },
  };
}

// base "./" so the build works from any path, including GitHub Pages
// project sites (https://user.github.io/repo/).
export default defineConfig({
  root: "client",
  base: "./",
  plugins: [react(), tailwindcss(), offlinePlugin()],
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    chunkSizeWarningLimit: 8000,
    rollupOptions: {
      output: {
        // Datasets are separate chunks that load only when a mode that needs them opens.
        manualChunks(id) {
          if (id.includes("data/players.json")) return "data-players";
          if (id.includes("data/profiles.json")) return "data-profiles";
          if (id.includes("data/leagues.json") || id.includes("data/championship.json")) return "data-career";
          if (/node_modules\/(react|react-dom|scheduler|@tanstack)\//.test(id)) return "vendor";
          return undefined;
        },
      },
    },
  },
});
