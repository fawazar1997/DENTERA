import { defineConfig } from "@playwright/test";

// The imaging smoke test runs against the local sample record (?local=1, development only).
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 240_000,
  globalSetup: "./tests/e2e/setup.ts",
  use: {
    baseURL: "http://localhost:3494",
    viewport: { width: 1400, height: 900 },
    acceptDownloads: true,
    trace: "off",
    launchOptions: { args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] },
  },
  webServer: { command: "npx next dev -p 3494", url: "http://localhost:3494", reuseExistingServer: true, timeout: 180_000 },
});
