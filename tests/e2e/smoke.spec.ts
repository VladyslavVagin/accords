import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("home page opens without accessibility violations", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Accords" })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
});
