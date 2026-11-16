import { expect, test, type Page } from "@playwright/test";

import { ar } from "../src/i18n/ar";
import {
  blockTexts,
  expectNoAxeViolations,
  insertBlockAfterFirst,
  openLongPage,
  openPage,
  useArabic,
} from "./helpers";

/** Edits are saved 600 ms after typing stops. */
const SAVE_WAIT = 1_200;

/** Long page: "Section 1" with paragraphs 1 to 20, "Section 2" with 21 to 40, "Section 3" with 41 to 60. */
async function openWelcomeWithLongPage(page: Page) {
  await openLongPage(page, 60, 20);
  await openPage(page, "Welcome to Loom");
}

/** Puts the caret in a new, empty block under the first one. */
async function addEmptyBlock(page: Page) {
  await blockTexts(page).first().click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await expect(page.locator(".ProseMirror:focus")).toHaveText("");
}

const embedOf = (page: Page, title: string) =>
  page.getByRole("article", { name: `Embedded page: ${title}` });

test("![[Page]] turns an empty block into an embed that clips a long page, opens its source and survives a reload", async ({
  page,
}) => {
  await openWelcomeWithLongPage(page);
  await addEmptyBlock(page);
  await page.keyboard.type("![[Long page");
  await expect(page.getByRole("option", { name: "Long page" })).toBeVisible();
  await page.keyboard.press("Enter");

  const card = embedOf(page, "Long page");
  await expect(card.getByText("Paragraph number 1", { exact: true })).toBeVisible();
  // The typed trigger is gone; nothing of "![[" is left behind.
  await expect(page.getByText("![[", { exact: false })).toHaveCount(0);

  // A sixty-paragraph page is clipped, and the reader can show all of it and fold it again.
  await expect(card.getByRole("button", { name: "Show more" })).toBeVisible();
  await card.getByRole("button", { name: "Show more" }).click();
  await expect(card.getByText("Paragraph number 60", { exact: true })).toBeVisible();
  await card.getByRole("button", { name: "Show less" }).click();
  await expect(card.getByRole("button", { name: "Show more" })).toBeVisible();

  await page.waitForTimeout(SAVE_WAIT);
  await page.reload();
  await expect(embedOf(page, "Long page")).toBeVisible();

  await embedOf(page, "Long page").getByRole("button", { name: "Open Long page" }).click();
  await expect(page).toHaveURL(/\/p\/[^/?]+$/);
  await expect(page.getByText("Paragraph number 1", { exact: true })).toBeVisible();
});

test("![[Page#Heading]] shows only that heading's section", async ({ page }) => {
  await openWelcomeWithLongPage(page);
  await addEmptyBlock(page);
  await page.keyboard.type("![[Long page#");

  const menu = page.getByRole("listbox", { name: "Headings in Long page" });
  await expect(menu.getByRole("option")).toHaveCount(3);
  await page.keyboard.type("Section 2");
  await page.keyboard.press("Enter");

  const card = embedOf(page, "Long page");
  await expect(card.getByText("Paragraph number 21", { exact: true })).toBeVisible();
  await expect(card.getByText("Paragraph number 1", { exact: true })).toHaveCount(0);
  await expect(card.getByText("Paragraph number 41", { exact: true })).toHaveCount(0);

  // Open goes to the heading itself, like a heading link does.
  await card.getByRole("button", { name: "Open Long page" }).click();
  await expect(page).toHaveURL(/\/p\/[^/?]+\?block=/);
});

test("text around the trigger stays, and the embed is added below it", async ({ page }) => {
  await openWelcomeWithLongPage(page);
  await blockTexts(page).first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" see ![[Long page");
  await page.keyboard.press("Enter");

  await expect(embedOf(page, "Long page")).toBeVisible();
  await expect(blockTexts(page).first()).toContainText("see");
  await expect(blockTexts(page).first()).not.toContainText("![[");
});

