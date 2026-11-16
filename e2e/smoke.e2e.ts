import { expect, test, type BrowserContext, type Page } from "@playwright/test";

import { blockTexts, openApp, openPage } from "./helpers";

test("redirects to the default workspace and lists the demo pages", async ({ page }) => {
  await openApp(page);
  await expect(page).toHaveURL(/\/w\/default$/);
  await expect(page.getByRole("link", { name: "Welcome to Loom" }).first()).toBeVisible();
});

test("registers the service worker so the app works offline", async ({ page }) => {
  await openApp(page);
  // The worker passes through "installing" and "activating" first, so poll for the final state.
  await expect
    .poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state))
    .toBe("activated");
});

test("opens the Trash screen from the sidebar", async ({ page }) => {
  await openApp(page);
  await page.getByRole("link", { name: "Trash" }).click();
  await expect(page).toHaveURL(/\/w\/default\/trash$/);
  await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
});

test("adds a page cover and keeps it after a reload", async ({ page }) => {
  await openApp(page);
  await openPage(page, "Ideas");
  const cover = page.locator('div[aria-hidden="true"][style*="linear-gradient"]');
  await expect(cover).toHaveCount(0);

  await page.getByRole("button", { name: "Add a cover" }).click();
  await page.getByRole("menuitem", { name: "Mint cover" }).click();
  await expect(cover).toHaveCount(1);

  // Wait for the simulated API write to persist before reloading.
  await page.waitForTimeout(500);
  await page.reload();
  await expect(cover).toHaveCount(1);

  await page.getByRole("button", { name: "Change cover" }).click();
  await page.getByRole("menuitem", { name: "Remove cover" }).click();
  await expect(cover).toHaveCount(0);
});

test("highlights code in a code block", async ({ page }) => {
  await openApp(page);
  await openPage(page, "Ideas");

  await blockTexts(page).first().click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  const newBlock = blockTexts(page).nth(1);
  await newBlock.waitFor();
  await newBlock.click();
  await page.keyboard.type("/code");
  await page.getByRole("option", { name: /code/i }).first().click();

  const code = page.getByRole("textbox", { name: "Code block" });
  await code.waitFor();
  await page.getByRole("combobox", { name: "Code language" }).selectOption("javascript");
  await code.fill('const greeting = "hello";');

  await expect(page.locator(".hljs-keyword")).toHaveText("const");
  await expect(page.locator(".hljs-string")).toHaveText('"hello"');
});

test("mirrors the layout when the Arabic language is chosen", async ({ page }) => {
  await openApp(page, "/settings");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await page.getByRole("button", { name: "العربية" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.getByRole("link", { name: "المحذوفات" })).toBeVisible();
});

test("rejects a backup file that is not a Loom export", async ({ page }) => {
  await openApp(page, "/settings");
  await page.getByLabel("Import workspace").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({ formatVersion: 1, workspace: {}, pages: [], blocks: [] }),
    ),
  });
  await expect(page.getByText(/doesn't look like a Loom workspace export/)).toBeVisible();
});

test("lists open tasks from every page and lets you complete one", async ({ page }) => {
  await openApp(page);
  await page.getByRole("link", { name: "Tasks", exact: true }).click();
  const task = page.getByRole("checkbox", { name: "This one's still open" });
  await expect(task).not.toBeChecked();

  // "Open" is the default filter, so a completed item leaves the list at once.
  await task.click();
  await expect(task).toHaveCount(0);

  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("checkbox", { name: "This one's still open" })).toBeChecked();
});

