import { expect, test, type Page } from "@playwright/test";

import { ar } from "../src/i18n/ar";
import { expectNoAxeViolations, openApp, openPage, useArabic } from "./helpers";

/** The footer cell of one column, found through its summary picker. */
const footerCell = (page: Page, column: string) =>
  page.getByLabel(`Calculate ${column}`).locator("xpath=ancestor::td");

test("summarises table columns in the footer, follows a filter and survives a reload", async ({
  page,
}) => {
  await openApp(page);
  await openPage(page, "Notes");
  const footer = page.locator("tfoot");
  await expect(footer.getByRole("rowheader")).toHaveText("3 rows");

  await page.getByLabel("Calculate Attendees").selectOption("Sum");
  await page.getByLabel("Calculate Status").selectOption("Count empty");
  await page.getByLabel("Calculate Reviewed").selectOption("Percent checked");
  await expect(footerCell(page, "Attendees")).toContainText("4");
  await expect(footerCell(page, "Status")).toContainText("1");
  await expect(footerCell(page, "Reviewed")).toContainText("33%");

  // Only the published row is left: nobody attended it, and its one review is done.
  await page.getByRole("button", { name: "Filter" }).click();
  await page.getByLabel("Filter field").selectOption("Status");
  await page.getByLabel("Filter value").fill("Published");
  await expect(footer.getByRole("rowheader")).toHaveText("1 row");
  await expect(footerCell(page, "Attendees")).toContainText("0");
  await expect(footerCell(page, "Status")).toContainText("0");
  await expect(footerCell(page, "Reviewed")).toContainText("100%");

  // The choices are saved with the view, and so is the filter they follow.
  await page.waitForTimeout(1_200);
  await page.reload();
  await expect(page.getByLabel("Calculate Attendees")).toHaveValue("sum");
  await expect(footerCell(page, "Reviewed")).toContainText("100%");
  await expect(page.locator("tfoot").getByRole("rowheader")).toHaveText("1 row");
});

test("the summary row works in Arabic", async ({ page }) => {
  await useArabic(page);
  await page.goto("/");
  await openPage(page, "Notes");

  await page.getByLabel(`${ar["aggregate.none"]} Attendees`, { exact: true }).selectOption({
    label: ar["aggregate.sum"],
  });
  await expect(page.locator("tfoot").getByText("4", { exact: true })).toBeVisible();
  await expectNoAxeViolations(page);
});
