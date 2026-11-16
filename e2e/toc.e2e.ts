import { expect, test } from "@playwright/test";

import { ar } from "../src/i18n/ar";
import {
  expectNoAxeViolations,
  insertBlockAfterFirst,
  openLongPage,
  openPage,
  useArabic,
} from "./helpers";

test("a table-of-contents block lists the headings, jumps to one and follows a rename", async ({
  page,
}) => {
  await openLongPage(page, 60, 20);
  await insertBlockAfterFirst(page, "/toc", /Table of contents/);

  const toc = page.getByRole("navigation", { name: "Table of contents", exact: true });
  await expect(toc.getByRole("button")).toHaveText(["Section 1", "Section 2", "Section 3"]);

  await toc.getByRole("button", { name: "Section 3" }).click();
  await expect(page.getByText("Section 3", { exact: true }).last()).toBeInViewport();

  const heading = page.getByText("Section 2", { exact: true }).last();
  await heading.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" renamed");
  await expect(toc.getByRole("button", { name: "Section 2 renamed" })).toBeVisible();

  // Edits are saved 600 ms after typing stops.
  await page.waitForTimeout(1_200);
  await page.reload();
  await expect(
    page
      .getByRole("navigation", { name: "Table of contents", exact: true })
      .getByRole("button", { name: "Section 2 renamed" }),
  ).toBeVisible();
});

test("the table-of-contents block works in Arabic", async ({ page }) => {
  await useArabic(page);
  await page.goto("/");
  await openPage(page, "Welcome to Loom");
  await insertBlockAfterFirst(page, "/toc", ar["blockType.toc"]);

  const toc = page.getByRole("navigation", { name: ar["toc.title"], exact: true });
  await expect(toc.getByRole("button", { name: "Welcome to Loom" })).toBeVisible();
  await expectNoAxeViolations(page);
});
