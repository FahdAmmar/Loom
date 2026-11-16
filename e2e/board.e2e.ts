import { expect, test, type Page } from "@playwright/test";

import { expectNoAxeViolations, openApp, openPage, useArabic } from "./helpers";

/** Opens "Notes" (three sub-pages with a Status select) and adds a board view to its database. */
async function openBoard(page: Page) {
  await page.getByRole("button", { name: "Add view" }).click();
  await page.getByRole("menuitem", { name: "Board" }).click();
  const board = page.getByRole("group", { name: "Board columns" });
  await expect(board).toBeVisible();
  const column = (name: string) => board.getByRole("region", { name, exact: true });
  return { board, column };
}

test("moves a board card from its menu, by keyboard and by mouse, and the table agrees", async ({
  page,
}) => {
  await openApp(page);
  await openPage(page, "Notes");
  const { board, column } = await openBoard(page);

  await expect(
    column("In progress").getByRole("link", { name: /Meeting notes/ }),
  ).toBeVisible();
  await expect(column("Published").getByRole("link", { name: /Research notes/ })).toBeVisible();
  await expect(column("No value").getByRole("link", { name: /Reading list/ })).toBeVisible();

  // The "Move to…" menu: every card has one, so dragging is never the only way.
  await board.getByRole("button", { name: /^Move Reading list/ }).click();
  await page.getByRole("menuitemradio", { name: "Archived" }).click();
  await expect(column("Archived").getByRole("link", { name: /Reading list/ })).toBeVisible();

  // Keyboard drag: pick up, step one column left, wait until it is announced, drop.
  await board.getByRole("button", { name: /^Drag Research notes/ }).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByText(/Research notes.* is over In progress\./)).toBeAttached();
  await page.keyboard.press("Space");
  await expect(
    column("In progress").getByRole("link", { name: /Research notes/ }),
  ).toBeVisible();
  await expect(column("Published").getByRole("link")).toHaveCount(0);

  // Mouse drag: from "In progress" to "Not started".
  const grip = board.getByRole("button", { name: /^Drag Meeting notes/ });
  const gripBox = (await grip.boundingBox())!;
  const targetBox = (await column("Not started").boundingBox())!;
  await page.mouse.move(gripBox.x + gripBox.width / 2, gripBox.y + gripBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(gripBox.x - 40, gripBox.y + 10, { steps: 5 });
  await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + 120, { steps: 12 });
  await page.mouse.up();
  await expect(
    column("Not started").getByRole("link", { name: /Meeting notes/ }),
  ).toBeVisible();

  // The change is saved: it survives a reload, with the board still the view on screen.
  await page.waitForTimeout(1_200);
  await page.reload();
  await expect(page.getByRole("tab", { name: "Board", selected: true })).toBeVisible();
  await expect(column("Archived").getByRole("link", { name: /Reading list/ })).toBeVisible();
  await expect(
    column("Not started").getByRole("link", { name: /Meeting notes/ }),
  ).toBeVisible();

  // And the table view shows the same values.
  await page.getByRole("tab", { name: "Table", exact: true }).click();
  const statusOf = (title: RegExp) =>
    page.getByRole("row").filter({ hasText: title }).getByRole("combobox");
  await expect(statusOf(/Reading list/)).toHaveValue("Archived");
  await expect(statusOf(/Meeting notes/)).toHaveValue("Not started");
  await expect(statusOf(/Research notes/)).toHaveValue("In progress");
});

test("adds a page to a board column, mirrors the columns in Arabic, and passes axe", async ({
  page,
}) => {
  await useArabic(page);
  await page.goto("/");
  await openPage(page, "Notes");
  const board = page.getByRole("group", { name: "أعمدة اللوحة" });
  await page.getByRole("button", { name: "إضافة عرض" }).click();
  await page.getByRole("menuitem", { name: "لوحة" }).click();
  await expect(board).toBeVisible();

  // Right-to-left: the first column sits at the right-hand edge.
  const first = (await board.getByRole("region").first().boundingBox())!;
  const second = (await board.getByRole("region").nth(1).boundingBox())!;
  expect(first.x).toBeGreaterThan(second.x);

  await expectNoAxeViolations(page);

  const before = await board.getByRole("link").count();
  await board.getByRole("button", { name: /^إضافة صفحة إلى Not started/ }).click();
  await expect(board.getByRole("link")).toHaveCount(before + 1);
  await expect(
    board.getByRole("region", { name: "Not started", exact: true }).getByRole("link"),
  ).toHaveCount(1);
});

