import { expect, test } from "@playwright/test";
import { expectAccessible, logIn } from "./app";

test("can be put on the home screen, with its name and icons", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    "href",
    "/manifest.webmanifest",
  );
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
    "href",
    "/apple-icon.png",
  );
  await expect(
    page.locator('meta[name="apple-mobile-web-app-title"]'),
  ).toHaveAttribute("content", "Accords");
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  for (const { src } of manifest.icons) {
    expect((await request.get(src)).ok()).toBe(true);
  }
});

test("starts without internet once it has been opened", async ({
  page,
  context,
}) => {
  await logIn(page);
  const song = page.getByRole("link", { name: /Ранок/ });
  await expect(song).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await expect(song).toBeVisible();
  await song.click();
  await expect(page.getByText("Ранок тихо стука у вікно,")).toBeVisible();
  await expectAccessible(page);
  await context.setOffline(false);
});
