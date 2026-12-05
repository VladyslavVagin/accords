import { defineConfig, devices } from "@playwright/test";

const appPort = 3100;
const githubPort = 3101;

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/*.spec.ts",
  forbidOnly: !!process.env.CI,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${appPort}`,
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "iphone", use: { ...devices["iPhone 15"] } },
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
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
        APP_PASSWORD: "e2e-password-e2e",
        SESSION_SECRET: "e2e-session-secret-e2e-session-secret",
      },
    },
  ],
});
