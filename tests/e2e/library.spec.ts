import { expect, test } from "@playwright/test";
import { expectAccessible, logIn } from "./app";

test("lists the songs from GitHub, also Cyrillic names and a Windows-1251 file", async ({
  page,
}) => {
  await logIn(page);
  await expect(page.getByTestId("sync")).toHaveText("Synced");
  await expect(page.getByText("3 songs")).toBeVisible();
  for (const letter of ["A", "В", "Р"]) {
    await expect(
      page.getByRole("heading", { name: letter, exact: true }),
    ).toBeVisible();
  }
  await expectAccessible(page);

  const evening = page.getByRole("link", { name: /Вечір/ });
  await expect(evening).toContainText("Тестова група");
  await evening.click();
  await expect(page.getByText("Вечір тихо сходить на поля,")).toBeVisible();
  await expect(page.getByText("їжак ґаздує, є що пам'ятати.")).toBeVisible();
});

test("sorts by artist, and keeps the order after a reload", async ({
  page,
}) => {
  await logIn(page);
  await page.getByLabel("Sort").selectOption("artist");
  const artists = page.getByRole("heading", { level: 2 });
  await expect(artists).toHaveText([
    "John Newton",
    "Тестова група",
    "Тестовий гурт",
  ]);
  await page.reload();
  await expect(artists).toHaveText([
    "John Newton",
    "Тестова група",
    "Тестовий гурт",
  ]);
  await expect(page.getByLabel("Sort")).toHaveValue("artist");
});
