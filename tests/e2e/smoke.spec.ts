import { expect, test } from "@playwright/test";
import { expectAccessible, logIn } from "./app";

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
  await expectAccessible(page);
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

test("sends the security headers, and works under them", async ({ page }) => {
  const refused: string[] = [];
  page.on("console", (message) => {
    if (/Content.Security.Policy/.test(message.text())) {
      refused.push(message.text());
    }
  });
  const answer = await page.goto("/");
  expect(answer!.headers()).toMatchObject({
    "x-content-type-options": "nosniff",
    "referrer-policy": "same-origin",
  });
  expect(answer!.headers()["content-security-policy"]).toContain(
    "frame-ancestors 'none'",
  );
  const api = await page.request.get("/api/songs");
  expect(api.headers()["content-security-policy"]).toContain(
    "default-src 'self'",
  );

  await logIn(page);
  await page.getByRole("link", { name: /Ранок/ }).click();
  await expect(page.getByText("Ранок тихо стука у вікно,")).toBeVisible();
  expect(refused).toEqual([]);
});
