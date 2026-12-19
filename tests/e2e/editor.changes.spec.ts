import { expect, test } from "@playwright/test";
import { expectAccessible, logIn, nameOf, putSong, songOnGitHub } from "./app";

test("edits the text and saves it to GitHub", async ({ page }) => {
  const name = nameOf("Edit");
  const path = `E2E - ${name}.txt`;
  await putSong(path, "G\nla la\n");
  await logIn(page);
  await page.getByRole("link", { name }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  const text = page.getByRole("textbox", { name: "Song text" });
  await expect(text).toHaveValue("G\nla la\n");
  await expect(text).toHaveCSS("font-size", "16px");
  await expectAccessible(page);

  await text.fill("G\nla la la\n");
  const asked: string[] = [];
  page.on("dialog", (dialog) => {
    asked.push(dialog.message());
    void dialog.dismiss();
  });
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.goBack();
  await expect(text).toHaveValue("G\nla la la\n");
  expect(asked).toEqual(Array(2).fill("Leave without saving your changes?"));
  expect(page.url()).toContain("#/edit/");

  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("la la la")).toBeVisible();
  await expect.poll(() => songOnGitHub(path)).toBe("G\nla la la\n");
});

// An iPhone may close the app while it is in the background.
test("opens again with the text typed when the app was closed in the background", async ({
  page,
  context,
}) => {
  const name = nameOf("Closed");
  const path = `E2E - ${name}.txt`;
  await putSong(path, "G\nla la\n");
  await logIn(page);
  await page.getByRole("link", { name }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByRole("textbox", { name: "Song text" }).fill("G\nla la la\n");
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.close();

  const again = await context.newPage();
  await again.goto("/");
  await expect(again.getByRole("textbox", { name: "Song text" })).toHaveValue(
    "G\nla la la\n",
  );
  await again.getByRole("button", { name: "Save" }).click();
  await expect(again.getByText("la la la")).toBeVisible();
  await expect.poll(() => songOnGitHub(path)).toBe("G\nla la la\n");
});

test("saves with Ctrl+S on a desktop", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard shortcuts are for a desktop");
  const name = nameOf("Keys");
  const path = `E2E - ${name}.txt`;
  await putSong(path, "G\nla la\n");
  await logIn(page);
  await page.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeFocused();
  // E is there once the song is read.
  await expect(page.getByRole("button", { name: /^Key G/ })).toBeVisible();
  await page.keyboard.press("e");
  const text = page.getByRole("textbox", { name: "Song text" });
  await text.fill("G\nla la keys\n");
  await page.keyboard.press("Control+s");
  await expect(text).toBeHidden();
  await expect(page.getByText("la la keys")).toBeVisible();
  await expect.poll(() => songOnGitHub(path)).toBe("G\nla la keys\n");
});
