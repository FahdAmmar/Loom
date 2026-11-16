import { mockDb, networkDelay, type MockDb } from "@/api/_mockDb";
import {
  buildSnippet,
  extractPageLinkIdsFromHtml,
  extractPlainText,
  insertWikilinkForMention,
} from "@/lib/blocks";
import type { Link, Page } from "@/types/entities";

export interface BacklinkResult {
  link: Link;
  sourcePage: Pick<Page, "id" | "title" | "icon">;
}

export interface UnlinkedMentionResult {
  sourcePage: Pick<Page, "id" | "title" | "icon">;
  sourceBlockId: string;
  snippet: string;
}

/** Titles and aliases shorter than this are too generic to search for as plain
 * text — matching e.g. a two-letter page title against every block in the
 * workspace would surface mostly noise. */
const MIN_MENTIONABLE_TITLE_LENGTH = 3;

/** The names of a page that can be written in another page's text: its title and its aliases. */
function pageNames(page: Page): string[] {
  return [page.title, ...(page.aliases ?? [])].map((name) => name.trim()).filter(Boolean);
}

/**
 * Reconciles the Link table for one block: delete-then-recreate is simpler
 * and just as correct as diffing here, since Link ids are ephemeral
 * derived data, not something anything else references by id.
 */
export async function syncBlockLinks(
  sourcePageId: string,
  sourceBlockId: string,
  targetPageIds: string[],
): Promise<void> {
  await networkDelay(80);
  const db = mockDb.read();

  for (const link of Object.values(db.links)) {
    if (link.sourceBlockId === sourceBlockId) delete db.links[link.id];
  }

  const uniqueTargets = [...new Set(targetPageIds)].filter((id) => id !== sourcePageId);
  for (const targetPageId of uniqueTargets) {
    const link: Link = {
      id: `link-${crypto.randomUUID()}`,
      sourcePageId,
      targetPageId,
      sourceBlockId,
    };
    db.links[link.id] = link;
  }

  mockDb.write(db);
}

/**
 * Replaces the edges a relation property draws, in `db` itself (the caller saves it), so the
 * value and its edges are written in one step and never disagree. Like `syncBlockLinks`, it
 * deletes and recreates: edge ids are derived data that nothing else refers to.
 */
export function syncPropertyLinks(
  db: MockDb,
  sourcePageId: string,
  sourcePropertyId: string,
  targetPageIds: readonly string[],
): void {
  removePropertyLinks(db, sourcePropertyId);
  for (const targetPageId of new Set(targetPageIds)) {
    if (targetPageId === sourcePageId) continue; // no self-links
    const link: Link = {
      id: `link-${crypto.randomUUID()}`,
      sourcePageId,
      targetPageId,
      sourcePropertyId,
    };
    db.links[link.id] = link;
  }
}

/** Deletes every edge a property drew (its value was cleared or the property was removed). */
export function removePropertyLinks(db: MockDb, sourcePropertyId: string): void {
  for (const link of Object.values(db.links)) {
    if (link.sourcePropertyId === sourcePropertyId) delete db.links[link.id];
  }
}

/** Pages that link TO this one — computed by filtering Link on targetPageId, never stored separately. */
export async function getBacklinks(pageId: string): Promise<BacklinkResult[]> {
  await networkDelay();
  const db = mockDb.read();
  const results: BacklinkResult[] = [];

  for (const link of Object.values(db.links)) {
    if (link.targetPageId !== pageId) continue;
    const sourcePage = db.pages[link.sourcePageId];
    if (!sourcePage) continue; // orphaned — source page was deleted without cleanup
    if (sourcePage.deletedAt) continue; // trashed pages keep their rows, so they're still here
    results.push({
      link,
      sourcePage: { id: sourcePage.id, title: sourcePage.title, icon: sourcePage.icon },
    });
  }

  return results;
}

/** Every link in the workspace — the Graph View's edge list. A trashed page
 * keeps its Link rows so it can be restored intact, so they're filtered out
 * here rather than deleted at delete time. */
export async function listAllLinks(): Promise<Link[]> {
  await networkDelay();
  const db = mockDb.read();
  return Object.values(db.links).filter(
    (link) =>
      !db.pages[link.sourcePageId]?.deletedAt && !db.pages[link.targetPageId]?.deletedAt,
  );
}

/**
 * Pages that mention this page's title or one of its aliases as plain text without an actual
 * [[link]] to it — one snippet per page, from its first matching block. A
 * page that already links here anywhere is excluded entirely, even if it
 * also happens to mention the title again in plain text elsewhere.
 */
export async function getUnlinkedMentions(pageId: string): Promise<UnlinkedMentionResult[]> {
  await networkDelay();
  const db = mockDb.read();
  const targetPage = db.pages[pageId];
  if (!targetPage) return [];

  const needles = pageNames(targetPage)
    .map((name) => name.toLowerCase())
    .filter((name) => name.length >= MIN_MENTIONABLE_TITLE_LENGTH);
  if (needles.length === 0) return [];

  const alreadyLinkedFrom = new Set(
    Object.values(db.links)
      .filter((link) => link.targetPageId === pageId)
      .map((link) => link.sourcePageId),
  );

  const results: UnlinkedMentionResult[] = [];
  for (const page of Object.values(db.pages)) {
    if (page.id === pageId || alreadyLinkedFrom.has(page.id)) continue;

    const pageBlocks = Object.values(db.blocks)
      .filter((b) => b.pageId === page.id)
      .sort((a, b) => a.order - b.order);

    for (const block of pageBlocks) {
      const text = extractPlainText(block);
      const lowerText = text.toLowerCase();
      const needle = needles.find((name) => lowerText.includes(name));
      if (needle === undefined) continue;
      results.push({
        sourcePage: { id: page.id, title: page.title, icon: page.icon },
        sourceBlockId: block.id,
        snippet: buildSnippet(text, lowerText.indexOf(needle), needle.length),
      });
      break; // one mention per page is enough to surface it
    }
  }

  return results;
}

/** Converts one unlinked mention into a real [[wikilink]] chip and syncs
 * the Link table — the "Link" button in the Unlinked Mentions panel. */
export async function linkifyMention(
  sourceBlockId: string,
  targetPageId: string,
): Promise<void> {
  await networkDelay(90);
  const db = mockDb.read();
  const block = db.blocks[sourceBlockId];
  const targetPage = db.pages[targetPageId];
  if (!block || !targetPage || typeof block.content.html !== "string") return;

  // The title is tried first, then each alias: the panel may have found the mention by an alias.
  let nextHtml: string | null = null;
  for (const name of pageNames(targetPage)) {
    nextHtml = insertWikilinkForMention(
      block.content.html,
      targetPageId,
      targetPage.title,
      name,
    );
    if (nextHtml !== null) break;
  }
  if (nextHtml === null) return; // mention was edited away since the panel loaded

  db.blocks[sourceBlockId] = { ...block, content: { ...block.content, html: nextHtml } };
  mockDb.write(db);

  await syncBlockLinks(block.pageId, sourceBlockId, extractPageLinkIdsFromHtml(nextHtml));
}
