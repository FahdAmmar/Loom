import { expect, test, type Page } from "@playwright/test";

import { expectNoAxeViolations, inSequence, openApp, openPage } from "./helpers";

const tablist = (page: Page) => page.getByRole("tablist", { name: "Open tabs" });
const tab = (page: Page, name: string) => tablist(page).getByRole("tab", { name, exact: true });

/** Opens "Ideas" in the first tab and "Notes" in a second one, which stays in the background. */
async function openTwoTabs(page: Page) {
  await openApp(page);
  await openPage(page, "Ideas");
  await page
    .getByRole("link", { name: "Notes", exact: true })
    .first()
    .click({ modifiers: ["Control"] });
  await expect(tablist(page).getByRole("tab")).toHaveCount(2);
}

async function deletePageFromSidebar(page: Page, title: string) {
  await page.getByRole("link", { name: title, exact: true }).first().hover();
  await page
    .getByRole("button", { name: `More actions for ${title}` })
    .first()
    .click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
}

test("opens a page in a background tab with Ctrl+click, switches tabs and keeps them after a reload", async ({
  page,
}) => {
  await openTwoTabs(page);
  await expect(page).toHaveURL(/\/p\//);
  await expect(tab(page, "Ideas")).toHaveAttribute("aria-selected", "true");
  await expect(tab(page, "Notes")).toHaveAttribute("aria-selected", "false");

  await tab(page, "Notes").click();
  await expect(tab(page, "Notes")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("textbox", { name: "Page title" })).toHaveValue("Notes");

  // Tabs are remembered on this device; the one on screen follows the URL.
  await page.reload();
  await expect(tablist(page).getByRole("tab")).toHaveCount(2);
  await expect(tab(page, "Notes")).toHaveAttribute("aria-selected", "true");
});

test("opens a page in a new tab from its menu, and does not open it twice", async ({
  page,
}) => {
  await openApp(page);
  await openPage(page, "Ideas");
  await inSequence(2, async () => {
    await page.getByRole("link", { name: "Notes", exact: true }).first().hover();
    await page.getByRole("button", { name: "More actions for Notes" }).first().click();
    await page.getByRole("menuitem", { name: "Open in new tab" }).click();
    await expect(tab(page, "Notes")).toHaveAttribute("aria-selected", "true");
  });
  await expect(tablist(page).getByRole("tab")).toHaveCount(2);
});

test("closes the tab of a deleted page and shows its neighbour", async ({ page }) => {
  await openTwoTabs(page);
  await tab(page, "Notes").click();
  await expect(tab(page, "Notes")).toHaveAttribute("aria-selected", "true");

  await deletePageFromSidebar(page, "Notes");

  // One tab is left, so the bar goes away and the other page is on screen.
  await expect(tablist(page)).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Page title" })).toHaveValue("Ideas");
});

test("is fully operable from the keyboard", async ({ page }) => {
  await openTwoTabs(page);
  await page
    .getByRole("link", { name: "Project roadmap", exact: true })
    .first()
    .click({
      modifiers: ["Control"],
    });
  await expect(tablist(page).getByRole("tab")).toHaveCount(3);

  // Alt+number shows a tab; Alt+9 the last one.
  await page.keyboard.press("Alt+2");
  await expect(tab(page, "Notes")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Alt+9");
  await expect(tab(page, "Project roadmap")).toHaveAttribute("aria-selected", "true");

  // Arrow keys move focus only; Enter shows the tab.
  await tab(page, "Project roadmap").focus();
  await page.keyboard.press("Home");
  await expect(tab(page, "Ideas")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, "Notes")).toBeFocused();
  await expect(tab(page, "Project roadmap")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(tab(page, "Notes")).toHaveAttribute("aria-selected", "true");

  // Alt+Shift+arrow reorders, and Delete closes the focused tab.
  await page.keyboard.press("Alt+Shift+ArrowRight");
  await expect(tablist(page).getByRole("tab").nth(2)).toHaveAccessibleName("Notes");
  await page.keyboard.press("Delete");
  await expect(tablist(page).getByRole("tab")).toHaveCount(2);
  await expect(tab(page, "Notes")).toHaveCount(0);
  await expectNoAxeViolations(page);
});

test("the command palette moves between and closes tabs", async ({ page }) => {
  await openTwoTabs(page);

  await page.keyboard.press("Control+k");
  await page.getByRole("dialog").getByRole("option", { name: "Next tab" }).click();
  await expect(tab(page, "Notes")).toHaveAttribute("aria-selected", "true");

  await page.keyboard.press("Control+k");
  await page.getByRole("dialog").getByRole("option", { name: "Close tab" }).click();
  await expect(tablist(page)).toHaveCount(0);
});

test.describe("split view", () => {
  async function openSplit(page: Page) {
    await openApp(page);
    await openPage(page, "Ideas");
    await page.getByRole("link", { name: "Notes", exact: true }).first().hover();
    await page.getByRole("button", { name: "More actions for Notes" }).first().click();
    await page.getByRole("menuitem", { name: "Open in split view" }).click();
    return page.getByRole("complementary", { name: "Split view: Notes" });
  }

  test("shows a second page read-only beside the editable one, and swaps them", async ({
    page,
  }) => {
    const pane = await openSplit(page);
    await expect(pane).toBeVisible();
    await expect(pane.getByText("Read-only")).toBeVisible();
    await expect(pane.getByRole("heading", { name: "Notes", level: 1 }).first()).toBeVisible();
    await expect(pane.locator("[contenteditable]")).toHaveCount(0);
    // The main column is still the live page.
    await expect(page.getByRole("textbox", { name: "Page title" })).toHaveValue("Ideas");
    await expectNoAxeViolations(page);

    await pane.getByRole("button", { name: "Open here" }).click();
    await expect(page.getByRole("textbox", { name: "Page title" })).toHaveValue("Notes");
    await expect(page.getByRole("complementary", { name: "Split view: Ideas" })).toBeVisible();
  });

  test("is remembered after a reload and closes from the pane and from the palette", async ({
    page,
  }) => {
    const pane = await openSplit(page);
    await expect(pane).toBeVisible();

    await page.reload();
    await expect(pane).toBeVisible();

    await page.keyboard.press("Control+k");
    await page.getByRole("dialog").getByRole("option", { name: "Close split view" }).click();
    await expect(pane).toHaveCount(0);
  });

  test("closes with the pane's own button", async ({ page }) => {
    const pane = await openSplit(page);
    await pane.getByRole("button", { name: "Close split view" }).click();
    await expect(pane).toHaveCount(0);
  });

  test("goes away when its page is deleted", async ({ page }) => {
    const pane = await openSplit(page);
    await expect(pane).toBeVisible();

    await deletePageFromSidebar(page, "Notes");

    await expect(pane).toHaveCount(0);
  });

  test("is hidden on a narrow screen, where the menu does not offer it either", async ({
    page,
  }) => {
    const pane = await openSplit(page);
    await expect(pane).toBeVisible();

    await page.setViewportSize({ width: 800, height: 700 });
    await expect(pane).toHaveCount(0);

    await page.setViewportSize({ width: 1280, height: 720 });
    await expect(pane).toBeVisible();
  });
});
