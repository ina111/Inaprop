import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL: "http://localhost:5199",
    launchOptions: { args: ["--enable-unsafe-swiftshader"] },
  },
  webServer: {
    command: "bun run build && bun run vp preview --port 5199 --strictPort",
    url: "http://localhost:5199",
    timeout: 120000,
  },
});
