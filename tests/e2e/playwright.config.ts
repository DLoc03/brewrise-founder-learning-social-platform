import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  use: { baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000" },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "npm run start --workspace=@brewrise/web", url: "http://localhost:3000/en", reuseExistingServer: true, timeout: 120_000 },
});
