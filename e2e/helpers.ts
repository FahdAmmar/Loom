import { expect, type Page } from "@playwright/test";
import axe from "axe-core";

declare global {
  interface Window {
    axe: typeof axe;
  }
}

/** Opens the app and dismisses the first-visit tour. */
export async function openApp(page: Page, path = "/") {
  await page.goto(path);
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
}

/**
 * The text of every block on the open page, in order. A block is plain text until someone edits it
 * and only then holds an editor (`.ProseMirror`), so a test must not look for `contenteditable`.
 */
export function blockTexts(page: Page) {
  return page.locator(".block-text-static, .ProseMirror");
}

/**
 * Imports a page called "Long page" with `count` paragraphs ("Paragraph number 1", ...) and a
 * "Section n" heading before every `headingEvery`-th one, then opens it.
 */
/** Importing and drawing 300 blocks takes about 1.5 s alone and several times that when workers share a CPU. */
const LONG_PAGE_WAIT = 20_000;

export async function openLongPage(page: Page, count: number, headingEvery = 0) {
  const lines: string[] = [];
  for (let i = 1; i <= count; i++) {
    if (headingEvery > 0 && (i - 1) % headingEvery === 0) {
      lines.push(`## Section ${Math.floor((i - 1) / headingEvery) + 1}`);
    }
    lines.push(`Paragraph number ${i}`);
  }
  await openApp(page, "/settings");
  await page.getByLabel("Import Markdown files").setInputFiles({
    name: "long.md",
    mimeType: "text/markdown",
    buffer: Buffer.from(`# Long page\n\n${lines.join("\n\n")}`),
  });
  await expect(page.getByText(/Imported 1 pages/)).toBeVisible({ timeout: LONG_PAGE_WAIT });
  await openPage(page, "Long page");
  await expect(page.getByText("Paragraph number 1", { exact: true })).toBeVisible({
    timeout: LONG_PAGE_WAIT,
  });
}

export async function openPage(page: Page, title: string) {
  await page.getByRole("link", { name: title, exact: true }).first().click();
  await page.waitForURL(/\/p\//);
}

/**
 * Runs axe in the page. Left out on purpose:
 * - `color-contrast`: checked by eye until the Playwright axe integration lands (task 1.8);
 * - `page-has-heading-one`: a best practice, not a WCAG failure, and a screen that only shows an
 *   empty state (the empty Trash) has no h1 today.
 */
export async function expectNoAxeViolations(page: Page) {
  await page.addScriptTag({ content: axe.source });
  const violations = await page.evaluate(async () => {
    const results = await window.axe.run(document, {
      rules: {
        "color-contrast": { enabled: false },
        "page-has-heading-one": { enabled: false },
      },
    });
    return results.violations.map(
      (violation) =>
        `${violation.id}: ${violation.nodes.map((n) => n.target.join(" ")).join(", ")}`,
    );
  });
  expect(violations).toEqual([]);
}

/**
 * Switches the interface to Arabic from Settings. The choice is stored, so later `page.goto`
 * calls in the same test stay in Arabic.
 */
export async function useArabic(page: Page) {
  await openApp(page, "/settings");
  await page.getByRole("button", { name: "العربية" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
}

/** Runs `step(1)` … `step(count)` one after the other; each key press needs the page to have reacted to the last. */
export async function inSequence(count: number, step: (n: number) => Promise<void>) {
  for (let n = 1; n <= count; n++) {
    // Sequential on purpose.
    // oxlint-disable-next-line no-await-in-loop
    await step(n);
  }
}

/**
 * Adds a block after the first one on the open page with the slash menu, e.g. `("/toc", /Table of contents/)`.
 * Enter puts the caret in the new, empty block; typing before that happens would land in the old one.
 */
export async function insertBlockAfterFirst(
  page: Page,
  slash: string,
  option: string | RegExp,
) {
  await blockTexts(page).first().click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await expect(page.locator(".ProseMirror:focus")).toHaveText("");
  await page.keyboard.type(slash);
  await page.getByRole("option", { name: option }).first().click();
}
