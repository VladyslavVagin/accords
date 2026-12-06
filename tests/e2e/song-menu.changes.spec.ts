import { expect, type Page, test } from "@playwright/test";
import { expectAccessible, logIn, putSong, songOnGitHub } from "./app";

// Each test has a song of its own, so the two projects running side by side never meet.
async function openNewSong(page: Page, title: string, text: string) {
  const name = `${title} ${test.info().project.name}`;
  const path = `E2E - ${name}.txt`;
  await putSong(path, text);
  await logIn(page);
  await page.getByRole("link", { name }).click();
  return path;
}

const choose = async (page: Page, item: string) => {
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("button", { name: item }).click();
};

test("fits the song to the width until the text size is set by hand", async ({
  page,
}) => {
  // 19 letters on a phone, 59 on a desktop: each fits somewhere between 18 and 36 px.
  const words = page.viewportSize()!.width > 1000 ? 12 : 4;
  const line = Array(words).fill("sing").join(" ");
  await openNewSong(page, "Fit", `G         D\n${line}\n`);
  const song = page.getByRole("region", { name: /Fit/ });
  const size = () =>
    song.evaluate((screen) =>
      parseFloat(getComputedStyle(screen).getPropertyValue("--text-size")),
    );
  await expect(song.getByText(line)).toBeVisible();
  expect(await size()).toBe(18);

  await page.getByRole("button", { name: "More" }).click();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Fit to width" }).click();
  await expect.poll(size).toBeGreaterThan(18);
  const fitted = await size();
  expect(fitted).toBeLessThan(36);
  // The widest line is still one row.
  await expect(song.getByText(line, { exact: true })).toBeVisible();
  await page.reload();
  await expect.poll(size).toBe(fitted);

  await page.getByRole("button", { name: "smaller text" }).click();
  await expect.poll(size).toBeLessThan(fitted);
  await page.getByRole("button", { name: "More" }).click();
  await expect(
    page.getByRole("button", { name: "Fit to width" }),
  ).toHaveAttribute("aria-pressed", "false");
});

test("saves the new key to the file on GitHub", async ({ page }) => {
  const path = await openNewSong(
    page,
    "Key",
    "Key: Am\n\nAm      C\nRows of a song\n",
  );
  await page.getByRole("button", { name: "Key up" }).click();
  await page.getByRole("button", { name: "Key up" }).click();
  await expect(page.getByText("Key Bm (from Am)")).toBeVisible();
  await choose(page, "Save new key to file");
  await expect(page.getByText("Key Bm", { exact: true })).toBeVisible();
  await expect
    .poll(() => songOnGitHub(path))
    .toBe("Key: Bm\n\nBm      D\nRows of a song\n");
  await page.reload();
  await expect(page.getByText("Key Bm", { exact: true })).toBeVisible();
});

test("edits the tags on GitHub", async ({ page }) => {
  const path = await openNewSong(page, "Tags", "Tags: e2e\n\nG\nla la\n");
  await choose(page, "Edit tags");
  await expectAccessible(page);
  await page.getByRole("textbox", { name: "Tags" }).fill("e2e, christmas");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Key G · e2e, christmas")).toBeVisible();
  await expect
    .poll(() => songOnGitHub(path))
    .toBe("Tags: e2e, christmas\n\nG\nla la\n");
});
