import { expect, type Page, test } from "@playwright/test";
import { expectAccessible, logIn } from "./app";

test.beforeEach(async ({ page }) => {
  await logIn(page);
  await page.getByRole("link", { name: /Amazing Grace/ }).click();
  await expect(page.getByText("Key G · english, old")).toBeVisible();
});

test("shows the sheet within the screen, chords over the words", async ({
  page,
}) => {
  const sheet = page.getByRole("region", { name: "Amazing Grace" });
  // Long lines wrap, with chords or without: no row runs past its own edge.
  const fits = await sheet.evaluate((screen) =>
    [...screen.querySelectorAll("div")].every(
      (row) => row.scrollWidth <= row.clientWidth,
    ),
  );
  expect(fits).toBe(true);
  await expect(sheet.locator("b").first()).toHaveText("G");
  // The song is short, and its toolbar is still at the bottom of the screen.
  const bar = await page.getByRole("group", { name: "Song" }).boundingBox();
  expect(bar!.y + bar!.height).toBeCloseTo(page.viewportSize()!.height, 0);
  await expectAccessible(page);
});

// So the text can be pinched back up from the room left under a song made small.
test("takes a pinch anywhere above the toolbar, also under a short song", async ({
  page,
}) => {
  for (let i = 0; i < 5; i++) {
    await page.getByRole("button", { name: "smaller text" }).click();
  }
  const chord = page.locator("b").first();
  await expect
    .poll(() => chord.evaluate((b) => getComputedStyle(b).fontSize))
    .toBe("8px");
  const bar = await page.getByRole("group", { name: "Song" }).boundingBox();
  // The pinch is the sheet's where it does not leave the page to zoom.
  const pinchable = await page.evaluate(
    ([x, y]) => {
      let at = document.elementFromPoint(x!, y!);
      while (at && getComputedStyle(at).touchAction !== "pan-x pan-y") {
        at = at.parentElement;
      }
      return at !== null;
    },
    [bar!.x + 20, bar!.y - 4],
  );
  expect(pinchable).toBe(true);
});

test("keeps the title and info line over the sheet as it scrolls", async ({
  page,
}) => {
  for (let i = 0; i < 9; i++) {
    await page.getByRole("button", { name: "bigger text" }).click();
  }
  await page.setViewportSize({ ...page.viewportSize()!, height: 500 });
  await page.getByText("The hour I first believed.").scrollIntoViewIfNeeded();
  const info = page.getByText("Key G · english, old");
  const box = (await info.boundingBox())!;
  const onTop = await info.evaluate(
    (line, [x, y]) => line.contains(document.elementFromPoint(x!, y!)),
    [box.x + 10, box.y + box.height / 2],
  );
  expect(onTop).toBe(true);
});

test("changes the key and keeps it after a reload", async ({ page }) => {
  await page.getByRole("button", { name: "Key up" }).click();
  await page.getByRole("button", { name: "Key up" }).click();
  await expect(page.getByText("Key A (from G) · english, old")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Key A (from G) · english, old")).toBeVisible();
  await expect(page.locator("b").first()).toHaveText("A");
});

// A scrollbar that takes room must not narrow the song: Fit to width would follow it round.
async function growsAsWide(page: Page) {
  const song = page.getByRole("region", { name: "Amazing Grace" });
  const width = () => song.evaluate((screen) => screen.clientWidth);
  const height = () => song.evaluate((screen) => screen.scrollHeight);
  for (let i = 0; i < 3; i++) {
    await page.getByRole("button", { name: "smaller text" }).click();
  }
  await expect.poll(height).toBeLessThanOrEqual(page.viewportSize()!.height);
  const short = await width();
  for (let i = 0; i < 12; i++) {
    await page.getByRole("button", { name: "bigger text" }).click();
  }
  await expect.poll(height).toBeGreaterThan(page.viewportSize()!.height);
  expect(await width()).toBe(short);
}

test("keeps the song as wide when it grows taller than the screen", async ({
  page,
}) => {
  // Two panes leave the page no room to keep, and a phone's scrollbars take none: the app reaches the edge.
  const right = await page
    .getByRole("main")
    .evaluate((main) => main.getBoundingClientRect().right);
  expect(right).toBe(page.viewportSize()!.width);
  await growsAsWide(page);
});

test("keeps the song as wide in one pane on a desktop", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "A phone's scrollbars take no room.");
  // Narrower than the one pane's widest, so the scrollbar's room would come out of the song.
  await page.setViewportSize({ width: 700, height: 900 });
  await growsAsWide(page);
});

test("makes the text bigger", async ({ page }) => {
  const chord = page.locator("b").first();
  const size = () => chord.evaluate((b) => getComputedStyle(b).fontSize);
  expect(await size()).toBe("18px");
  await page.getByRole("button", { name: "bigger text" }).click();
  await expect.poll(size).toBe("20px");
});

test("stars the song and keeps the star after a reload", async ({ page }) => {
  const star = page.getByRole("button", { name: "Favorite", exact: true });
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(star).toHaveAttribute("aria-pressed", "true");
});

test("auto-scrolls at the chosen speed and stops", async ({ page }) => {
  for (let i = 0; i < 9; i++) {
    await page.getByRole("button", { name: "bigger text" }).click();
  }
  await page.setViewportSize({ ...page.viewportSize()!, height: 500 });
  const song = page.getByRole("region", { name: "Amazing Grace" });
  const scrolled = () =>
    song.evaluate((screen) => Math.round(scrollY + screen.scrollTop));
  const play = page.getByRole("button", { name: "Auto-scroll" });
  const where = () => play.boundingBox().then((box) => box!.x);
  const idle = await where();
  await play.click();
  // It stays under the finger, so a second tap stops it.
  expect(await where()).toBe(idle);
  for (let i = 0; i < 8; i++) {
    await page.getByRole("button", { name: "Faster" }).click();
  }
  await expect(page.getByText("3×")).toBeVisible();
  await expect.poll(scrolled).toBeGreaterThan(40);
  await play.click();
  await expect(play).toHaveAttribute("aria-pressed", "false");
  const stopped = await scrolled();
  await page.waitForTimeout(500);
  expect(await scrolled()).toBe(stopped);

  // Near the end it runs on to the end, then stops by itself.
  await song.evaluate((screen) => {
    scrollTo(0, document.documentElement.scrollHeight - innerHeight - 30);
    screen.scrollTop = screen.scrollHeight - screen.clientHeight - 30;
  });
  const near = await scrolled();
  await play.click();
  await expect(play).toHaveAttribute("aria-pressed", "true");
  await expect(play).toHaveAttribute("aria-pressed", "false");
  expect(await scrolled()).toBeGreaterThanOrEqual(near + 29);
});
