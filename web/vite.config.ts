import { defineConfig } from "vite";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@dice-battle/engine": path.join(dir, "../engine/src/index.ts"),
    },
  },
  server: { port: 5173 },
});
