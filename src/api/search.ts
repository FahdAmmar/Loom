import { mockDb, networkDelay } from "@/api/_mockDb";
import {
  buildSearchIndex,
  querySearchIndex,
  type SearchIndex,
  type SearchResult,
} from "@/lib/searchIndex";

export type { SearchResult };

// Building the index parses every block and feeds it to Fuse, which is far
// more work than answering a query — so it is kept until the data changes
// rather than rebuilt on every keystroke.
let cached: { revision: number; index: SearchIndex } | null = null;

function currentIndex(): SearchIndex {
  const db = mockDb.read();
  const revision = mockDb.revision();
  if (cached?.revision !== revision) {
    cached = {
      revision,
      index: buildSearchIndex({
        pages: Object.values(db.pages),
        blocks: Object.values(db.blocks),
        tags: Object.values(db.tags),
        pageTags: Object.values(db.pageTags),
      }),
    };
  }
  return cached.index;
}

export async function search(query: string): Promise<SearchResult[]> {
  await networkDelay(150);
  return query.trim() ? querySearchIndex(currentIndex(), query) : [];
}
