import { cleanup, render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, it } from "vitest";

import { ToastProvider } from "@/components/ui/toast";
import { TableFilters } from "@/features/database/components/TableFilters";
import { CodeBlockView } from "@/features/editor/components/CodeBlockView";
import { BlockTextEditor } from "@/features/editor/components/BlockTextEditor";
import { FindBar } from "@/features/editor/components/FindBar";
import { StaticBlockText } from "@/features/editor/components/StaticBlockText";
import { EditorFocusProvider } from "@/features/editor/EditorFocusContext";
import { MarkdownTransfer } from "@/features/settings/components/MarkdownTransfer";
import { StorageStatus } from "@/features/settings/components/StorageStatus";
import { DailyNotesCalendar } from "@/features/workspace/components/DailyNotesCalendar";
import { TasksRoute } from "@/routes/TasksRoute";
import { resetFindStore, useFindStore } from "@/stores/useFindStore";
import { usePageStore } from "@/stores/usePageStore";
import { expectNoA11yViolations } from "@/test/axe";
import { makePage, makeProperty } from "@/test/fixtures";

afterEach(() => {
  cleanup();
  resetFindStore();
});

describe("accessibility (axe)", () => {
  it("daily notes calendar", async () => {
    const { container } = render(
      <DailyNotesCalendar
        locale="en"
        noteDates={new Set(["2026-10-05"])}
        activeDate="2026-10-05"
        todayKey="2026-10-03"
        onSelectDate={() => {}}
      />,
    );
    await expectNoA11yViolations(container);
  });

  it("table filters with an active filter row", async () => {
    const { container } = render(
      <TableFilters
        columns={[{ key: "Status", type: "select" }]}
        properties={[]}
        filters={[{ id: "f1", key: "Status", operator: "equals", value: "Done" }]}
        onChange={() => {}}
      />,
    );
    await expectNoA11yViolations(container);
  });

  it("table filters with a relation filter row", async () => {
    usePageStore.setState({ pagesById: { alpha: makePage({ id: "alpha", title: "Alpha" }) } });
    const { container } = render(
      <TableFilters
        columns={[{ key: "Project", type: "relation" }]}
        properties={[
          makeProperty({ pageId: "row", key: "Project", type: "relation", value: ["alpha"] }),
        ]}
        filters={[{ id: "f1", key: "Project", operator: "contains", value: "alpha" }]}
        onChange={() => {}}
      />,
    );
    await expectNoA11yViolations(container);
    usePageStore.setState({ pagesById: {} });
  });

  it("code block with a language selected", async () => {
    const { container } = render(
      <ToastProvider>
        <CodeBlockView
          blockId="code-1"
          code="const a = 1;"
          language="javascript"
          onChange={() => {}}
          onBackspaceEmpty={() => {}}
        />
      </ToastProvider>,
    );
    await expectNoA11yViolations(container);
  });

  it("code block with line numbers and no wrapping", async () => {
    const { container } = render(
      <ToastProvider>
        <CodeBlockView
          blockId="code-2"
          code={"const a = 1;\nconst b = 2;"}
          language="javascript"
          showLineNumbers
          wrap={false}
          onChange={() => {}}
          onBackspaceEmpty={() => {}}
        />
      </ToastProvider>,
    );
    await expectNoA11yViolations(container);
  });

  it("storage status panel", async () => {
    const { container } = render(<StorageStatus />);
    await expectNoA11yViolations(container);
  });

  it("markdown transfer controls", async () => {
    const { container } = render(
      <ToastProvider>
        <MarkdownTransfer />
      </ToastProvider>,
    );
    await expectNoA11yViolations(container);
  });

  it("tasks page", async () => {
    const { container } = render(
      <MemoryRouter>
        <ToastProvider>
          <TasksRoute />
        </ToastProvider>
      </MemoryRouter>,
    );
    await expectNoA11yViolations(container);
  });

  it("block text drawn without an editor: paragraph, heading and empty block", async () => {
    const { container } = render(
      <MemoryRouter>
        <StaticBlockText
          html="<p>Plain text</p>"
          emptyLabel="Content"
          contentLabel="Block content"
          onActivate={() => {}}
        />
        <StaticBlockText
          html="<p>A heading</p>"
          emptyLabel="Heading 1"
          contentLabel="Block content"
          blockType="heading1"
          onActivate={() => {}}
        />
        <StaticBlockText
          html=""
          placeholder="Heading 2"
          emptyLabel="Heading 2"
          contentLabel="Block content"
          blockType="heading2"
          onActivate={() => {}}
        />
      </MemoryRouter>,
    );
    await expectNoA11yViolations(container);
  });

  it("block text with a live editor: paragraph and heading", async () => {
    const noop = () => {};
    const handlers = {
      onChange: noop,
      onEnter: noop,
      onBackspaceEmpty: noop,
      onArrowUp: noop,
      onArrowDown: noop,
      onSlashStateChange: noop,
      onSlashKeyDown: () => false,
    };
    const { container } = render(
      <MemoryRouter>
        <ToastProvider>
          <EditorFocusProvider>
            <BlockTextEditor blockId="b1" html="<p>Plain text</p>" {...handlers} />
            <BlockTextEditor
              blockId="b2"
              html="<p>A heading</p>"
              blockType="heading1"
              {...handlers}
            />
          </EditorFocusProvider>
        </ToastProvider>
      </MemoryRouter>,
    );
    await expectNoA11yViolations(container);
  });

  it("find bar with matches", async () => {
    useFindStore.setState({
      isOpen: true,
      query: "cat",
      matches: [{ blockId: "b1", start: 0, end: 3, occurrence: 0 }],
    });
    const { container } = render(
      <ToastProvider>
        <EditorFocusProvider>
          <FindBar />
        </EditorFocusProvider>
      </ToastProvider>,
    );
    await expectNoA11yViolations(container);
  });
});
