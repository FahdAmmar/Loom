import { expect, test, type Locator, type Page } from "@playwright/test";

import { expectNoAxeViolations, openApp, openPage, useArabic } from "./helpers";

// Tall enough that a month and the "No date" tray under it sit well away from the window's edges:
// close to an edge the page scrolls while a chip is dragged, which moves the target from under a
// scripted pointer that cannot follow it.
test.use({ viewport: { width: 1280, height: 2000 } });

// A fixed "today" (Wednesday 14 October 2026) so the month on screen never depends on the run date.
const NOW = new Date(2026, 9, 14, 10, 0, 0);

/** The grid cell of a day, found by the date its label starts with. */
const dayCell = (page: Page, date: string) =>
  page.getByRole("gridcell", { name: new RegExp(`^${date}`) });

/** Opens "Notes" and adds a calendar view to its database. */
async function openCalendar(page: Page) {
  await page.clock.setFixedTime(NOW);
  await openApp(page);
  await openPage(page, "Notes");
  await page.getByRole("button", { name: "Add view" }).click();
  await page.getByRole("menuitem", { name: "Calendar" }).click();
  const grid = page.getByRole("grid", { name: "Calendar, October 2026" });
  await expect(grid).toBeVisible();
  return { grid, tray: page.getByRole("region", { name: /^No date/ }) };
}

/** While a date is being saved its chip says so (aria-busy) and cannot be picked up again yet. */
const saved = (page: Page) => expect(page.locator('li[aria-busy="true"]')).toHaveCount(0);

/** Drags with the mouse from the middle of one element to the middle of another, in small steps. */
async function dragTo(page: Page, from: Locator, to: Locator) {
  await to.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  const start = (await from.boundingBox())!;
  const end = (await to.boundingBox())!;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + start.width / 2 + 12, start.y + start.height / 2 + 12, {
    steps: 4,
  });
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 12 });
  await page.mouse.up();
}

