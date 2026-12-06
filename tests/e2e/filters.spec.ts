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

  const favorites = page.getByRole("button", { name: "Favorites" });
  // The list stays where it is, so the next chip is where it was.
  const sort = page.getByRole("combobox", { name: "Sort" });
  const top = (await sort.boundingBox())!.y;
  await favorites.click();
  await expect(found).toHaveText([/^Amazing Grace/]);
  expect((await sort.boundingBox())!.y).toBe(top);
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

test("chooses tags and a key as played, with the search, and clears them", async ({
  page,
  isMobile,
}) => {
  await logIn(page);
  // The sheet has a list of its own; the songs are links.
  const found = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("link") });
  const sheet = page.getByRole("dialog");
  const choices = sheet.getByRole("listitem");
  await page.getByRole("link", { name: /Amazing Grace/ }).click();
  await page.getByRole("button", { name: "Key up" }).click();
  await page.getByRole("button", { name: "Key up" }).click();
  if (isMobile) await page.getByRole("button", { name: "Back" }).click();

  await page.getByRole("button", { name: "Tags" }).click();
  await expect(sheet.getByRole("heading")).toHaveText("Tags");
  await expect(choices).toHaveText([
    "english 1",
    "new 1",
    "old 2",
    "ukrainian 2",
  ]);
  await sheet.getByRole("checkbox", { name: "old, 2 songs" }).check();
  await expect(found).toHaveText([/^Amazing Grace/, /^Вечір/]);
  await expectAccessible(page);
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("button", { name: "Tags: old" })).toBeFocused();

  await page.getByRole("button", { name: "Key", exact: true }).click();
  await expect(choices).toHaveText(["A 1", "Am 1"]);
  await sheet.getByRole("checkbox", { name: "A, 1 song" }).check();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(found).toHaveText([/^Amazing Grace/]);
  await expect(page.getByText("1 of 3 songs")).toBeVisible();

  const box = page.getByRole("searchbox", { name: "Search songs" });
  await box.fill("вечір");
  await expect(page.getByText("No songs found.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(found).toHaveText([/^Вечір/]);

  // A tap beside the sheet, which lands on the dialog itself.
  await page.getByRole("button", { name: "Artist" }).click();
  if (isMobile) await page.touchscreen.tap(10, 10);
  else await page.mouse.click(10, 10);
  await expect(sheet).toBeHidden();
});
