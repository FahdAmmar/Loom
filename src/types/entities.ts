/**
 * Persisted domain entities. Backlinks and graph nodes/edges are
 * deliberately absent here — they are derived views computed from
 * Page + Link at read time, not stored tables. See api/links.ts
 * (BacklinkResult) and features/graph/computeGraphLayout.ts.
 */

export interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  createdAt: string;
}

export interface Workspace {
  id: string;
  name: string;
  ownerId: User["id"];
  icon?: string;
  createdAt: string;
}

export interface Page {
  id: string;
  workspaceId: Workspace["id"];
  parentId: Page["id"] | null;
  title: string;
  icon?: string;
  /** Key of a built-in cover preset (see `lib/covers.ts`), never an image payload. */
  cover?: string;
  isFavorite: boolean;
  /** Other names the page answers to in search, `[[` suggestions and unlinked
   * mentions. Optional, so pages saved before aliases existed need no migration. */
  aliases?: string[];
  /** Set only on auto-created daily notes, as a "YYYY-MM-DD" local-date key.
   * A regular page created by hand never has this. */
  dailyNoteDate?: string;
  /** Set when the page is moved to the trash. A trashed page keeps its row
   * (and its subtree) so it can be restored; pages past the retention
   * window are purged on startup. See `api/pages.ts` and `initDb()`. */
  deletedAt?: string;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export type BlockType =
  | "paragraph"
  | "heading1"
  | "heading2"
  | "heading3"
  | "bulletList"
  | "numberedList"
  | "checklist"
  | "quote"
  | "code"
  | "callout"
  | "toggle"
  | "divider"
  | "image"
  | "table"
  | "board"
  | "file"
  | "embed"
  | "math"
  | "toc"
  | "database"
  | "pageEmbed";

export interface Block {
  id: string;
  pageId: Page["id"];
  parentBlockId: Block["id"] | null;
  type: BlockType;
  /** Shape depends on `type`; kept loose on purpose at this layer. */
  content: Record<string, unknown>;
  order: number;
}

/**
 * Content shape for a "board" block — a small Kanban view nested inside a
 * page, e.g. `content: { columns: BoardColumn[] }`. Not a persisted entity
 * of its own (no separate table): the whole board lives in one block's
 * `content`, the same way a "table" block's rows do.
 */
export interface BoardCard {
  id: string;
  title: string;
  /** A single emoji shown before the title, e.g. "🚀". Optional. */
  icon?: string;
}

export interface BoardColumn {
  id: string;
  title: string;
  color: "gold" | "violet" | "mint";
  /** A single emoji shown before the column title, e.g. "✅". Optional. */
  icon?: string;
  cards: BoardCard[];
}

export interface Tag {
  id: string;
  workspaceId: Workspace["id"];
  name: string;
  color: string;
}

/** Implicit many-to-many join between Page and Tag. */
export interface PageTag {
  pageId: Page["id"];
  tagId: Tag["id"];
}

export type PagePropertyType =
  "text" | "number" | "date" | "select" | "multiSelect" | "url" | "relation" | "checkbox";

export interface PageProperty {
  id: string;
  pageId: Page["id"];
  key: string;
  type: PagePropertyType;
  /** A `multiSelect` holds the chosen options as a list and a `relation` the ids of the pages it points at; an empty choice is stored as `null`, never `[]`. */
  value: string | number | boolean | string[] | null;
  /** Choices for a `select` or `multiSelect` property. Unset → the shared preset list (see `lib/properties.ts`), which is what every select property had before options existed. */
  options?: string[];
}

/**
 * A directed [[wikilink]] edge. Backlinks for a page are computed by
 * filtering this table on `targetPageId` — never stored twice.
 */
export interface Link {
  id: string;
  sourcePageId: Page["id"];
  targetPageId: Page["id"];
  sourceBlockId?: Block["id"];
  /** Set instead of `sourceBlockId` when the edge comes from a `relation` property of the source page. */
  sourcePropertyId?: PageProperty["id"];
}

/**
 * A block captured into a template — mirrors the subset of `Block` a
 * template needs (no `id`/`pageId`/`parentBlockId`, which only make sense
 * once instantiated onto a real page) plus its own nested children, so a
 * toggle's contents survive being saved into a template. See
 * `api/templates.ts` for how this tree is built and re-instantiated.
 */
export interface TemplateBlock {
  type: Block["type"];
  content: Block["content"];
  order: number;
  children: TemplateBlock[];
}

export interface Template {
  id: string;
  workspaceId: Workspace["id"];
  name: string;
  icon?: string;
  /** Top-level blocks only — each one's `children` carries its nested tree. */
  blocks: TemplateBlock[];
}

export interface PageVersion {
  id: string;
  pageId: Page["id"];
  createdAt: string;
  /** Why this checkpoint was taken — restoreVersion sets one automatically
   * on the safety snapshot it saves before overwriting anything. */
  label?: string;
  /** A full, independent snapshot of every block the page had at save
   * time — never a live reference to the actual Block records (see
   * `structuredClone` in `api/pageVersions.ts`). */
  blocks: Block[];
}
