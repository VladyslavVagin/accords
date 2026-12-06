import { expect, test } from "@playwright/test";
import { expectAccessible, logIn } from "./app";

test("filters the favorites, also with a search, and keeps them after a reload", async ({
  page,
  isMobile,
}) => {
  await logIn(page);
  const found = page.getByRole("listitem");
  await page.getByRole("link", { name: /Amazing Grace/ }).click();
  await page.getByRole("button", { name: "Favorite", exact: true }).click();
  if (isMobile) await page.getByRole("button", { name: "Back" }).click();

  const favorites = page.getByRole("button", { name: "★ Favorites" });
  await favorites.click();
  await expect(found).toHaveText([/^Amazing Grace/]);
  await expect(page.getByText("1 of 3 songs")).toBeVisible();
  await expectAccessible(page);

  await page.reload();
  await expect(favorites).toHaveAttribute("aria-pressed", "true");
  await expect(found).toHaveText([/^Amazing Grace/]);

  await page.getByRole("searchbox", { name: "Search songs" }).fill("ранок");
  await expect(page.getByText("No songs found.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(found).toHaveText([/^Ранок/]);
});
