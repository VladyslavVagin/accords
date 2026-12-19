import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { githubPort } from "./ports";

export const PASSWORD = "e2e-password-e2e";

export async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
}

export async function logIn(page: Page, password = PASSWORD) {
  await page.goto("/");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

// Each test that changes songs has one of its own, so the two projects running side by side never
// meet, nor a retry the song its first try left.
export const nameOf = (title: string) => {
  const { project, retry } = test.info();
  return `${title} ${project.name}${retry ? ` r${retry}` : ""}`;
};

const github = { authorization: "token e2e" };
const contents = (path: string) =>
  `http://localhost:${githubPort}/repos/owner/songs/contents/${encodeURIComponent(path)}`;

// What a PC does: writes the song straight to GitHub.
export async function putSong(path: string, text: string) {
  const current = await fetch(contents(path), { headers: github });
  const sha = current.ok
    ? ((await current.json()) as { sha: string }).sha
    : undefined;
  const put = await fetch(contents(path), {
    method: "PUT",
    headers: github,
    body: JSON.stringify({
      content: Buffer.from(text).toString("base64"),
      sha,
    }),
  });
  expect(put.ok).toBe(true);
}

export async function songOnGitHub(path: string) {
  const response = await fetch(contents(path), { headers: github });
  if (!response.ok) return undefined;
  const { content } = (await response.json()) as { content: string };
  return Buffer.from(content, "base64").toString("utf8");
}
