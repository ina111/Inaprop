import { defineConfig } from "vite-plus";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  root: "web",
  build: { outDir: "../dist", emptyOutDir: true },
  plugins: [react(), tailwindcss()],
  optimizeDeps: { include: ["replicad", "replicad-opencascadejs"] },
  worker: { format: "es" },
  base: "./",
  server: {
    fs: {
      deny: [
        "**/legacy/**",
        "**/*.pem",
        "**/*.crt",
        "**/*.pfx",
        "**/.git/**",
        "**/.env*",
      ],
    },
  },
});
