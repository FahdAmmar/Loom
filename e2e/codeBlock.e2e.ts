import { expect, test } from "@playwright/test";

import { expectNoAxeViolations, insertBlockAfterFirst, openApp, openPage } from "./helpers";

const SNIPPET = ["fn main() {", "    let answer = 42;", '    println!("{answer}");', "}"].join(
  "\n",
);

test("a code block keeps its language and line numbers, and copies its code", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openApp(page);
  await openPage(page, "Ideas");
  await insertBlockAfterFirst(page, "/code", /Code/);

  const code = page.getByRole("textbox", { name: "Code block" });
  await code.fill(SNIPPET);
  await page.getByRole("combobox", { name: "Code language" }).selectOption({ label: "Rust" });
  await expect(page.locator(".hljs-keyword").first()).toBeVisible();

  await page.getByRole("button", { name: "Line numbers" }).click();
  const gutter = page.getByTestId("code-gutter");
  await expect(gutter).toHaveText("1 2 3 4");

  // Numbers only line up if the gutter and the text share one line height.
  const heights = await page.evaluate(() => {
    const gutterBox = document
      .querySelector('[data-testid="code-gutter"]')!
      .getBoundingClientRect();
    const textBox = document
      .querySelector('textarea[aria-label="Code block"]')!
      .getBoundingClientRect();
    return { gutter: gutterBox.height, text: textBox.height };
  });
  expect(heights.gutter).toBe(heights.text);

  await page.getByRole("button", { name: "Copy code" }).click();
  await expect(page.getByText("Code copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(SNIPPET);

  await expectNoAxeViolations(page);

  // Both choices are stored with the block.
  await page.waitForTimeout(1_200);
  await page.reload();
  await expect(page.getByTestId("code-gutter")).toHaveText("1 2 3 4");
  await expect(page.getByRole("combobox", { name: "Code language" })).toHaveValue("rust");
  await expect(page.getByRole("button", { name: "Wrap long lines" })).toBeDisabled();
});

test("long code scrolls sideways instead of wrapping when line numbers are on", async ({
  page,
}) => {
  await openApp(page);
  await openPage(page, "Ideas");
  await insertBlockAfterFirst(page, "/code", /Code/);

  const longLine = `const text = "${"word ".repeat(80)}";`;
  await page.getByRole("textbox", { name: "Code block" }).fill(longLine);
  await page.getByRole("button", { name: "Line numbers" }).click();

  const layout = await page.evaluate(() => {
    const textarea = document.querySelector('textarea[aria-label="Code block"]')!;
    const scroller = textarea.parentElement!;
    return {
      scrolls: scroller.scrollWidth > scroller.clientWidth,
      pageOverflows:
        document.documentElement.scrollWidth > document.documentElement.clientWidth,
      oneLine: textarea.getBoundingClientRect().height < 50,
    };
  });
  expect(layout).toEqual({ scrolls: true, pageOverflows: false, oneLine: true });
});
