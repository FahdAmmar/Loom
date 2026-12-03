---
paths:
  - ".claude/features/**"
---

# Product vision: Notion and Obsidian in one local-first app

Loom takes the structure of **Notion** (everything is a block; pages hold databases with several views) and the thinking tools of **Obsidian** (everything links; your notes stay yours, offline, as Markdown). Each feature spec names its side: `source: notion | obsidian | both`.

Status is not kept here. Before specifying anything, check what already exists: `README.md` (Roadmap, Known Limitations), `docs/CHANGELOG.md`, `src/features/*/README.md`, and `.claude/features/` for what is already specced.

## Reference areas

**Notion side**

- Block editor: slash menu, drag handles, turn-into, toggles, callouts, columns, synced blocks, embeds, equations, code.
- Databases: property types (select, multi-select, date, number, checkbox, URL, relation, rollup, formula), views (table, board, list, calendar, gallery, timeline), filter, sort and group, per-view settings, row templates.
- Pages: hierarchy, favorites, icons and covers, page properties, trash, version history, duplicates, templates.
- Workspace: sidebar tree, quick find, import and export, web clipper.

**Obsidian side**

- Linking: `[[wikilinks]]`, aliases, links to a heading or a block, backlinks, unlinked mentions, outgoing links, embedding another note (`![[note]]`), links updated on rename.
- Graph: global graph, filters, groups and colors. No per-page local graph: it was built and removed on purpose (hard to read in a small panel).
- Thinking tools: daily notes, nested tags, properties (frontmatter), outline, search operators, Canvas (an infinite board of notes), footnotes, callouts, Mermaid, math.
- Workflow: command palette, quick switcher, tabs, split and stacked panes, custom hotkeys, themes and CSS snippets, plain Markdown files.

## Out of scope for now (needs a server)

Sync, Publish and share links, real-time collaboration, comments between people, server-side AI, push reminders. See `.claude/rules/frontend-only.md`.

## Choosing what to spec next

- Prefer features where the two sides reinforce each other (for example, database properties that are also page properties and show up in the graph) over a copy of one side.
- Prefer a small, complete feature to a half-built large one. Split a large feature into parts that each ship on their own.
- Everything must work offline, on a phone, in Arabic (RTL) and in dark mode.