test("gives pages dates by menu, keyboard and mouse, clears them, and the dates are saved", async ({
  page,
}) => {
  const { grid, tray } = await openCalendar(page);

  // "Meeting notes" is dated in August, so only the two pages with no date wait in the tray.
  await expect(tray.getByRole("link")).toHaveText([/Research notes/, /Reading list/]);
  await expect(page.getByText("1 more page is dated in another month.")).toBeVisible();

  // The menu: every page has one, so dragging is never the only way.
  await tray.getByRole("button", { name: "Date options for Research notes" }).click();
  await page.getByRole("menuitem", { name: "Change date…" }).click();
  const dialog = page.getByRole("dialog", { name: "Change the date of Research notes" });
  await dialog.getByLabel("Date").fill("2026-10-06");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dayCell(page, "Tuesday, October 6, 2026").getByRole("link")).toHaveText(
    /Research notes/,
  );
  await expect(tray.getByRole("link")).toHaveText([/Reading list/]);

  await saved(page);

  // Keyboard drag: pick up, one day to the right, wait until it is announced, drop.
  await grid.getByRole("button", { name: "Drag Research notes" }).focus();
  await page.keyboard.press("Space");
  // The arrow keys only count once dnd-kit has started listening. It announces the pick-up and, at
  // once, the day the chip is over, which replaces it: that second message is the one that stays.
  await expect(
    page.getByText(/Research notes.* is over Tuesday, October 6, 2026\./),
  ).toBeAttached();
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByText(/Research notes.* is over Wednesday, October 7, 2026\./),
  ).toBeAttached();
  await page.keyboard.press("Space");
  await expect(dayCell(page, "Wednesday, October 7, 2026").getByRole("link")).toHaveText(
    /Research notes/,
  );
  await expect(dayCell(page, "Tuesday, October 6, 2026").getByRole("link")).toHaveCount(0);

  await saved(page);

  // Mouse drag: from the tray onto a day, then back onto the tray (which takes the date away).
  await saved(page);
  await dragTo(
    page,
    tray.getByRole("button", { name: "Drag Reading list" }),
    dayCell(page, "Friday, October 9, 2026"),
  );
  await expect(dayCell(page, "Friday, October 9, 2026").getByRole("link")).toHaveText(
    /Reading list/,
  );
  await expect(tray.getByRole("link")).toHaveCount(0);

  await saved(page);
  await dragTo(page, grid.getByRole("button", { name: "Drag Reading list" }), tray);
  await expect(tray.getByRole("link")).toHaveText([/Reading list/]);

  await saved(page);
  await dragTo(
    page,
    tray.getByRole("button", { name: "Drag Reading list" }),
    dayCell(page, "Friday, October 16, 2026"),
  );
  await expect(dayCell(page, "Friday, October 16, 2026").getByRole("link")).toHaveText(
    /Reading list/,
  );

  // Clearing from the menu sends a page back to the tray; a page with no date has no such item.
  await grid.getByRole("button", { name: "Date options for Reading list" }).click();
  await page.getByRole("menuitem", { name: "Clear date" }).click();
  await expect(tray.getByRole("link")).toHaveText([/Reading list/]);
  await tray.getByRole("button", { name: "Date options for Reading list" }).click();
  await expect(page.getByRole("menuitem", { name: "Change date…" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Clear date" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await saved(page);
  await dragTo(
    page,
    tray.getByRole("button", { name: "Drag Reading list" }),
    dayCell(page, "Thursday, October 22, 2026"),
  );
  await expect(dayCell(page, "Thursday, October 22, 2026").getByRole("link")).toHaveText(
    /Reading list/,
  );

  // The dates are saved: they survive a reload, with the calendar still the view on screen.
  await page.waitForTimeout(1_200);
  await page.reload();
  await expect(page.getByRole("tab", { name: "Calendar", selected: true })).toBeVisible();
  await expect(dayCell(page, "Wednesday, October 7, 2026").getByRole("link")).toHaveText(
    /Research notes/,
  );
  await expect(dayCell(page, "Thursday, October 22, 2026").getByRole("link")).toHaveText(
    /Reading list/,
  );

  // And the table view shows the same dates.
  await page.getByRole("tab", { name: "Table", exact: true }).click();
  const dateOf = (title: RegExp) =>
    page.getByRole("row").filter({ hasText: title }).locator('input[type="date"]');
  await expect(dateOf(/Research notes/)).toHaveValue("2026-10-07");
  await expect(dateOf(/Reading list/)).toHaveValue("2026-10-22");
});

test("adds pages to a day, folds the fourth into '+1 more', and moves around by keyboard", async ({
  page,
}) => {
  const { grid } = await openCalendar(page);
  const day = dayCell(page, "Thursday, October 15, 2026");

  // An empty day is one big button; once it has pages, a small one in its corner adds more.
  await page.getByRole("button", { name: "Add a page on Thursday, October 15, 2026" }).click();
  await expect(day.getByRole("link")).toHaveCount(1);
  for (const count of [2, 3, 4]) {
    // Sequential on purpose: each page has to exist before the next one is added.
    // oxlint-disable-next-line no-await-in-loop
    await day.getByRole("button", { name: /^Add a page on/ }).click();
    // oxlint-disable-next-line no-await-in-loop
    await expect(day).toHaveAccessibleName(`Thursday, October 15, 2026, ${count} pages`);
  }
  await expect(day.getByRole("link")).toHaveCount(3);
  await day.getByRole("button", { name: /^\+1 more on/ }).click();
  const list = page.getByRole("dialog", { name: "Pages on Thursday, October 15, 2026" });
  await expect(list.getByRole("link")).toHaveCount(4);
  await list.getByRole("button", { name: "Close" }).click();
  await expect(list).toBeHidden();

  // The grid is one tab stop; arrow keys move between days, and past the end into the next month.
  await dayCell(page, "Saturday, October 31, 2026").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("November 2026", { exact: true })).toBeVisible();
  await expect(dayCell(page, "Sunday, November 1, 2026")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(dayCell(page, "Sunday, November 8, 2026")).toBeFocused();
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await expect(grid).toBeVisible();
  await expect(dayCell(page, "Wednesday, October 14, 2026")).toHaveAttribute(
    "aria-current",
    "date",
  );

  await expectNoAxeViolations(page);
});

test("mirrors the calendar in Arabic, starts the week on Saturday, and passes axe", async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  await useArabic(page);
  await page.goto("/");
  await openPage(page, "Notes");
  await page.getByRole("button", { name: "إضافة عرض" }).click();
  await page.getByRole("menuitem", { name: "تقويم" }).click();
  const grid = page.getByRole("grid", { name: /^التقويم،/ });
  await expect(grid).toBeVisible();

  // Right-to-left: the first weekday sits at the right-hand edge, and it is Saturday.
  const headers = grid.getByRole("columnheader");
  await expect(headers.first()).toContainText("السبت");
  const first = (await headers.first().boundingBox())!;
  const second = (await headers.nth(1).boundingBox())!;
  expect(first.x).toBeGreaterThan(second.x);

  // Arrow keys follow the screen: "right" is the day before.
  const today = grid.locator('[aria-current="date"]');
  await today.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(":focus")).toHaveAttribute("data-date-key", "2026-10-13");

  await expectNoAxeViolations(page);
});
