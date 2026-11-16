import { expect, test } from "@playwright/test";

import { blockTexts, inSequence, openLongPage } from "./helpers";

// Flows that cross a page far longer than the screen. Most of its blocks have no editor yet (see
// LazyBlockText), and a far-away target must still be reachable by scrolling, dragging and Tab.

test("moves a block a long way down with the keyboard", async ({ page }) => {
  // 40 key presses, each waiting for dnd-kit's announcement: slow when several workers share a CPU.
  test.slow();
  await openLongPage(page, 300);
  const grip = page.getByRole("button", { name: "Drag to reorder" }).first();
  await grip.focus();

  await page.keyboard.press("Space");
  await inSequence(40, async (step) => {
    await page.keyboard.press("ArrowDown");
    // dnd-kit measures between key presses; the screen-reader announcement says it is done.
    await expect(page.getByText(`moved to position ${step + 1} of 300.`)).toBeAttached();
  });
  await page.keyboard.press("Space");

  await expect(blockTexts(page).nth(40)).toHaveText("Paragraph number 1");
  await expect(blockTexts(page).nth(0)).toHaveText("Paragraph number 2");
  await expect(blockTexts(page)).toHaveCount(300);
});

test.describe("with a tall screen", () => {
  // The first rows start about 300 px down the page; a taller screen leaves room for a middle row
  // that is well below the grip.
  test.use({ viewport: { width: 1280, height: 1000 } });

  test("moves a block with the mouse onto a row further down the page", async ({ page }) => {
    await openLongPage(page, 300);
    const rows = page.locator("[data-block-id]");
    // dnd-kit scrolls the page while the pointer is near the top or bottom edge, at a speed that
    // depends on timing; a row in the middle of the screen keeps the drop position exact.
    const targetIndex = await rows.evaluateAll((elements, viewportHeight) => {
      const inMiddle = elements.flatMap((element, index) => {
        const box = element.getBoundingClientRect();
        return box.top + box.height / 2 < viewportHeight * 0.55 ? [index] : [];
      });
      return inMiddle[inMiddle.length - 1];
    }, page.viewportSize()!.height);
    expect(targetIndex).toBeGreaterThan(5);

    await rows.nth(2).hover();
    const grip = rows.nth(2).getByRole("button", { name: "Drag to reorder" });
    const from = (await grip.boundingBox())!;
    const target = (await rows.nth(targetIndex).boundingBox())!;
    const x = from.x + from.width / 2;
    const targetY = target.y + target.height / 2;

    await page.mouse.move(x, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, from.y + 40, { steps: 5 });
    await page.mouse.move(x, targetY, { steps: 20 });
    // A second move to the same point lets dnd-kit settle on the row under the pointer.
    await page.mouse.move(x, targetY);
    await page.mouse.up();

    await expect(blockTexts(page).nth(targetIndex)).toHaveText("Paragraph number 3");
    await expect(blockTexts(page).nth(2)).toHaveText("Paragraph number 4");
  });
});

test("an outline entry scrolls its far-away heading to the top of the screen", async ({
  page,
}) => {
  await openLongPage(page, 300, 50);
  const heading = page.getByRole("heading", { name: "Section 6" });
  await expect(heading).not.toBeInViewport();

  await page
    .getByRole("navigation", { name: "On this page" })
    .getByRole("button", { name: "Section 6" })
    .click();

  await expect(heading).toBeInViewport();
  // Smooth scrolling is still running for a moment; wait for the heading to settle near the top.
  await expect
    .poll(async () => (await heading.boundingBox())?.y ?? Infinity, { timeout: 5_000 })
    .toBeLessThan(200);
});

test("Tab visits every row in order, including rows that start below the fold", async ({
  page,
}) => {
  // 120 key presses, each followed by a page query: slow when several workers share a CPU.
  test.slow();
  await openLongPage(page, 300);
  await blockTexts(page).first().click();

  const rowIndex = () =>
    page.evaluate(() => {
      const rows = [...document.querySelectorAll("[data-block-id]")];
      const row = document.activeElement?.closest("[data-block-id]");
      return row ? rows.indexOf(row) : -1;
    });

  let previous = await rowIndex();
  expect(previous).toBe(0);
  // 120 presses go well past the first screenful (about 20 rows).
  await inSequence(120, async (press) => {
    await page.keyboard.press("Tab");
    const current = await rowIndex();
    expect(current - previous, `after Tab ${press}`).toBeGreaterThanOrEqual(0);
    expect(current - previous, `after Tab ${press}`).toBeLessThanOrEqual(1);
    previous = current;
  });
  // Four stops per row (grip, add, options, text), starting on the text of row 0.
  expect(previous).toBe(30);
});

test("find in page shows a match that is far below the fold", async ({ page }) => {
  await openLongPage(page, 300);
  const match = page.getByText("Paragraph number 250", { exact: true });
  await expect(match).not.toBeInViewport();

  await page.keyboard.press("Control+f");
  await page.getByRole("textbox", { name: "Find", exact: true }).fill("number 250");

  await expect(page.getByText("1 of 1", { exact: true })).toBeVisible();
  // The page scrolls smoothly for about 7,000 px, which takes longer when workers share a CPU.
  await expect(page.locator(".find-match-active")).toBeInViewport({ timeout: 15_000 });
});
