import { expect, test } from "@playwright/test";
import { expectAccessible, logIn } from "./app";

test.beforeEach(async ({ page }) => {
  await logIn(page);
  await page.getByRole("link", { name: /Amazing Grace/ }).click();
  await expect(page.getByText("Key G · english, old")).toBeVisible();
});

test("shows the sheet within the screen, chords over the words", async ({
  page,
}) => {
  const sheet = page.getByRole("region", { name: "Amazing Grace" });
  // Long lines wrap: nothing runs off the side of the screen.
  const overflow = await sheet.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(sheet.locator("b").first()).toHaveText("G");
  // The song is short, and its toolbar is still at the bottom of the screen.
  const bar = await page.getByRole("toolbar", { name: "Song" }).boundingBox();
  expect(bar!.y + bar!.height).toBeCloseTo(page.viewportSize()!.height, 0);
  await expectAccessible(page);
});

test("changes the key and keeps it after a reload", async ({ page }) => {
  await page.getByRole("button", { name: "Key up" }).click();
  await page.getByRole("button", { name: "Key up" }).click();
  await expect(page.getByText("Key A (from G) · english, old")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Key A (from G) · english, old")).toBeVisible();
  await expect(page.locator("b").first()).toHaveText("A");
});

test("makes the text bigger", async ({ page }) => {
  const chord = page.locator("b").first();
  const size = () => chord.evaluate((b) => getComputedStyle(b).fontSize);
  expect(await size()).toBe("18px");
  await page.getByRole("button", { name: "bigger text" }).click();
  await expect.poll(size).toBe("20px");
});

test("stars the song and keeps the star after a reload", async ({ page }) => {
  const star = page.getByRole("button", { name: "Favorite" });
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(star).toHaveAttribute("aria-pressed", "true");
});
