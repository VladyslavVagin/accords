import { beforeEach, describe, expect, it, vi } from "vitest";
import { APP, withFakeApi } from "../../tests/api-mock";
import { serverEnv } from "../../tests/server-env";
import { login, logout } from "./api-client";

const { api } = withFakeApi({});

beforeEach(() => {
  vi.stubGlobal("location", new URL(APP));
});

describe("logging in", () => {
  it("logs in with the right password", async () => {
    await expect(login(serverEnv.APP_PASSWORD)).resolves.toBeUndefined();
  });

  it("gives the server's reason when the password is wrong", async () => {
    await expect(login("wrong password")).rejects.toMatchObject({
      status: 401,
      message: "Wrong password.",
      code: "wrong_password",
    });
  });
});

describe("logging out", () => {
  it("asks the server to end the session", async () => {
    await expect(logout()).resolves.toBeUndefined();
    expect(api.calls).toEqual(["POST /api/logout"]);
  });
});
