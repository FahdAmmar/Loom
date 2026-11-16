import { expect, test, type Page } from "@playwright/test";

import { ar } from "../src/i18n/ar";
import { expectNoAxeViolations, openApp, openPage, useArabic } from "./helpers";

/** The chip of one page in the relation; the Notes page also lists it in its table, so scope by the chip. */
function chipLink(page: Page, title: string) {
  return page
    .getByRole("button", { name: `Remove ${title}` })
    .locator("xpath=..")
    .getByRole("link", { name: title });
}

async function addRelation(page: Page, name: string) {
  await page.getByRole("button", { name: "Add a property" }).click();
  const nameField = page.getByPlaceholder("Property name");
  await nameField.fill(name);
  // The type list has no name of its own; it is the select next to the name field.
  await nameField.locator("xpath=..").getByRole("combobox").selectOption("relation");
  await page.getByRole("button", { name: "Add", exact: true }).click();
}

test("links pages from a relation property, shows them as backlinks and keeps them after a reload", async ({
  page,
}) => {
  await openApp(page);

  // Before: the target page is not linked from Notes.
  await openPage(page, "Reading list");
  const backlinks = page.getByRole("heading", { name: /Linked from/ }).locator("xpath=..");
  await expect(backlinks.getByRole("link", { name: /^Notes/ })).toHaveCount(0);

  await openPage(page, "Notes");
  await addRelation(page, "Project");
  await expect(page.getByRole("button", { name: "Choose pages for Project" })).toHaveText(
    "Empty",
  );

  // Keyboard only: type to narrow, Enter picks the first match, Escape closes.
  await page.getByRole("button", { name: "Choose pages for Project" }).click();
  const dialog = page.getByRole("dialog", { name: "Choose pages for Project" });
  await dialog.getByRole("combobox", { name: "Search pages" }).fill("Reading list");
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("option", { name: /Reading list/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expectNoAxeViolations(page);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await expect(chipLink(page, "Reading list")).toBeVisible();
  await page.getByRole("button", { name: "Remove Reading list" }).click();
  await expect(page.getByRole("button", { name: "Choose pages for Project" })).toHaveText(
    "Empty",
  );
  await page.getByRole("button", { name: "Choose pages for Project" }).click();
  await dialog.getByRole("option", { name: /Reading list/ }).click();
  await dialog.getByRole("button", { name: "Close" }).click();

  await page.waitForTimeout(1_200);
  await page.reload();
  await expect(chipLink(page, "Reading list")).toBeVisible();

  // The chip opens the page, which now lists Notes as a backlink.
  await chipLink(page, "Reading list").click();
  await page.waitForURL(/page-reading-list/);
  await expect(
    page
      .getByRole("heading", { name: /Linked from/ })
      .locator("xpath=..")
      .getByRole("link", { name: /^Notes/ }),
  ).toBeVisible();
});

test("shows the relation picker in Arabic", async ({ page }) => {
  await useArabic(page);
  await page.goto("/");
  await openPage(page, "Notes");

  await page.getByRole("button", { name: ar["properties.add"] }).click();
  const nameField = page.getByPlaceholder(ar["properties.name"]);
  await nameField.fill("Project");
  await nameField.locator("xpath=..").getByRole("combobox").selectOption("relation");
  await page.getByRole("button", { name: ar["common.add"], exact: true }).click();

  await page
    .getByRole("button", { name: ar["relation.choose"].replace("{name}", "Project") })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("combobox", { name: ar["relation.search"] })).toBeVisible();
  await expectNoAxeViolations(page);
});