test("the slash menu's Embed page asks for a page, then for the whole page or a heading", async ({
  page,
}) => {
  await openWelcomeWithLongPage(page);
  await insertBlockAfterFirst(page, "/embed page", /Embed page/);

  const search = page.getByRole("textbox", { name: "Search pages" });
  await expect(search).toBeFocused();
  await search.fill("Long");
  await page.getByRole("button", { name: "Long page", exact: true }).click();
  await page.getByRole("button", { name: "Section 3" }).click();

  const card = embedOf(page, "Long page");
  await expect(card.getByText("Paragraph number 41", { exact: true })).toBeVisible();
  await expect(card.getByText("Paragraph number 1", { exact: true })).toHaveCount(0);
});

test("a page cannot embed itself", async ({ page }) => {
  await openLongPage(page, 6);
  await addEmptyBlock(page);
  await page.keyboard.type("![[Long page");
  await page.keyboard.press("Enter");

  await expect(page.getByText("Cannot embed a page inside itself")).toBeVisible();
});

test("the embed follows the source page's edits and keeps the keyboard usable", async ({
  page,
}) => {
  await openWelcomeWithLongPage(page);
  await addEmptyBlock(page);
  await page.keyboard.type("![[Long page#Section 1");
  // The headings are read from the page, so Enter before they arrive would choose nothing.
  await expect(page.getByRole("option", { name: /Section 1/ })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(
    embedOf(page, "Long page").getByText("Paragraph number 1", { exact: true }),
  ).toBeVisible();
  await page.waitForTimeout(SAVE_WAIT);

  await expectNoAxeViolations(page);

  // The Open button is reachable and works from the keyboard.
  const open = embedOf(page, "Long page").getByRole("button", { name: "Open Long page" });
  await open.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/p\/[^/?]+\?block=/);

  await page.getByText("Paragraph number 1", { exact: true }).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" edited");
  await page.waitForTimeout(SAVE_WAIT);

  await page.goBack();
  await expect(
    embedOf(page, "Long page").getByText("Paragraph number 1 edited", { exact: true }),
  ).toBeVisible();
});

test("a trashed source shows that it is not available, and comes back when restored", async ({
  page,
}) => {
  await openWelcomeWithLongPage(page);
  await addEmptyBlock(page);
  await page.keyboard.type("![[Long page");
  await page.keyboard.press("Enter");
  await expect(embedOf(page, "Long page")).toBeVisible();
  await page.waitForTimeout(SAVE_WAIT);

  await openPage(page, "Long page");
  // The sidebar row has the same menu; the page header's is the last.
  await page.getByRole("button", { name: "More actions for Long page" }).last().click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText('Deleted "Long page"')).toBeVisible();

  await openPage(page, "Welcome to Loom");
  await expect(page.getByText("This page is not available")).toBeVisible();

  await page.getByRole("link", { name: "Trash", exact: true }).click();
  await page.getByRole("button", { name: "Restore" }).first().click();
  await openPage(page, "Welcome to Loom");
  await expect(embedOf(page, "Long page")).toBeVisible();
});

test("works in Arabic: the slash command, the picker and the card", async ({ page }) => {
  await useArabic(page);
  await page.goto("/");
  await openPage(page, "Welcome to Loom");
  await insertBlockAfterFirst(page, `/${ar["blockType.pageEmbed"]}`, ar["blockType.pageEmbed"]);

  const search = page.getByRole("textbox", { name: ar["pageEmbed.search"] });
  await expect(search).toBeFocused();
  await search.fill("Getting");
  // Scoped to the picker: the sidebar has buttons named after the same page.
  const picker = search.locator("xpath=..");
  await picker.getByRole("button", { name: /Getting started/ }).click();
  // The picker swaps its input for the choices, so this one is found from the page.
  await page.getByRole("button", { name: ar["pageEmbed.wholePage"] }).click();

  await expect(page.getByRole("button", { name: ar["pageEmbed.open"] }).first()).toBeVisible();
  await expectNoAxeViolations(page);
});
