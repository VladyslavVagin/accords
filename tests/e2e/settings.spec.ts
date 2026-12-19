import { expect, test } from "@playwright/test";
import { expectAccessible, logIn } from "./app";

test("sets the theme and the text size, and downloads every song again", async ({
  page,
}) => {
  await logIn(page);
  await expect(page.getByText("3 songs")).toBeVisible();
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Settings" }),
  ).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("radio", { name: "Dark" }).check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expectAccessible(page);
  await page.getByRole("button", { name: "A+ bigger text" }).click();

  await page.getByRole("button", { name: "Download all songs again" }).click();
  await expect(
    page.getByText("Every song was downloaded again."),
  ).toBeVisible();

  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByText("3 songs")).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("link", { name: /Amazing Grace/ }).click();
  await expect(page.getByText("Amazing grace!")).toHaveCSS("font-size", "20px");
  await expectAccessible(page);
});

test("logs out, and the songs leave the device", async ({ page }) => {
  await logIn(page);
  await expect(page.getByText("3 songs")).toBeVisible();
  await page.getByRole("link", { name: "Settings" }).click();
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByLabel("Password")).toBeVisible();
  const kept = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        indexedDB.open("accords").onsuccess = (event) => {
          const db = (event.target as IDBOpenDBRequest).result;
          db.transaction("songs").objectStore("songs").count().onsuccess = (
            counted,
          ) => resolve((counted.target as IDBRequest<number>).result);
        };
      }),
  );
  expect(kept).toBe(0);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);

  await page.getByLabel("Password").fill("e2e-password-e2e");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("3 songs")).toBeVisible();
});
