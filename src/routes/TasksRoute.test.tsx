import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";

import { todayDateKey } from "@/api/dailyNotes";
import * as blocksApi from "@/api/blocks";
import * as pagesApi from "@/api/pages";
import * as tasksApi from "@/api/tasks";
import { ToastProvider } from "@/components/ui/toast";
import { TasksRoute } from "@/routes/TasksRoute";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { expectNoA11yViolations } from "@/test/axe";

function dayKey(offsetDays: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return todayDateKey(date);
}

async function seedTasks() {
  const page = await pagesApi.createPage({
    workspaceId: "default",
    parentId: null,
    title: "Due dates QA",
  });
  const add = (html: string, content: Record<string, unknown> = {}) =>
    blocksApi.createBlock({
      pageId: page.id,
      type: "checklist",
      content: { html, checked: false, ...content },
    });
  const late = await add("Late one", { due: dayKey(-3), priority: 1 });
  await add("Due now", { due: dayKey(0) });
  await add("Next week", { due: dayKey(7), priority: 3 });
  await add("Someday");
  await add("Finished late", { due: dayKey(-5), checked: true });
  return { page, late };
}

function renderRoute() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <TasksRoute />
      </ToastProvider>
    </MemoryRouter>,
  );
}

async function waitForTasks() {
  await screen.findByRole("heading", { name: "Tasks" });
}

function rowOf(text: string): HTMLElement {
  const row = screen.getByText(text).closest("li");
  if (!row) throw new Error(`No row for "${text}"`);
  return row;
}

function chip(name: RegExp | string) {
  return screen.getByRole("button", { name });
}

afterEach(() => {
  cleanup();
  useSettingsStore.getState().setDirection("ltr");
});

describe("TasksRoute — due-date filters", () => {
  it("counts open tasks per bucket on the chips", async () => {
    await seedTasks();
    renderRoute();
    await waitForTasks();

    expect(chip(/^Overdue/)).toHaveTextContent("1");
    expect(chip(/^Today/)).toHaveTextContent("1");
    expect(chip(/^Upcoming/)).toHaveTextContent("1");
  });

  it("shows only overdue open tasks under Overdue", async () => {
    await seedTasks();
    renderRoute();
    await waitForTasks();

    fireEvent.click(chip(/^Overdue/));
    expect(screen.getByText("Late one")).toBeInTheDocument();
    expect(screen.queryByText("Due now")).not.toBeInTheDocument();
    expect(screen.queryByText("Finished late")).not.toBeInTheDocument();
  });

  it("filters Today, Upcoming and No date", async () => {
    await seedTasks();
    renderRoute();
    await waitForTasks();

    fireEvent.click(chip(/^Today/));
    expect(screen.getByText("Due now")).toBeInTheDocument();
    expect(screen.queryByText("Next week")).not.toBeInTheDocument();

    fireEvent.click(chip(/^Upcoming/));
    expect(screen.getByText("Next week")).toBeInTheDocument();
    expect(screen.queryByText("Due now")).not.toBeInTheDocument();

    fireEvent.click(chip(/^No date/));
    expect(screen.getByText("Someday")).toBeInTheDocument();
    expect(screen.queryByText("Next week")).not.toBeInTheDocument();
  });

  it("says so when a date filter matches nothing", async () => {
    renderRoute();
    await waitForTasks();

    fireEvent.click(chip(/^Overdue/));
    expect(screen.getByText("No tasks match this filter.")).toBeInTheDocument();
  });

  it("does not call a finished task overdue", async () => {
    await seedTasks();
    renderRoute();
    await waitForTasks();

    fireEvent.click(chip("Done"));
    const row = rowOf("Finished late");
    expect(within(row).queryByText("Overdue")).not.toBeInTheDocument();
  });

  it("labels overdue and due-today tasks with text", async () => {
    await seedTasks();
    renderRoute();
    await waitForTasks();

    expect(within(rowOf("Late one")).getByText("Overdue")).toBeInTheDocument();
    expect(within(rowOf("Due now")).getByText("Today")).toBeInTheDocument();
    expect(
      within(rowOf("Late one")).getByRole("button", { name: "Priority: High" }),
    ).toBeVisible();
  });
});

