import { expect, test, type Page } from "@playwright/test";

import { ar } from "../src/i18n/ar";
import {
  blockTexts,
  expectNoAxeViolations,
  openLongPage,
  openPage,
  useArabic,
} from "./helpers";

/** Edits are saved 600 ms after typing stops. */
const SAVE_WAIT = 1_200;

const LINKED_TEXT = "Paragraph number 20";

/** Opens the menu of the block that holds `text` and picks one of its items. */
async function useBlockMenu(page: Page, text: string, item: string) {
  const row = page.locator("[data-block-id]", { hasText: text }).last();
  await row.hover();
  await row.getByRole("button", { name: "Block options" }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

async function expectFlash(page: Page) {
  await expect(page.locator("[data-block-id][data-flash]")).toHaveCount(1);
  await expect(page.locator("[data-block-id][data-flash]")).toHaveCount(0, { timeout: 4_000 });
}

test("[[Page^text]] links to a block and the chip jumps to it", async ({ page }) => {
  await openLongPage(page, 40);
  await openPage(page, "Welcome to Loom");

  await blockTexts(page).first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" [[Long page^");

  // Forty blocks match an empty filter; the menu shows eight.
  const menu = page.getByRole("listbox", { name: "Blocks in Long page" });
  await expect(menu.getByRole("option")).toHaveCount(8);
  await page.keyboard.type("number 33");
  await expect(menu.getByRole("option")).toHaveCount(1);
  await page.keyboard.press("Enter");

  const chip = page.locator(".page-link-chip", { hasText: "Long page › Paragraph number 33" });
  await expect(chip).toBeVisible();
  await page.waitForTimeout(SAVE_WAIT);

  // After a reload the chip is drawn as plain text, and a click on it must still carry the block.
  await page.reload();
  await page.locator(".page-link-chip", { hasText: "Long page › Paragraph number 33" }).click();
  await expect(page).toHaveURL(/\/p\/[^/?]+\?block=/);
  await expect(page.getByText("Paragraph number 33", { exact: true })).toBeInViewport();
  await expectFlash(page);
});

test("Copy link to block, paste into another page, click: lands on the block; a deleted block degrades", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openLongPage(page, 30);

  await useBlockMenu(page, LINKED_TEXT, "Copy link to block");
  await expect(page.getByText("Link to block copied.")).toBeVisible();

  await openPage(page, "Welcome to Loom");
  await blockTexts(page).first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" ");
  await page.keyboard.press("Control+V");

  const chipText = `Long page › ${LINKED_TEXT}`;
  await expect(page.locator(".page-link-chip", { hasText: chipText })).toBeVisible();
  await page.waitForTimeout(SAVE_WAIT);

  await page.reload();
  await page.locator(".page-link-chip", { hasText: chipText }).click();
  await expect(page).toHaveURL(/\/p\/[^/?]+\?block=/);
  await expect(page.getByText(LINKED_TEXT, { exact: true })).toBeInViewport();
  await expectFlash(page);

  // Delete the target. The chip on the other page must stop promising a block.
  await useBlockMenu(page, LINKED_TEXT, "Delete");
  await expect(page.getByText("Block deleted")).toBeVisible();
  await page.waitForTimeout(SAVE_WAIT);
  await openPage(page, "Welcome to Loom");

  const degraded = page.locator(".page-link-chip--missing", { hasText: "Long page" });
  await expect(degraded).toBeVisible();
  await expect(degraded).toHaveAttribute("title", "Block not found");

  await degraded.click();
  await expect(page).toHaveURL(/\/p\/[^/?]+\?block=/);
  await expect(
    page.getByText("That part of the page no longer exists, so the page was opened instead."),
  ).toBeVisible();
  await expect(page.getByText("Paragraph number 1", { exact: true })).toBeVisible();
});

test("the block menu works in Arabic", async ({ page }) => {
  await useArabic(page);
  await page.goto("/");
  await openPage(page, "Welcome to Loom");

  await blockTexts(page).first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" [[Welcome to Loom^");

  const menu = page.getByRole("listbox", {
    name: ar["wikilink.blocks"].replace("{page}", "Welcome to Loom"),
  });
  await expect(menu.getByRole("option").first()).toBeVisible();
  await expectNoAxeViolations(page);
});
