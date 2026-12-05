import { afterEach, beforeEach, vi } from "vitest";

export const serverEnv = {
  GITHUB_TOKEN: "test-token",
  GITHUB_REPO: "owner/songs",
  GITHUB_BRANCH: "main",
  APP_PASSWORD: "test-password-1",
  SESSION_SECRET: "test-session-secret-test-session-secret",
};

export function withServerEnv() {
  beforeEach(() => {
    for (const [name, value] of Object.entries(serverEnv)) {
      vi.stubEnv(name, value);
    }
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });
}
