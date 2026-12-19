import { expect, test } from "@playwright/test";
import { expectAccessible, logIn } from "./app";

test.beforeEach(({ isMobile }) => {
  test.skip(isMobile, "A desktop's keyboard, mouse and two panes.");
});

test("keeps the library beside the song, the song open marked", async ({
  page,
}) => {
  await logIn(page);
  const grace = page.getByRole("link", { name: /Amazing Grace/ });
  await grace.click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Amazing Grace" }),
  ).toBeVisible();
  await expect(grace).toHaveAttribute("aria-current", "page");
  // In high contrast the system color marks it with a border, leaving the outline to the focus.
  await page.emulateMedia({ forcedColors: "active" });
  await expect(grace).toHaveCSS("border-top-width", "3px");
  await expect(grace).toHaveCSS("outline-style", "none");
  await page.emulateMedia({ forcedColors: "none" });
  // A mouse over a control shades it.
  const refresh = page.getByRole("button", { name: "Refresh" });
  await expect(refresh).toHaveCSS("background-image", "none");
  await refresh.hover();
  await expect(refresh).not.toHaveCSS("background-image", "none");
  await expect(page.getByRole("link", { name: /Вечір/ })).not.toHaveAttribute(
    "aria-current",
  );
  await expectAccessible(page);
});

test("finds and opens a song, and plays it, with the keyboard", async ({
  page,
}) => {
  await logIn(page);
  await expect(page.getByText("3 songs")).toBeVisible();
  await page.keyboard.press("/");
  await page.keyboard.type("grace");
  // The list follows the typing a moment later, with links of its own.
  await expect(page.getByText("1 of 3 songs")).toBeVisible();
  await page.keyboard.press("ArrowDown");
  const grace = page.getByRole("link", { name: /^Amazing Grace/ });
  await expect(grace).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(
    page.getByRole("searchbox", { name: "Search songs" }),
  ).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(grace).toBeFocused();
  await page.keyboard.press("Enter");
  // A screen takes the keys as its title takes the focus.
  const title = page.getByRole("heading", { level: 1, name: "Amazing Grace" });
  await expect(title).toBeFocused();
  const info = page.getByRole("button", { name: /^Key G/ });
  await expect(info).toHaveText("Key G · No capo · english, old");

  // Back to the song's own key at once, so nothing is saved.
  await page.keyboard.press("]");
  await expect(info).toHaveText(/^Key G# \(from G\)/, { timeout: 500 });
  await page.keyboard.press("[");
  await expect(info).toHaveText(/^Key G ·/);

  const line = page
    .getByRole("region", { name: "Amazing Grace" })
    .getByText("Amazing grace!");
  await page.keyboard.press("=");
  await expect(line).toHaveCSS("font-size", "20px");
  await page.keyboard.press("-");
  await expect(line).toHaveCSS("font-size", "18px");
  await line.hover();
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -100);
  await page.keyboard.up("Control");
  await expect(line).toHaveCSS("font-size", "20px");

  // Room to scroll: a song that fits stops at once.
  await page.setViewportSize({ width: 1440, height: 400 });
  const play = page.getByRole("button", { name: "Auto-scroll" });
  await page.keyboard.press("Space");
  await expect(play).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Space");
  await expect(play).toHaveAttribute("aria-pressed", "false");

  const text = page.getByRole("textbox", { name: "Song text" });
  for (const close of ["Escape", "Control+s"]) {
    // E is there once the song is read, which the song screen does again as the editor closes.
    await expect(info).toBeVisible();
    await page.keyboard.press("e");
    await expect(text).toBeVisible();
    await expect(title).toBeFocused();
    await page.keyboard.press(close);
    await expect(text).toBeHidden();
    await expect(title).toBeFocused();
  }

  await page.keyboard.press("Escape");
  await expect(page.getByText("Choose a song.")).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("searchbox")).toBeFocused();
});
