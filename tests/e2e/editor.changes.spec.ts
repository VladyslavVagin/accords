import { expect, test } from "@playwright/test";
import { expectAccessible, logIn, putSong, songOnGitHub } from "./app";

// Each test has a song of its own, so the two projects running side by side never meet.
const nameOf = (title: string) => `${title} ${test.info().project.name}`;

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