test("gives a task a due date and priority, finds it under Overdue and keeps it after a reload", async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole("link", { name: "Tasks", exact: true }).click();
  const row = page.getByRole("listitem").filter({ hasText: "This one's still open" });
  const overdueChip = page.getByRole("button", { name: /^Overdue/ });
  await expect(overdueChip).toContainText("0");

  const date = row.getByLabel("Due date", { exact: true });
  await date.fill("2000-01-01");
  await date.blur();
  await expect(overdueChip).toContainText("1");
  await expect(row.getByText("Overdue")).toBeVisible();

  await row.getByRole("button", { name: /^Priority:/ }).click();
  await page.getByRole("menuitemradio", { name: "High" }).click();
  await expect(row.getByRole("button", { name: "Priority: High" })).toBeVisible();

  await page.getByRole("button", { name: "Due date", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Overdue" })).toBeVisible();

  await page.reload();
  const reloadedRow = page.getByRole("listitem").filter({ hasText: "This one's still open" });
  await expect(reloadedRow.getByLabel("Due date", { exact: true })).toHaveValue("2000-01-01");
  await expect(reloadedRow.getByRole("button", { name: "Priority: High" })).toBeVisible();
});

test("applies the chosen accent color and remembers it", async ({ page }) => {
  await openApp(page, "/settings");
  await page.getByRole("button", { name: "Violet" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-accent", "violet");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-accent", "violet");
  await page.getByRole("button", { name: "Gold" }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-accent", /.+/);
});

test("filters database rows by a property value", async ({ page }) => {
  await openApp(page);
  await openPage(page, "Notes");
  const table = page.getByRole("table");
  await expect(table.getByRole("link", { name: /Meeting notes/ })).toBeVisible();
  await expect(table.getByRole("link", { name: /Research notes/ })).toBeVisible();

  await page.getByRole("button", { name: "Filter", exact: true }).click();
  await page.getByLabel("Filter field").selectOption("Status");
  await page.getByLabel("Filter value").fill("Published");

  await expect(table.getByRole("link", { name: /Research notes/ })).toBeVisible();
  await expect(table.getByRole("link", { name: /Meeting notes/ })).toHaveCount(0);

  await page.getByLabel("Filter value").fill("Nothing like this");
  await expect(page.getByText("No rows match these filters.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(table.getByRole("link", { name: /Meeting notes/ })).toBeVisible();
});

test("keeps a database filter and a second view after a reload", async ({ page }) => {
  await openApp(page);
  await openPage(page, "Notes");
  const table = page.getByRole("table");

  await page.getByRole("button", { name: "Filter", exact: true }).click();
  await page.getByLabel("Filter field").selectOption("Status");
  await page.getByLabel("Filter value").fill("Published");
  await expect(table.getByRole("link", { name: /Meeting notes/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Add view" }).click();
  await page.getByRole("menuitem", { name: "Table" }).click();
  await expect(page.getByRole("tab", { name: "Table 2", selected: true })).toBeVisible();
  await expect(table.getByRole("link", { name: /Meeting notes/ })).toBeVisible();

  // Block changes are saved after a 600 ms pause; wait it out before reloading.
  await page.waitForTimeout(1_200);
  await page.reload();

  await expect(page.getByRole("tab", { name: "Table 2", selected: true })).toBeVisible();
  await expect(table.getByRole("link", { name: /Meeting notes/ })).toBeVisible();
  await page.getByRole("tab", { name: "Table", exact: true }).click();
  await expect(page.getByLabel("Filter value")).toHaveValue("Published");
  await expect(table.getByRole("link", { name: /Meeting notes/ })).toHaveCount(0);
  await expect(table.getByRole("link", { name: /Research notes/ })).toBeVisible();

  // Arrow keys move between the views.
  await page.getByRole("tab", { name: "Table", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Table 2", selected: true })).toBeFocused();
});

test("enlarges an image in a dialog and closes it with Escape", async ({ page }) => {
  await openApp(page);
  await openPage(page, "Project roadmap");
  await page.getByRole("button", { name: "Enlarge image" }).click();
  const dialog = page.getByRole("dialog", { name: "Q3 roadmap banner" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("groups database rows by a property", async ({ page }) => {
  await openApp(page);
  await openPage(page, "Notes");
  await page.getByLabel("Group by").selectOption("Status");
  await expect(page.getByRole("rowgroup").first()).toBeVisible();
  await expect(page.getByRole("columnheader", { name: /Published/ })).toHaveCount(0);
  await expect(page.locator('th[scope="rowgroup"]', { hasText: "Published" })).toBeVisible();

  await page.getByLabel("Group by").selectOption("");
  // The group headers are gone; the summary row under the table still counts the rows.
  await expect(page.locator("tbody").getByText(/\d+ rows/)).toHaveCount(0);
});

test("inserts a math block and renders the equation", async ({ page }) => {
  await openApp(page);
  await openPage(page, "Ideas");

  await blockTexts(page).first().click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  const newBlock = blockTexts(page).nth(1);
  await newBlock.waitFor();
  await newBlock.click();
  await page.keyboard.type("/math");
  await page.getByRole("option", { name: /Math equation/ }).click();

  await page.getByRole("textbox", { name: "LaTeX equation" }).fill("x^2 + y^2 = z^2");
  await expect(page.locator(".katex").first()).toBeVisible();

  await page.getByRole("textbox", { name: "LaTeX equation" }).fill("\\frac{1}{");
  await expect(page.getByRole("alert")).toBeVisible();
});

test("opens a daily note from the calendar and marks the day afterwards", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "Show calendar" }).click();

  const today = new Date().toLocaleDateString("en", { dateStyle: "full" });
  const dayButton = page.getByRole("button", { name: today, exact: true });
  await dayButton.click();
  await page.waitForURL(/\/p\//);

  await expect(page.getByRole("button", { name: `${today} — has a note` })).toBeVisible();
});

test("downloads a single page as Markdown", async ({ page }) => {
  await openApp(page);
  await openPage(page, "Ideas");
  await page.locator("main").getByRole("button", { name: "More actions for Ideas" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Export as Markdown" }).click();
  expect((await download).suggestedFilename()).toBe("Ideas.md");
});

test("exports every page as a ZIP and imports Markdown files back", async ({ page }) => {
  await openApp(page, "/settings");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export all as ZIP" }).click();
  expect((await download).suggestedFilename()).toMatch(/^loom-.*\.zip$/);

  await page.getByLabel("Import Markdown files").setInputFiles({
    name: "imported.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("# Imported From E2E\n\nSee [[Welcome to Loom]] for more."),
  });
  await expect(page.getByText(/Imported 1 pages/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Imported From E2E" }).first()).toBeVisible();
});

test("shows connection and storage status in Settings", async ({ page }) => {
  await openApp(page, "/settings");
  await expect(page.getByRole("heading", { name: "Storage and status" })).toBeVisible();
  await expect(page.getByText("Online", { exact: true })).toBeVisible();
  await expect(page.getByText("Never")).toBeVisible();
});

// Two tabs of one browser share IndexedDB and a BroadcastChannel, exactly like two real tabs.
test.describe("two tabs", () => {
  const TASK = "This one's still open";

  async function openSecondTab(context: BrowserContext) {
    const tab = await context.newPage();
    await tab.goto("/"); // the tour was dismissed in the first tab; that choice is shared
    await expect(tab.getByRole("link", { name: "Settings" })).toBeVisible();
    return tab;
  }

  const staleBanner = (tab: Page) =>
    tab.getByRole("alert").filter({ hasText: "changed in another tab" });

  async function openTasks(tab: Page) {
    await tab.getByRole("link", { name: "Tasks", exact: true }).click();
    await expect(tab.getByRole("heading", { name: "Tasks" }).first()).toBeVisible();
  }

  test("warns the other tab after a save, and shows the saved change after a reload", async ({
    page,
    context,
  }) => {
    await openApp(page);
    const other = await openSecondTab(context);
    await expect(staleBanner(other)).toHaveCount(0);

    await openTasks(page);
    await page.getByRole("checkbox", { name: TASK }).click();
    await expect(page.getByRole("checkbox", { name: TASK })).toHaveCount(0);

    await expect(staleBanner(other)).toBeVisible();
    await expect(staleBanner(page)).toHaveCount(0); // the tab that saved is not told off

    await other.getByRole("button", { name: "Reload" }).click();
    await expect(staleBanner(other)).toHaveCount(0);
    await openTasks(other);
    await other.getByRole("button", { name: "Done" }).click();
    await expect(other.getByRole("checkbox", { name: TASK })).toBeChecked();
  });

  test("lets the stale tab keep its own version instead", async ({ page, context }) => {
    await openApp(page);
    const other = await openSecondTab(context);
    await openTasks(other); // loaded before the other tab saves

    await openTasks(page);
    await page.getByRole("checkbox", { name: TASK }).click();
    await expect(staleBanner(other)).toBeVisible();

    await other.getByRole("button", { name: "Keep this tab's version" }).click();
    await expect(staleBanner(other)).toHaveCount(0);
    await expect(staleBanner(page)).toBeVisible(); // now the first tab is the stale one

    await page.getByRole("button", { name: "Reload" }).click();
    await openTasks(page);
    // The second tab never completed the task, and its version won.
    await expect(page.getByRole("checkbox", { name: TASK })).not.toBeChecked();
  });
});

test.describe("when something goes wrong", () => {
  test.describe("a page that cannot be loaded", () => {
    // The service worker would answer from its precache and hide the failure.
    test.use({ serviceWorkers: "block" });

    test("shows the recovery screen inside the app and lets you carry on elsewhere", async ({
      page,
    }) => {
      await openApp(page);
      // Like a deploy that replaced the files this tab still refers to.
      await page.route("**/assets/GraphRoute-*.js", (route) => route.abort());

      await page.getByRole("link", { name: "Graph", exact: true }).click();

      const main = page.getByRole("main");
      await expect(main.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
      await expect(main.getByRole("button", { name: "Download backup" })).toBeVisible();
      await expect(main).not.toContainText("Failed to fetch");
      // The sidebar and top bar are still there, and navigation recovers by itself.
      await page.getByRole("link", { name: "Tasks", exact: true }).click();
      await expect(main.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
      await expect(page.getByRole("heading", { name: "Tasks" }).first()).toBeVisible();
    });

    test("offers a backup download from the recovery screen", async ({ page }) => {
      await openApp(page);
      await page.route("**/assets/GraphRoute-*.js", (route) => route.abort());
      await page.getByRole("link", { name: "Graph", exact: true }).click();

      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: "Download backup" }).click();

      expect((await download).suggestedFilename()).toMatch(/^loom-.+-\d{4}-\d{2}-\d{2}\.json$/);
    });
  });

  test("says so when the device refuses to save, and clears once saving works again", async ({
    page,
  }) => {
    // A full disk, as the browser reports it: the write transaction fails.
    await page.addInitScript(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function patchedPut(...args: Parameters<typeof put>) {
        if ((window as { failWrites?: boolean }).failWrites) {
          throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
        }
        return put.apply(this, args);
      };
    });
    await openApp(page);
    const banner = page.getByRole("alert").filter({ hasText: "Couldn't save to this device" });
    await expect(banner).toHaveCount(0);

    await page.evaluate(() => ((window as { failWrites?: boolean }).failWrites = true));
    await page.getByRole("link", { name: "Tasks", exact: true }).click();
    await page.getByRole("checkbox", { name: "This one's still open" }).click();

    await expect(banner).toBeVisible();
    await expect(banner).toContainText("Recent changes will be lost");

    const download = page.waitForEvent("download");
    await banner.getByRole("button", { name: "Download backup" }).click();
    expect((await download).suggestedFilename()).toMatch(/^loom-.+\.json$/);

    await page.evaluate(() => ((window as { failWrites?: boolean }).failWrites = false));
    await banner.getByRole("button", { name: "Try saving again" }).click();
    await expect(banner).toHaveCount(0);

    // And what was saved by the retry survives a reload.
    await page.reload();
    await page.getByRole("link", { name: "Tasks", exact: true }).click();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("checkbox", { name: "This one's still open" })).toBeChecked();
  });
});

test("finds text on a page, replaces every match, and undoes it in one step", async ({
  page,
}) => {
  await openApp(page);
  await openPage(page, "Ideas");
  const text = page.getByText("A loose page, not nested under anything");
  await expect(text).toBeVisible();

  await page.keyboard.press("Control+f");
  const find = page.getByRole("textbox", { name: "Find", exact: true });
  await expect(find).toBeFocused();
  await find.fill("page");
  await expect(page.getByText("1 of 2", { exact: true })).toBeVisible();
  await expect(page.locator(".find-match")).toHaveCount(2);
  await expect(page.locator(".find-match-active")).toHaveCount(1);

  await page.keyboard.press("Enter");
  await expect(page.getByText("2 of 2", { exact: true })).toBeVisible();

  await page.getByRole("textbox", { name: "Replace with" }).fill("sheet");
  await page.getByRole("button", { name: "Replace all" }).click();
  await expect(page.getByText("Replaced: 2")).toBeVisible();
  await expect(page.locator(".find-match")).toHaveCount(0);
  await expect(page.getByText("A loose sheet, not nested")).toBeVisible();
  await expect(page.getByText("where a sheet sits")).toBeVisible();

  // Focus is on the Replace all button, not in a text field, so ⌘Z reaches the page history.
  await page.keyboard.press("Control+z");
  await expect(page.getByText("A loose page, not nested under anything")).toBeVisible();
  await expect(page.getByText("1 of 2", { exact: true })).toBeVisible();
  await expect(page.locator(".find-match")).toHaveCount(2);

  await find.focus();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Find in page")).toHaveCount(0);
  await expect(page.locator(".find-match")).toHaveCount(0);
});

test("mounts an editor only for the blocks that are touched on a long page", async ({
  page,
}) => {
  const paragraphs = Array.from({ length: 300 }, (_, i) => `Paragraph number ${i + 1}`);
  await openApp(page, "/settings");
  await page.getByLabel("Import Markdown files").setInputFiles({
    name: "long.md",
    mimeType: "text/markdown",
    buffer: Buffer.from(`# Long page\n\n${paragraphs.join("\n\n")}`),
  });
  await expect(page.getByText(/Imported 1 pages/)).toBeVisible();
  await openPage(page, "Long page");

  await expect(blockTexts(page)).toHaveCount(300);
  await expect(page.locator(".ProseMirror")).toHaveCount(0);

  await blockTexts(page).nth(149).click();
  await expect(page.locator(".ProseMirror")).toHaveCount(1);
  await page.keyboard.press("End");
  await page.keyboard.type(" edited");

  // Typing is saved after a 600 ms pause; wait it out before reloading.
  await page.waitForTimeout(1_200);
  await page.reload();
  await expect(page.getByText("Paragraph number 150 edited")).toHaveCount(1);
  await expect(page.locator(".ProseMirror")).toHaveCount(0);

  // Arrow keys carry the caret into a block that never had an editor.
  await blockTexts(page).nth(149).click();
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".ProseMirror:focus")).toHaveText("Paragraph number 151");
  await expect(page.locator(".ProseMirror")).toHaveCount(2);
});
