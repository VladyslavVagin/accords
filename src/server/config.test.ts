import { describe, expect, it } from "vitest";
import { serverEnv } from "../../tests/server-env";
import { config } from "./config";

const problem = (env: Record<string, string>) => {
  try {
    config(env);
    return "";
  } catch (error) {
    return (error as Error).message;
  }
};

describe("config", () => {
  it("reads the settings and fills in the defaults", () => {
    expect(config({ ...serverEnv, PATH: "/bin" })).toEqual({
      ...serverEnv,
      SONGS_FOLDER: "",
      GITHUB_API_URL: "https://api.github.com",
    });
  });

  it("treats a setting copied empty from .env.example as unset", () => {
    expect(
      config({ ...serverEnv, SONGS_FOLDER: "", GITHUB_API_URL: "" }),
    ).toMatchObject({
      SONGS_FOLDER: "",
      GITHUB_API_URL: "https://api.github.com",
    });
  });

  it("names every setting that is missing or wrong, never its value", () => {
    const message = problem({
      ...serverEnv,
      GITHUB_TOKEN: "",
      GITHUB_REPO: "songs",
      APP_PASSWORD: "short pass",
      SESSION_SECRET: "short secret",
    });
    for (const name of [
      "GITHUB_TOKEN",
      "GITHUB_REPO",
      "APP_PASSWORD",
      "SESSION_SECRET",
    ]) {
      expect(message).toContain(name);
    }
    expect(message).not.toMatch(/short pass|short secret/);
    expect(problem({ ...serverEnv, GITHUB_BRANCH: "" })).toContain(
      "GITHUB_BRANCH",
    );
  });
});
