import { expect, test } from "@playwright/test";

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

test("[[Page#Heading]] links to a heading, jumps to it and survives a deleted heading", async ({
  page,
}) => {
  await openLongPage(page, 60, 20);
  const longPageUrl = page.url();
  await openPage(page, "Welcome to Loom");

  await blockTexts(page).first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" [[Long page#");

  const menu = page.getByRole("listbox", { name: "Headings in Long page" });
  await expect(menu.getByRole("option")).toHaveCount(3);
  await page.keyboard.type("Section 3");
  await expect(menu.getByRole("option")).toHaveCount(1);
  await page.keyboard.press("Enter");

  const chip = page.locator(".page-link-chip", { hasText: "Long page › Section 3" });
  await expect(chip).toBeVisible();
  await page.waitForTimeout(SAVE_WAIT);

  // After a reload the chip is drawn as plain text, and a click on it must still carry the heading.
  await page.reload();
  await page.locator(".page-link-chip", { hasText: "Long page › Section 3" }).click();
  await expect(page).toHaveURL(/\/p\/[^/?]+\?block=/);
  await expect(page.getByText("Section 3", { exact: true }).last()).toBeInViewport();
  await expect(page.locator("[data-block-id][data-flash]")).toHaveCount(1);
  await expect(page.locator("[data-block-id][data-flash]")).toHaveCount(0, { timeout: 4_000 });

  // A block that no longer exists leaves the page open, with a note.
  await page.goto(`${longPageUrl}?block=block-that-is-gone`);
  await expect(
    page.getByText("That part of the page no longer exists, so the page was opened instead."),
  ).toBeVisible();
  await expect(page.getByText("Paragraph number 1", { exact: true })).toBeVisible();
});

test("Escape in the heading menu goes back to the list of pages", async ({ page }) => {
  await openLongPage(page, 40, 20);
  await openPage(page, "Welcome to Loom");

  await blockTexts(page).first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" [[Long page#Sec");
  await expect(page.getByRole("listbox", { name: "Headings in Long page" })).toBeVisible();

  await page.keyboard.press("Escape");

  await expect(page.getByRole("listbox", { name: "Link to a page" })).toBeVisible();
  await expect(page.getByRole("option", { name: "Long page" })).toBeVisible();
  await expect(page.locator(".ProseMirror:focus")).toContainText("[[Long page");
  await expect(page.locator(".ProseMirror:focus")).not.toContainText("#");
});

test("the heading menu works in Arabic", async ({ page }) => {
  await useArabic(page);
  await page.goto("/");
  await openPage(page, "Welcome to Loom");

  await blockTexts(page).first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" [[Welcome to Loom#");

  const menu = page.getByRole("listbox", {
    name: ar["wikilink.headings"].replace("{page}", "Welcome to Loom"),
  });
  await expect(menu.getByRole("option").first()).toBeVisible();
  await expectNoAxeViolations(page);
});
