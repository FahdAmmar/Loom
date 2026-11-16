import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as blocksApi from "@/api/blocks";
import { todayDateKey } from "@/api/dailyNotes";
import * as pagesApi from "@/api/pages";
import * as tasksApi from "@/api/tasks";
import { ToastProvider } from "@/components/ui/toast";
import { WorkspaceHome } from "@/features/workspace/components/WorkspaceHome";
import { usePageStore } from "@/stores/usePageStore";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { expectNoA11yViolations } from "@/test/axe";
import { makePage } from "@/test/fixtures";

function dayKey(offsetDays: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return todayDateKey(date);
}

function renderHome(onNewPage = vi.fn()) {
  return render(
    <MemoryRouter initialEntries={["/w/default"]}>
      <ToastProvider>
        <Routes>
          <Route
            path="/w/:workspaceId"
            element={<WorkspaceHome workspaceId="default" onNewPage={onNewPage} />}
          />
          <Route path="/w/:workspaceId/p/:pageId" element={<p>Page opened</p>} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  );
}

async function seedTasks() {
  const page = await pagesApi.createPage({
    workspaceId: "default",
    parentId: null,
    title: "Launch plan",
  });
  const add = (html: string, due?: string) =>
    blocksApi.createBlock({
      pageId: page.id,
      type: "checklist",
      content: { html, checked: false, ...(due ? { due } : {}) },
    });
  await add("Send invites", dayKey(-2));
  await add("Book the room", dayKey(0));
  await add("Plan the party", dayKey(10));
  await add("No date at all");
}

afterEach(() => {
  cleanup();
  usePageStore.setState({ pagesById: {}, recentPageIds: [] });
  useSettingsStore.getState().setDirection("ltr");
  vi.restoreAllMocks();
});

describe("WorkspaceHome", () => {
  it("has a single main heading, the long date and the quick actions", async () => {
    renderHome();

    expect(screen.getByRole("heading", { level: 1, name: "Home" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New page" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open graph" })).toHaveAttribute(
      "href",
      "/w/default/graph",
    );
    await waitFor(() =>
      expect(screen.queryByLabelText("Loading tasks")).not.toBeInTheDocument(),
    );
  });

  it("calls onNewPage from the New page button", () => {
    const onNewPage = vi.fn();
    renderHome(onNewPage);

    fireEvent.click(screen.getByRole("button", { name: "New page" }));

    expect(onNewPage).toHaveBeenCalledTimes(1);
  });

  it("lists overdue and due-today tasks only, with a link to all tasks", async () => {
    await seedTasks();
    renderHome();

    expect(await screen.findByRole("heading", { name: "Needs attention" })).toBeInTheDocument();
    expect(screen.getByText("Send invites")).toBeInTheDocument();
    expect(screen.getByText("Book the room")).toBeInTheDocument();
    expect(screen.getByText("Overdue")).toBeInTheDocument();
    expect(screen.queryByText("Plan the party")).not.toBeInTheDocument();
    expect(screen.queryByText("No date at all")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All tasks" })).toHaveAttribute(
      "href",
      "/w/default/tasks",
    );
  });

  it("hides the tasks section when nothing needs attention", async () => {
    renderHome();

    await waitFor(() =>
      expect(screen.queryByLabelText("Loading tasks")).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole("heading", { name: "Needs attention" })).not.toBeInTheDocument();
  });

  it("shows an error in the tasks section only, and keeps the rest of the screen", async () => {
    vi.spyOn(tasksApi, "listTasks").mockRejectedValue(new Error("boom"));
    renderHome();

    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load your tasks.");
    expect(screen.getByRole("heading", { level: 1, name: "Home" })).toBeInTheDocument();
  });

  it("shows recent pages and favorites as links, and omits empty sections", () => {
    const recent = makePage({
      id: "r1",
      title: "Recent page",
      updatedAt: new Date().toISOString(),
    });
    const favorite = makePage({ id: "f1", title: "Starred page", isFavorite: true });
    usePageStore.setState({
      pagesById: { r1: recent, f1: favorite },
      recentPageIds: ["r1"],
    });
    renderHome();

    expect(screen.getByRole("heading", { name: "Recent" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Recent page/ })).toHaveAttribute(
      "href",
      "/w/default/p/r1",
    );
    expect(screen.getByText(/Edited now/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Starred page/ })).toHaveAttribute(
      "href",
      "/w/default/p/f1",
    );
  });

  it("leaves out recent and favorite sections when there are none", () => {
    renderHome();

    expect(screen.queryByRole("heading", { name: "Recent" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Favorites" })).not.toBeInTheDocument();
  });

  it("skips trashed pages", () => {
    const trashed = makePage({
      id: "t1",
      title: "Trashed page",
      isFavorite: true,
      deletedAt: "2026-01-02T00:00:00.000Z",
    });
    usePageStore.setState({ pagesById: { t1: trashed }, recentPageIds: ["t1"] });
    renderHome();

    expect(screen.queryByText("Trashed page")).not.toBeInTheDocument();
  });

  it("opens today's note from the Today card", async () => {
    renderHome();

    fireEvent.click(screen.getByRole("button", { name: /Open today’s note/ }));

    expect(await screen.findByText("Page opened")).toBeInTheDocument();
    const notes = Object.values(usePageStore.getState().pagesById).filter(
      (p) => p.dailyNoteDate,
    );
    expect(notes).toHaveLength(1);
  });

  it("is written in Arabic when the layout is right to left", () => {
    useSettingsStore.getState().setDirection("rtl");
    renderHome();

    expect(screen.getByRole("heading", { level: 1, name: "الرئيسية" })).toBeInTheDocument();
  });

  it("has no accessibility violations", async () => {
    await seedTasks();
    usePageStore.setState({
      pagesById: { r1: makePage({ id: "r1", title: "Recent page" }) },
      recentPageIds: ["r1"],
    });
    const { container } = renderHome();
    await screen.findByRole("heading", { name: "Needs attention" });

    await expectNoA11yViolations(container);
  });
});
