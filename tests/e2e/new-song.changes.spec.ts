import { expect, type Page, test } from "@playwright/test";
import { expectAccessible, logIn, putSong, songOnGitHub } from "./app";

// Each test has a song of its own, so the two projects running side by side never meet.
const nameOf = (title: string) => `${title} ${test.info().project.name}`;

async function add(page: Page, item: string) {
  await page.getByRole("button", { name: "Add song" }).click();
  await page.getByRole("button", { name: item }).click();
}

const field = (page: Page, name: string) => page.getByRole("textbox", { name });

test("makes a new song and saves it to GitHub", async ({ page }) => {
  const title = nameOf("New");
  await logIn(page);
  await add(page, "New song");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Write a title.")).toBeVisible();
  await expect(field(page, "Title")).toBeFocused();
  await expectAccessible(page);

  await field(page, "Artist").fill("E2E");
  await field(page, "Title").fill(title);
  await field(page, "Key").fill("G");
  await field(page, "Tags").fill("new, e2e");
  await field(page, "Song text").fill("G\nla la\n");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: title }),
  ).toBeVisible();
  await expect
    .poll(() => songOnGitHub(`E2E - ${title}.txt`))
    .toBe("Tags: new, e2e, english\nKey: G\n\nG\nla la\n");
});

test("makes a song in chord mode, the chords in the right columns", async ({
  page,
}) => {
  const title = nameOf("Chords");
  await logIn(page);
  await add(page, "New song");
  await field(page, "Artist").fill("E2E");
  await field(page, "Title").fill(title);
  await field(page, "Song text").fill("Тихо в полі\nвітер грає\n");
  await page.getByRole("button", { name: "Chords" }).click();
  const letter = (line: number, column: number) =>
    page.locator(`[data-line="${line}"] [data-column="${column}"]`);
  const picker = page.getByRole("dialog");
  const choose = (group: string, name: string) =>
    picker
      .getByRole("group", { name: group })
      .getByRole("button", { name, exact: true })
      .click();

  await letter(0, 0).click();
  await choose("Root", "A");
  await choose("Type", "m");
  await expectAccessible(page);
  await picker.getByRole("button", { name: "Put Am" }).click();
  await letter(1, 7).click();
  await choose("Root", "C");
  await picker.getByRole("button", { name: "Put C" }).click();
  await letter(2, 6).click();
  await choose("In this song", "Am");
  await page.getByRole("button", { name: "C", exact: true }).click();
  await picker.getByRole("button", { name: "Move right" }).click();
  await picker.getByRole("button", { name: "Cancel" }).click();
  await expect(picker).toBeHidden();
  await expectAccessible(page);

  await page.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: title }),
  ).toBeVisible();
  await expect
    .poll(() => songOnGitHub(`E2E - ${title}.txt`))
    .toBe(
      "Tags: new, ukrainian\n\nAm      C\nТихо в полі\n      Am\nвітер грає\n",
    );
});

test("imports a .txt file written in Windows-1251", async ({ page }) => {
  const title = nameOf("Import");
  await logIn(page);
  const chooser = page.waitForEvent("filechooser");
  await add(page, "Import .txt");
  // "Ранок тихо" and a Windows line end, in Windows-1251.
  const bytes = [0xd0, 0xe0, 0xed, 0xee, 0xea, 0x20, 0xf2, 0xe8, 0xf5, 0xee];
  await (
    await chooser
  ).setFiles({
    name: `E2E - ${title}.txt`,
    mimeType: "text/plain",
    buffer: Buffer.from([...bytes, 0x0d, 0x0a]),
  });
  await expect(field(page, "Title")).toHaveValue(title);
  await expect(field(page, "Song text")).toHaveValue("Ранок тихо\n");
  await page.getByRole("button", { name: "Save" }).click();
  await expect
    .poll(() => songOnGitHub(`E2E - ${title}.txt`))
    .toBe("Tags: new\n\nРанок тихо\n");
});

test("makes a copy of a song on GitHub", async ({ page }) => {
  const name = nameOf("Copy");
  await putSong(`E2E - ${name}.txt`, "Tags: e2e\nKey: G\n\nG\nla la\n");
  await logIn(page);
  await page.getByRole("link", { name }).click();
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("button", { name: "Duplicate" }).click();
  await expect(field(page, "Title")).toHaveValue(`${name} (2)`);
  await page.getByRole("button", { name: "Save" }).click();
  await expect
    .poll(() => songOnGitHub(`E2E - ${name} (2).txt`))
    .toBe("Tags: new, e2e, english\nKey: G\n\nG\nla la\n");
});
