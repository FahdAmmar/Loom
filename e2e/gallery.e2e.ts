import { expect, test } from "@playwright/test";

import { ar } from "../src/i18n/ar";
import { expectNoAxeViolations, openApp, openPage, useArabic } from "./helpers";

test("adds a gallery view, chooses card properties, and keeps both after a reload", async ({
  page,
}) => {
  await openApp(page);
  await openPage(page, "Notes");

  await page.getByRole("button", { name: "Add view" }).click();
  await page.getByRole("menuitem", { name: "Gallery" }).click();
  const gallery = page.getByRole("list", { name: "Pages as cards" });
  await expect(gallery).toBeVisible();
  await expect(gallery.getByRole("link")).toHaveCount(3);
  await expect(gallery.getByRole("link", { name: /Meeting notes/ })).toBeVisible();

  // No properties are chosen yet, so no card shows one.
  await expect(gallery.getByText(/^Status: /)).toHaveCount(0);
  await page.getByRole("button", { name: "Card properties" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Status" }).click();
  await page.keyboard.press("Escape");
  await expect(gallery.getByText("Status: In progress")).toBeVisible();
  await expect(gallery.getByText("Status: Published")).toBeVisible();

  // Saved with the view: the gallery is still the view on screen, with the same chips.
  await page.waitForTimeout(1_200);
  await page.reload();
  await expect(page.getByRole("tab", { name: "Gallery", selected: true })).toBeVisible();
  await expect(
    page.getByRole("list", { name: "Pages as cards" }).getByText("Status: In progress"),
  ).toBeVisible();

  // A card is a real link to its page.
  await page
    .getByRole("list", { name: "Pages as cards" })
    .getByRole("link", { name: /Research notes/ })
    .click();
  await expect(page).toHaveURL(/\/p\//);
  await expect(page).toHaveTitle(/^Research notes.* — Loom$/);
});

test("mirrors the gallery in Arabic and passes axe", async ({ page }) => {
  await useArabic(page);
  await page.goto("/");
  await openPage(page, "Notes");

  await page.getByRole("button", { name: ar["view.add"] }).click();
  await page.getByRole("menuitem", { name: ar["view.gallery"] }).click();
  const gallery = page.getByRole("list", { name: ar["galleryView.list"] });
  await expect(gallery).toBeVisible();

  // Right-to-left: the first card of a row sits at the right-hand side.
  const first = (await gallery.getByRole("link").first().boundingBox())!;
  const second = (await gallery.getByRole("link").nth(1).boundingBox())!;
  expect(first.x).toBeGreaterThan(second.x);

  await expectNoAxeViolations(page);
});
