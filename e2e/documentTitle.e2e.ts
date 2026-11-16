import { expect, test } from "@playwright/test";

import { ar } from "../src/i18n/ar";
import { openApp, openPage, useArabic } from "./helpers";

test("names the tab after each screen and follows a rename", async ({ page }) => {
  await openApp(page);
  await expect(page).toHaveTitle("Home — Loom");

  await page.getByRole("link", { name: "Tasks", exact: true }).click();
  await expect(page).toHaveTitle("Tasks — Loom");

  await page.getByRole("link", { name: "Graph", exact: true }).click();
  await expect(page).toHaveTitle("Graph — Loom");

  await page.getByRole("link", { name: "Trash", exact: true }).click();
  await expect(page).toHaveTitle("Trash — Loom");

  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page).toHaveTitle("Settings — Loom");

  await openPage(page, "Ideas");
  await expect(page).toHaveTitle("Ideas — Loom");

  const title = page.getByRole("textbox", { name: "Page title" });
  await title.fill("Renamed idea");
  await title.press("Enter");
  await expect(page).toHaveTitle("Renamed idea — Loom");

  await title.fill("");
  await title.press("Enter");
  // An empty title is refused, so the tab keeps the last good name.
  await expect(page).toHaveTitle("Renamed idea — Loom");
});

test("titles an unknown route and a missing page", async ({ page }) => {
  await openApp(page, "/w/default/no-such-screen");
  await expect(page).toHaveTitle("Nothing here — Loom");

  await page.goto("/w/default/p/does-not-exist");
  await expect(page).toHaveTitle("This page doesn't exist — Loom");
});

test("names the tab in Arabic when the interface is Arabic", async ({ page }) => {
  await useArabic(page);
  await page.goto("/w/default/tasks");
  await expect(page).toHaveTitle(`${ar["nav.tasks"]} — Loom`);

  await page.goto("/w/default/trash");
  await expect(page).toHaveTitle(`${ar["nav.trash"]} — Loom`);
});
