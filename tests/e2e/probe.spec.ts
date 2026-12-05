import { expect, test } from "@playwright/test";

test("fails on purpose", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Not here" })).toBeVisible({
    timeout: 2000,
  });
});
