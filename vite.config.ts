import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// base "./" so the build works from any path, including GitHub Pages
// project sites (https://user.github.io/repo/).
export default defineConfig({
  root: "client",
  base: "./",
  plugins: [react(), tailwindcss()],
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