describe("TasksRoute — grouping", () => {
  it("groups by page by default", async () => {
    await seedTasks();
    renderRoute();
    await waitForTasks();

    expect(screen.getByRole("link", { name: "Due dates QA" })).toBeInTheDocument();
    expect(chip("Page")).toHaveAttribute("aria-pressed", "true");
  });

  it("groups by due date in urgency order, with the page shown on each task", async () => {
    await seedTasks();
    renderRoute();
    await waitForTasks();

    fireEvent.click(chip("All"));
    fireEvent.click(chip("Due date"));

    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(["Overdue", "Today", "Upcoming", "No date", "Done"]);
    expect(
      within(rowOf("Late one")).getByRole("link", { name: "Due dates QA" }),
    ).toBeInTheDocument();
  });

  it("sorts a group by due date, then priority", async () => {
    const { page } = await seedTasks();
    await blocksApi.createBlock({
      pageId: page.id,
      type: "checklist",
      content: { html: "Earlier overdue", checked: false, due: dayKey(-9) },
    });
    renderRoute();
    await waitForTasks();

    fireEvent.click(chip("Due date"));
    const overdue = screen.getByRole("region", { name: "Overdue" });
    const texts = within(overdue)
      .getAllByRole("checkbox")
      .map((box) => box.closest("li")?.textContent ?? "");
    expect(texts[0]).toContain("Earlier overdue");
    expect(texts[1]).toContain("Late one");
  });
});

describe("TasksRoute — editing", () => {
  it("saves a due date picked on the task and moves it to the right bucket", async () => {
    await seedTasks();
    renderRoute();
    await waitForTasks();

    const input = within(rowOf("Someday")).getByLabelText("Due date");
    fireEvent.change(input, { target: { value: dayKey(-1) } });
    fireEvent.blur(input);

    await waitFor(() => expect(chip(/^Overdue/)).toHaveTextContent("2"));
    const saved = (await tasksApi.listTasks("default")).find((t) => t.text === "Someday");
    expect(saved?.due).toBe(dayKey(-1));
  });

  it("saves a priority chosen from the task's menu", async () => {
    await seedTasks();
    renderRoute();
    await waitForTasks();

    const trigger = within(rowOf("Someday")).getByRole("button", { name: /^Priority:/ });
    fireEvent.keyDown(trigger, { key: "Enter" });
    fireEvent.click(
      within(screen.getByRole("menu")).getByRole("menuitemradio", { name: "Medium" }),
    );

    await waitFor(() =>
      expect(
        within(rowOf("Someday")).getByRole("button", { name: "Priority: Medium" }),
      ).toBeInTheDocument(),
    );
    const saved = (await tasksApi.listTasks("default")).find((t) => t.text === "Someday");
    expect(saved?.priority).toBe(2);
  });

  it("clears a due date", async () => {
    await seedTasks();
    renderRoute();
    await waitForTasks();

    fireEvent.click(within(rowOf("Late one")).getByRole("button", { name: "Clear due date" }));

    await waitFor(() => expect(chip(/^Overdue/)).toHaveTextContent("0"));
    const saved = (await tasksApi.listTasks("default")).find((t) => t.text === "Late one");
    expect(saved?.due).toBeNull();
    expect(saved?.priority).toBe(1);
  });

  it("puts the old value back and tells the person when saving fails", async () => {
    const { late } = await seedTasks();
    renderRoute();
    await waitForTasks();

    // The block disappears behind the page's back (for instance, deleted in another tab).
    await blocksApi.deleteBlock(late.id);
    fireEvent.click(within(rowOf("Late one")).getByRole("button", { name: "Clear due date" }));

    expect(await screen.findByText("Couldn't update that task.")).toBeInTheDocument();
    expect(within(rowOf("Late one")).getByLabelText("Due date")).toHaveValue(dayKey(-3));
  });
});

describe("TasksRoute — Arabic and accessibility", () => {
  it("is translated", async () => {
    await seedTasks();
    useSettingsStore.getState().setDirection("rtl");
    renderRoute();
    await screen.findByRole("heading", { name: "المهام" });

    expect(screen.getByRole("button", { name: /^متأخرة/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "تاريخ الاستحقاق" })).toBeInTheDocument();
  });

  it("has no accessibility violations when grouped by date", async () => {
    await seedTasks();
    const { container } = renderRoute();
    await waitForTasks();
    fireEvent.click(chip("Due date"));
    await expectNoA11yViolations(container);
  });
});