test("places a card inside its column by menu, keyboard and mouse, and the order is saved", async ({
  page,
}) => {
  await openApp(page);
  await openPage(page, "Notes");
  const { board, column } = await openBoard(page);
  const cards = column("In progress").getByRole("listitem");
  // While a reorder is being saved the next one waits: the grips say so with aria-disabled.
  const saved = () => expect(board.locator('button[aria-disabled="true"]')).toHaveCount(0);

  // A second card in "In progress": it joins after "Meeting notes", in page order.
  await board.getByRole("button", { name: "Add a page to In progress" }).click();
  await expect(cards).toHaveText([/Meeting notes/, /Untitled/]);

  // The card's menu: Move up, then the matching item at the end of the column is disabled.
  await board.getByRole("button", { name: "Move Untitled to another column" }).click();
  await page.getByRole("menuitem", { name: "Move up" }).click();
  await expect(cards).toHaveText([/Untitled/, /Meeting notes/]);
  await saved();

  // Keyboard: pick up the second card, one step up, wait for the announcement, drop.
  await board.getByRole("button", { name: /^Drag Meeting notes/ }).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowUp");
  await expect(
    page.getByText(/Meeting notes.* is at position 1 of 2 in In progress\./),
  ).toBeAttached();
  await page.keyboard.press("Space");
  await expect(cards).toHaveText([/Meeting notes/, /Untitled/]);
  await saved();

  // Mouse: drag the second card over the first. The column goes to the middle of the screen first:
  // near the top or bottom edge the page scrolls while a card is dragged, which would move the
  // target from under a scripted pointer that cannot follow it.
  await column("In progress").evaluate((el) =>
    el.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  const grip = (await board.getByRole("button", { name: /^Drag Untitled/ }).boundingBox())!;
  const first = (await cards.first().boundingBox())!;
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x + 20, grip.y - 12, { steps: 5 });
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(cards).toHaveText([/Untitled/, /Meeting notes/]);

  // Saved as the pages' order: it survives a reload, and the table (no sort) lists the rows the same way.
  await page.waitForTimeout(1_200);
  await page.reload();
  await expect(page.getByRole("tab", { name: "Board", selected: true })).toBeVisible();
  await expect(cards).toHaveText([/Untitled/, /Meeting notes/]);
  await page.getByRole("tab", { name: "Table", exact: true }).click();
  const names = page.getByRole("row").filter({ has: page.getByRole("link") });
  await expect(names.first()).toContainText("Untitled");
});

test("sorting replaces the by-hand order, and is saved with the view", async ({ page }) => {
  await openApp(page);
  await openPage(page, "Notes");
  const { board } = await openBoard(page);

  await page.getByLabel("Sort by").selectOption("Status");
  await expect(page.getByText(/Cards follow the sort/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Ascending" })).toBeVisible();
  await board.getByRole("button", { name: /^Move Meeting notes/ }).click();
  await expect(page.getByRole("menuitem", { name: "Move up" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Ascending" }).click();
  await expect(page.getByRole("button", { name: "Descending" })).toBeVisible();

  await page.waitForTimeout(1_200);
  await page.reload();
  await expect(page.getByLabel("Sort by")).toHaveValue("Status");
  await expect(page.getByRole("button", { name: "Descending" })).toBeVisible();

  await page.getByLabel("Sort by").selectOption("");
  await expect(page.getByText(/Cards follow the sort/)).toHaveCount(0);
});

test("adds a choice from the board in Arabic, keeps it after a reload, and offers it in the table", async ({
  page,
}) => {
  await useArabic(page);
  await page.goto("/");
  await openPage(page, "Notes");
  const board = page.getByRole("group", { name: "أعمدة اللوحة" });
  await page.getByRole("button", { name: "إضافة عرض" }).click();
  await page.getByRole("menuitem", { name: "لوحة" }).click();
  await expect(board).toBeVisible();

  await page.getByRole("button", { name: "خيار جديد" }).click();
  const field = page.getByRole("textbox", { name: "اسم الخيار الجديد" });
  await expect(field).toBeFocused();

  // An existing name is refused, and the message is announced and tied to the field.
  await field.fill("Published");
  await field.press("Enter");
  await expect(page.getByRole("alert")).toHaveText("هذا الخيار موجود بالفعل.");
  await expectNoAxeViolations(page);

  await field.fill("Review");
  await field.press("Enter");
  const review = board.getByRole("region", { name: "Review", exact: true });
  await expect(review).toBeVisible();
  await expect(page.getByRole("button", { name: "خيار جديد" })).toBeFocused();

  // It sits before the column for no value, which stays last.
  const regions = board.getByRole("region");
  await expect(regions.last()).toHaveAccessibleName("بدون قيمة");

  // A card can go there at once.
  await board.getByRole("button", { name: /^نقل Meeting notes/ }).click();
  await page.getByRole("menuitemradio", { name: "Review" }).click();
  await expect(review.getByRole("link", { name: /Meeting notes/ })).toBeVisible();

  await page.waitForTimeout(1_200);
  await page.reload();
  await expect(board.getByRole("region", { name: "Review", exact: true })).toBeVisible();

  // The table's own select now lists the choice too.
  await page.getByRole("tab", { name: "جدول", exact: true }).click();
  const status = page
    .getByRole("row")
    .filter({ hasText: /Research notes/ })
    .getByRole("combobox");
  await expect(status.getByRole("option", { name: "Review" })).toBeAttached();
});
