import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const PASSWORD = "e2e-password-e2e";

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
}

async function logIn(page: Page, password = PASSWORD) {
  await page.goto("/");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

test("opens on the login screen without accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Accords" })).toBeVisible();
  await expectAccessible(page);
});

test("says when the password is wrong", async ({ page }) => {
  await logIn(page, "wrong password");
  // Next.js has an alert of its own (the route announcer), so look for the text.
  await expect(page.getByText("Wrong password.")).toBeVisible();
});

test("logs in, keeps the open song on refresh and goes back", async ({
  page,
}) => {
  await logIn(page);
  await page.getByRole("link", { name: /Ранок/ }).click();
  const title = page.getByRole("heading", { name: "Ранок", level: 1 });
  await expect(title).toBeVisible();
  await page.reload();
  await expect(title).toBeVisible();
  // The title takes the focus for screen readers, without a focus ring.
  await expect(title).toBeFocused();
  await expect(title).toHaveCSS("outline-style", "none");
  await expect(page.getByText("Ранок тихо стука у вікно,")).toBeVisible();
  await expectAccessible(page);

  const library = page.getByRole("heading", { name: "Songs" });
  if (page.viewportSize()!.width < 1024) {
    await page.getByRole("button", { name: "Back" }).click();
    await expect(title).toBeHidden();
  }
  await expect(library).toBeVisible();
  await expect(page.getByRole("link", { name: /Amazing Grace/ })).toBeVisible();
  await expectAccessible(page);
});
