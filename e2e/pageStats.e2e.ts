import { expect, test, type Page } from "@playwright/test";

import { blockTexts, openApp, openPage, useArabic } from "./helpers";

const label = (page: Page) => page.getByText(/(Words|الكلمات): \d+/);

async function readWordCount(page: Page): Promise<number> {
  const text = (await label(page).textContent()) ?? "";
  return Number(/\d+/.exec(text)?.[0]);
}

test("shows the word count and reading time, and updates while typing", async ({ page }) => {
  await openApp(page);
  await openPage(page, "Ideas");
  await expect(label(page)).toContainText("Reading time: about 1 min");
  const before = await readWordCount(page);
  expect(before).toBeGreaterThan(0);

  await blockTexts(page).first().click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" alpha beta gamma");
  await expect.poll(() => readWordCount(page)).toBe(before + 3);
});

test("shows the count in Arabic", async ({ page }) => {
  await useArabic(page);
  await page.goto("/");
  await openPage(page, "Ideas");
  await expect(label(page)).toContainText("وقت القراءة (بالدقائق)");
});
