import { defineConfig, devices } from "@playwright/test";
import { appPort, githubPort } from "./tests/e2e/ports";

const iphone = devices["iPhone 15"];
// Scrollbars that take room, as on Windows.
const desktop = {
  ...devices["Desktop Chrome"],
  viewport: { width: 1440, height: 900 },
  launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] },
};
// Tests that change songs on GitHub run after the others, which count on the songs as they are.
const changes = "**/*.changes.spec.ts";

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/*.spec.ts",
  forbidOnly: !!process.env.CI,
  // One more try in CI only, where a slow machine may miss a wait; a test that then passes shows as flaky.
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${appPort}`,
    screenshot: "only-on-failure",
    trace: "on-first-retry",
  },
  projects: [
    { name: "iphone", use: iphone, testIgnore: changes },
    { name: "desktop", use: desktop, testIgnore: changes },
    {
      name: "iphone-changes",
      use: iphone,
      testMatch: changes,
      dependencies: ["iphone", "desktop"],
    },
    {
      name: "desktop-changes",
      use: desktop,
      testMatch: changes,
      dependencies: ["iphone", "desktop"],
    },
  ],
  webServer: [
    {
      command: "npm run fake-github",
      url: `http://localhost:${githubPort}/`,
      env: { PORT: String(githubPort) },
    },
    {
      command: `npm run build && npm run start -- --port ${appPort}`,
      url: `http://localhost:${appPort}/`,
      timeout: 180_000,
      env: {
        GITHUB_API_URL: `http://localhost:${githubPort}`,
        GITHUB_TOKEN: "e2e-token",
        GITHUB_REPO: "owner/songs",
        GITHUB_BRANCH: "main",
        SONGS_FOLDER: "",
        APP_PASSWORD: "e2e-password-e2e",
        SESSION_SECRET: "e2e-session-secret-e2e-session-secret",
        // As with Skew Protection: the page asks for its files with ?dpl=e2e after them.
        NEXT_DEPLOYMENT_ID: "e2e",
      },
    },
  ],
});
