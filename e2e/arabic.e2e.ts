import { expect, test } from "@playwright/test";

import { ar } from "../src/i18n/ar";
import { blockTexts, expectNoAxeViolations, openPage, useArabic } from "./helpers";

// Expected text comes from the Arabic dictionary, so a reworded translation does not break these.
const SCREENS: { path: string; text: string }[] = [
  { path: "/w/default", text: ar["home.title"] },
  { path: "/w/default/tags", text: ar["nav.tags"] },
  { path: "/w/default/templates", text: ar["nav.templates"] },
  { path: "/w/default/trash", text: ar["nav.trash"] },
  { path: "/w/default/tasks", text: ar["tasks.title"] },
  { path: "/w/default/no-such-screen", text: ar["notFound.title"] },
];

test.describe("Arabic interface", () => {
  for (const { path, text } of SCREENS) {
    test(`shows ${path} in Arabic and passes axe`, async ({ page }) => {
      await useArabic(page);
      await page.goto(path);
      await expect(page.getByText(text, { exact: true }).first()).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }

  test("shows the sidebar in Arabic", async ({ page }) => {
    await useArabic(page);
    await page.goto("/");
    await expect(page.getByRole("link", { name: ar["nav.settings"] })).toBeVisible();
    await expect(page.getByRole("link", { name: ar["nav.trash"] })).toBeVisible();
    await expect(page.getByText(ar["nav.favorites"], { exact: true }).first()).toBeVisible();
  });

  test("finds a block type by its Arabic name and inserts it", async ({ page }) => {
    await useArabic(page);
    await page.goto("/");
    await openPage(page, "Ideas");

    await blockTexts(page).first().click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    const newBlock = blockTexts(page).nth(1);
    await newBlock.waitFor();
    await newBlock.click();

    await page.keyboard.type("/جدول");
    await expect(page.getByRole("listbox", { name: ar["slash.label"] })).toBeVisible();
    // "جدول المحتويات" (table of contents) contains the typed word too, so the name must match whole.
    await page.getByRole("option", { name: ar["blockType.table"], exact: true }).click();

    await expect(page.getByRole("toolbar", { name: ar["table.tools"] })).toBeVisible();
    await expect(
      page.getByLabel(ar["table.cellLabel"].replace("{row}", "1").replace("{column}", "1")),
    ).toBeVisible();
  });

  test("keeps the English keywords working in the slash menu", async ({ page }) => {
    await useArabic(page);
    await page.goto("/");
    await openPage(page, "Ideas");

    await blockTexts(page).first().click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    const newBlock = blockTexts(page).nth(1);
    await newBlock.waitFor();
    await newBlock.click();

    await page.keyboard.type("/h1");
    await expect(page.getByRole("option")).toHaveCount(1);
    await expect(page.getByRole("option", { name: ar["blockType.heading1"] })).toBeVisible();
  });
});
