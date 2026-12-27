import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "src/Host.Tests/bin/TestRuns/e2e",
  workers: 1,
  timeout: 480000,
  expect: { timeout: 15000 },
  use: {
    actionTimeout: 18000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    viewport: { width: 1440, height: 960 },
  },
});
