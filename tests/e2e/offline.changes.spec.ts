import { expect, type Page, test } from "@playwright/test";
import {
  expectAccessible,
  logIn,
  nameOf,
  PASSWORD,
  putSong,
  songOnGitHub,
} from "./app";

async function edit(page: Page, name: string, text: string) {
  await page.getByRole("link", { name }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByRole("textbox", { name: "Song text" }).fill(text);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeFocused();
  if (page.viewportSize()!.width < 1024) {
    await page.getByRole("button", { name: "Back" }).click();
  }
}

test("keeps an edit made offline as not uploaded, and uploads it once online", async ({
  page,
  context,
}) => {
  const name = nameOf("Offline");
  const path = `E2E - ${name}.txt`;
  await putSong(path, "G\nla la\n");
  await logIn(page);
  await expect(page.getByRole("link", { name })).toBeVisible();
  await context.setOffline(true);
  await edit(page, name, "G\nla la offline\n");
  const song = page.getByRole("link", { name });
  await expect(song).toContainText("Not uploaded");
  await expect(page.getByTestId("sync")).toHaveText(
    "Offline · 1 song not uploaded",
  );
  await expectAccessible(page);
  expect(await songOnGitHub(path)).toBe("G\nla la\n");

  await context.setOffline(false);
  await expect.poll(() => songOnGitHub(path)).toBe("G\nla la offline\n");
  await expect(song).not.toContainText("Not uploaded");
  await expect(page.getByTestId("sync")).toHaveText("Synced");
});

test("asks to log in again once the session has ended, keeping an edit not sent", async ({
  page,
  context,
}) => {
  const name = nameOf("Session");
  const path = `E2E - ${name}.txt`;
  await putSong(path, "G\nla la\n");
  await logIn(page);
  await expect(page.getByRole("link", { name })).toBeVisible();
  await context.clearCookies();
  await edit(page, name, "G\nla la again\n");
  await expect(page.getByLabel("Password")).toBeVisible();
  await expectAccessible(page);
  expect(await songOnGitHub(path)).toBe("G\nla la\n");

  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("link", { name })).toBeVisible();
  await expect.poll(() => songOnGitHub(path)).toBe("G\nla la again\n");
});
