import { expect, type Page, test } from "@playwright/test";
import { expectAccessible, logIn, nameOf, putSong, songOnGitHub } from "./app";

async function openNewSong(page: Page, title: string, text: string) {
  const name = nameOf(title);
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

test("saves the new key into the song on GitHub", async ({ page }) => {
  const path = await openNewSong(
    page,
    "Key",
    "Key: Am\n\nAm      C\nRows of a song\n",
  );
  await page.getByRole("button", { name: "Key up" }).click();
  await page.getByRole("button", { name: "Key up" }).click();
  // Shown at once, saved a second later.
  await expect(page.locator("b").first()).toHaveText("Bm");
  await expect(
    page.getByText("Key Bm · No capo", { exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => songOnGitHub(path))
    .toBe("Key: Bm\n\nBm      D\nRows of a song\n");
  await page.reload();
  await expect(
    page.getByText("Key Bm · No capo", { exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Key down" }).click();
  await page.getByRole("button", { name: "Key down" }).click();
  await expect
    .poll(() => songOnGitHub(path))
    .toBe("Key: Am\n\nAm      C\nRows of a song\n");
});

test("edits the tags on GitHub", async ({ page }) => {
  const path = await openNewSong(page, "Tags", "Tags: e2e\n\nG\nla la\n");
  await choose(page, "Edit tags");
  await expectAccessible(page);
  await page.getByRole("textbox", { name: "Tags" }).fill("e2e, christmas");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByText("Key G · No capo · e2e, christmas"),
  ).toBeVisible();
  await expect
    .poll(() => songOnGitHub(path))
    .toBe("Tags: e2e, christmas\n\nG\nla la\n");
});

test("sets the capo on GitHub with a tap on the info line", async ({
  page,
}) => {
  const path = await openNewSong(page, "Capo", "Key: G\n\nG\nla la\n");
  await page.getByText("Key G · No capo").click();
  const frets = page.getByRole("group", { name: "Capo" });
  await expect(frets.getByRole("button", { name: "No capo" })).toBeFocused();
  await expectAccessible(page);
  await frets.getByRole("button", { name: "3", exact: true }).click();
  await expect(frets).toBeHidden();
  await expect(page.getByText("Key G · Capo 3")).toBeVisible();
  await expect
    .poll(() => songOnGitHub(path))
    .toBe("Key: G\nCapo: 3\n\nG\nla la\n");
});

test("deletes the song on GitHub", async ({ page, isMobile }) => {
  const path = await openNewSong(page, "Delete", "G\nla la\n");
  page.once("dialog", (dialog) => void dialog.accept());
  await choose(page, "Delete");
  await expect(
    isMobile
      ? page.getByRole("heading", { name: "Songs" })
      : page.getByText("Choose a song."),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: nameOf("Delete") })).toHaveCount(
    0,
  );
  await expect.poll(() => songOnGitHub(path)).toBeUndefined();
});

// The song changes on the PC while the phone saves it in a new key.
async function conflict(page: Page, title: string) {
  const path = await openNewSong(page, title, "Key: Am\n\nAm\nla la\n");
  await putSong(path, "Key: Am\n\nAm\nla la from the PC\n");
  await page.getByRole("button", { name: "Key up" }).click();
  await page.getByRole("button", { name: "Key up" }).click();
  const banner = page.getByRole("alert").filter({ hasText: "GitHub" });
  await expect(banner).toHaveText("This song was changed on GitHub too.");
  return { path, banner };
}

test("keeps the phone's version over the PC's", async ({ page }) => {
  const { path, banner } = await conflict(page, "Mine");
  await expectAccessible(page);
  await page.getByRole("button", { name: "Keep mine" }).click();
  await expect(banner).toBeHidden();
  await expect.poll(() => songOnGitHub(path)).toBe("Key: Bm\n\nBm\nla la\n");
});

test("takes the PC's version instead", async ({ page }) => {
  const { path, banner } = await conflict(page, "Theirs");
  // The choice starts a sync: its pull begins once anything waiting was uploaded.
  const pulled = page.waitForResponse(
    (response) =>
      response.request().method() === "GET" &&
      new URL(response.url()).pathname === "/api/songs",
  );
  await page.getByRole("button", { name: "Use GitHub version" }).click();
  await expect(banner).toBeHidden();
  await expect(page.getByText("la la from the PC")).toBeVisible();
  await expect(
    page.getByText("Key Am · No capo", { exact: true }),
  ).toBeVisible();
  await pulled;
  expect(await songOnGitHub(path)).toBe("Key: Am\n\nAm\nla la from the PC\n");
});
