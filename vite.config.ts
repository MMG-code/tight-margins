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


/** Emits the approved manager intro (stored as base64 parts in assets-src/
 *  because the GitHub connector cannot push binary files) as real media
 *  files in dist/media/, and serves them decoded in dev. */
function introMediaPlugin(): Plugin {
  const dir = resolve(__dirname, "assets-src");
  const read = (name: string) => {
    if (name.endsWith(".mp4")) {
      const parts = readdirSync(dir).filter((f) => f.startsWith("intro-manager-v5.mp4.b64.")).sort();
      return Buffer.from(parts.map((f) => readFileSync(join(dir, f), "utf8")).join(""), "base64");
    }
    if (name.endsWith(".webp")) return Buffer.from(readFileSync(join(dir, "tight-margins-logo.webp.b64"), "utf8"), "base64");
    return Buffer.from(readFileSync(join(dir, "intro-manager-v5-poster.jpg.b64"), "utf8"), "base64");
  };
  const files: Record<string, string> = {
    "media/intro-manager-v5.mp4": "video/mp4",
    "media/intro-manager-v5-poster.jpg": "image/jpeg",
    "media/tight-margins-logo.webp": "image/webp",
  };
  return {
    name: "tm-intro-media",
    generateBundle() {
      for (const fileName of Object.keys(files)) {
        this.emitFile({ type: "asset", fileName, source: read(fileName) });
      }
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = (req.url ?? "").replace(/^\//, "").split("?")[0] ?? "";
        if (!(name in files)) return next();
        const body = read(name);
        res.setHeader("Content-Type", files[name] ?? "application/octet-stream");
        res.setHeader("Content-Length", body.length);
        res.end(body);
      });
    },
  };
}

// base "./" so the build works from any path, including GitHub Pages
// project sites (https://user.github.io/repo/).
export default defineConfig({
  root: "client",
  base: "./",
  plugins: [react(), tailwindcss(), introMediaPlugin(), offlinePlugin()],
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
