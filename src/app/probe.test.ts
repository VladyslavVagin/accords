import { expect, it } from "vitest";

it("fails only in CI", () => {
  expect(process.env.CI).toBeUndefined();
});
