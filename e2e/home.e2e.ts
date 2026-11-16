import { expect, test } from "@playwright/test";

import { expectNoAxeViolations, openApp } from "./helpers";

test("the home screen opens today's note and then lists it under Recent", async ({ page }) => {
  await openApp(page);
  await expect(page.getByRole("heading", { level: 1, name: "Home" })).toBeVisible();
  await expectNoAxeViolations(page);

  // The sidebar has a button with the same name, so the click is scoped to the Home screen.
  await page.getByRole("main").getByRole("button", { name: "Open today’s note" }).click();
  await expect(page).toHaveURL(/\/w\/default\/p\//);

  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "Home" })
    .click();
  await expect(page.getByRole("region", { name: "Recent" }).getByRole("link")).not.toHaveCount(
    0,
  );
});
