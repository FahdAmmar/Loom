import {
  ChevronRight,
  Code2,
  Database,
  FileSymlink,
  Heading1,
  Heading2,
  Heading3,
  ImageIcon,
  KanbanSquare,
  List,
  ListChecks,
  ListOrdered,
  ListTree,
  Megaphone,
  Minus,
  Paperclip,
  PlaySquare,
  Quote,
  Sigma,
  Table as TableIcon,
  Type,
} from "lucide-react";
import type { ComponentType } from "react";

import type { MessageKey } from "@/i18n";
import type { Block, BlockType } from "@/types/entities";

/** Looks up a dictionary entry; the starter content of a block is written in the interface language. */
export type Translate = (key: MessageKey) => string;

export interface SlashCommandDef {
  type: BlockType;
  /** Dictionary key of the name shown in the menu; `keywords` stay English so `/h1` works in any language. */
  labelKey: MessageKey;
  keywords: string[];
  icon: ComponentType<{ className?: string }>;
  emptyContent: (t: Translate) => Block["content"];
}

export const SLASH_COMMANDS: SlashCommandDef[] = [
  {
    type: "paragraph",
    labelKey: "blockType.paragraph",
    keywords: ["text", "paragraph"],
    icon: Type,
    emptyContent: () => ({ html: "" }),
  },
  {
    type: "heading1",
    labelKey: "blockType.heading1",
    keywords: ["h1", "heading", "title"],
    icon: Heading1,
    emptyContent: () => ({ html: "" }),
  },
  {
    type: "heading2",
    labelKey: "blockType.heading2",
    keywords: ["h2", "heading", "subtitle"],
    icon: Heading2,
    emptyContent: () => ({ html: "" }),
  },
  {
    type: "heading3",
    labelKey: "blockType.heading3",
    keywords: ["h3", "heading"],
    icon: Heading3,
    emptyContent: () => ({ html: "" }),
  },
  {
    type: "bulletList",
    labelKey: "blockType.bulletList",
    keywords: ["bullet", "list", "ul"],
    icon: List,
    emptyContent: () => ({ html: "" }),
  },
  {
    type: "numberedList",
    labelKey: "blockType.numberedList",
    keywords: ["numbered", "ordered", "ol"],
    icon: ListOrdered,
    emptyContent: () => ({ html: "" }),
  },
  {
    type: "checklist",
    labelKey: "blockType.checklist",
    keywords: ["todo", "checkbox", "task"],
    icon: ListChecks,
    emptyContent: () => ({ html: "", checked: false }),
  },
  {
    type: "quote",
    labelKey: "blockType.quote",
    keywords: ["quote", "blockquote"],
    icon: Quote,
    emptyContent: () => ({ html: "" }),
  },
  {
    type: "callout",
    labelKey: "blockType.callout",
    keywords: ["callout", "note", "tip"],
    icon: Megaphone,
    emptyContent: () => ({ html: "" }),
  },
  {
    type: "code",
    labelKey: "blockType.code",
    keywords: ["code", "snippet"],
    icon: Code2,
    emptyContent: () => ({ code: "", language: "" }),
  },
  {
    type: "toggle",
    labelKey: "blockType.toggle",
    keywords: ["toggle", "collapse", "expand"],
    icon: ChevronRight,
    emptyContent: () => ({ html: "" }),
  },
  {
    type: "divider",
    labelKey: "blockType.divider",
    keywords: ["divider", "hr", "separator", "line"],
    icon: Minus,
    emptyContent: () => ({}),
  },
  {
    type: "image",
    labelKey: "blockType.image",
    keywords: ["image", "picture", "img"],
    icon: ImageIcon,
    emptyContent: () => ({ url: "" }),
  },
  {
    type: "file",
    labelKey: "blockType.file",
    keywords: ["file", "attachment", "upload", "pdf", "document"],
    icon: Paperclip,
    emptyContent: () => ({ url: "" }),
  },
  {
    type: "table",
    labelKey: "blockType.table",
    keywords: ["table", "grid"],
    icon: TableIcon,
    emptyContent: () => ({
      rows: [
        ["", ""],
        ["", ""],
      ],
    }),
  },
  {
    type: "board",
    labelKey: "blockType.board",
    keywords: ["board", "kanban", "todo", "tasks"],
    icon: KanbanSquare,
    emptyContent: (t) => ({
      columns: [
        { id: `col-${crypto.randomUUID()}`, title: t("board.todo"), color: "gold", cards: [] },
        {
          id: `col-${crypto.randomUUID()}`,
          title: t("board.doing"),
          color: "violet",
          cards: [],
        },
        {
          id: `col-${crypto.randomUUID()}`,
          title: t("board.done"),
          color: "mint",
          icon: "✅",
          cards: [],
        },
      ],
    }),
  },
  {
    type: "embed",
    labelKey: "blockType.embed",
    keywords: ["youtube", "video", "embed"],
    icon: PlaySquare,
    emptyContent: () => ({ url: "" }),
  },
  {
    type: "math",
    labelKey: "blockType.math",
    keywords: ["math", "equation", "latex", "formula", "katex"],
    icon: Sigma,
    emptyContent: () => ({ latex: "" }),
  },
  {
    type: "toc",
    labelKey: "blockType.toc",
    keywords: ["toc", "contents", "outline", "index"],
    icon: ListTree,
    // Nothing is stored: the list is derived from the page's headings on every render.
    emptyContent: () => ({}),
  },
  {
    type: "pageEmbed",
    labelKey: "blockType.pageEmbed",
    keywords: ["embed", "page", "transclude", "include"],
    icon: FileSymlink,
    // The page is chosen inside the block, so a new one starts with none.
    emptyContent: () => ({}),
  },
  {
    type: "database",
    labelKey: "blockType.database",
    keywords: ["database", "table view", "subpages", "collection"],
    icon: Database,
    emptyContent: () => ({}),
  },
];
