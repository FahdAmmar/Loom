import { expect, test, type Page } from "@playwright/test";

import { ar } from "../src/i18n/ar";
import { expectNoAxeViolations, openApp, openPage, useArabic } from "./helpers";

async function addProperty(page: Page, name: string, type: string, options?: string) {
  await page.getByRole("button", { name: "Add a property" }).click();
  const nameField = page.getByPlaceholder("Property name");
  await nameField.fill(name);
  // The type list has no name of its own; it is the select next to the name field.
  await nameField.locator("xpath=..").getByRole("combobox").selectOption(type);
  if (options)
    await page.getByRole("textbox", { name: "Options, separated by commas" }).fill(options);
  await page.getByRole("button", { name: "Add", exact: true }).click();
}

test("adds a multi-select and a URL property to a page and keeps both after a reload", async ({
  page,
}) => {
  await openApp(page);
  await openPage(page, "Notes");

  await addProperty(page, "Topics", "multiSelect", "Work, Home, Play");
  const topics = page.getByRole("button", { name: "Choices for Topics" });
  await expect(topics).toHaveText("Empty");

  await topics.click();
  await page.getByRole("menuitemcheckbox", { name: "Play" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Work" }).click();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Choices for Topics: Work, Play" }),
  ).toBeVisible();

  await addProperty(page, "Website", "url");
  const field = page.getByRole("textbox", { name: "Website" });
  await field.fill("javascript:alert(1)");
  await field.press("Enter");
  await expect(page.getByRole("alert")).toContainText("http:// or https://");
  await field.fill("example.com/docs");
  await field.press("Enter");
  const link = page.getByRole("link", { name: "Open example.com" });
  await expect(link).toHaveAttribute("href", "https://example.com/docs");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");

  await expectNoAxeViolations(page);

  await page.waitForTimeout(1_200);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Choices for Topics: Work, Play" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Open example.com" })).toBeVisible();
});

test("shows the new property types in Arabic", async ({ page }) => {
  await useArabic(page);
  await page.goto("/");
  await openPage(page, "Notes");

  await page.getByRole("button", { name: ar["properties.add"] }).click();
  const nameField = page.getByPlaceholder(ar["properties.name"]);
  const types = await nameField
    .locator("xpath=..")
    .getByRole("combobox")
    .locator("option")
    .allTextContents();
  expect(types).toEqual(
    expect.arrayContaining([ar["propertyType.multiSelect"], ar["propertyType.url"]]),
  );
});
