import { expect, test } from "@playwright/test";
import { expectAccessible, logIn } from "./app";

test("finds songs while typing: title, artist, lyrics, a small typo; × clears", async ({
  page,
}) => {
  await logIn(page);
  const box = page.getByRole("searchbox", { name: "Search songs" });
  const found = page.getByRole("listitem");
  // The library's title takes the focus as it shows; keys typed before would go there.
  await expect(page.getByRole("heading", { name: "Songs" })).toBeFocused();

  await box.pressSequentially("ра");
  await box.pressSequentially("н");
  await expect(found).toHaveText([/^Ранок/]);
  await expect(found.locator("mark").first()).toHaveText("Ранок");
  await expect(page.getByText("1 of 3 songs")).toBeVisible();

  await box.fill("newton");
  await expect(found).toHaveText([/^Amazing Grace/]);

  await box.fill("amazng sweet");
  await expect(found).toHaveText([
    "Amazing GraceJohn NewtonAmazing grace! How sweet the sound",
  ]);

  await box.fill("памятати");
  await expect(found).toHaveText([/їжак ґаздує, є що пам'ятати\.$/]);
  await expect(found.locator("mark")).toHaveText("пам'ятати");
  await expectAccessible(page);

  const clear = page.getByRole("button", { name: "Clear search" });
  await clear.click();
  await expect(box).toHaveValue("");
  await expect(box).toBeFocused();
  await expect(page.getByText("3 songs")).toBeVisible();
  await expect(found).toHaveCount(3);
  await expect(clear).toBeHidden();
});

test("keeps the search after Back from a song found", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "Two panes keep the library on screen.");
  await logIn(page);
  const box = page.getByRole("searchbox", { name: "Search songs" });
  await box.fill("вечір");
  await box.press("Enter");
  await page.getByRole("link", { name: /Вечір/ }).click();
  await expect(page.getByRole("heading", { name: "Вечір" })).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(box).toHaveValue("вечір");
  await expect(page.getByRole("listitem")).toHaveCount(1);
});
