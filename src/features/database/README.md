# database

A `database` block renders a live table of the page it lives on's direct
sub-pages — the "child pages become rows" pattern from Notion's linked
databases, without a separately stored schema.

Read the details by topic:

| Topic                                                                     | What it covers                                                                          |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| [Data model and views](docs/data-model.md)                                | Why no shared schema exists, avoiding N+1 reads, and how views are stored in the block. |
| [Board view](docs/board-view.md)                                          | Columns, card placement, sorting and creating choices.                                  |
| [Calendar and gallery views](docs/calendar-and-gallery.md)                | The month grid, date saving and the gallery cards.                                      |
| [Columns, summaries and what is not built](docs/columns-and-summaries.md) | Table summary row, multi-select, URL and relation columns, and open gaps.               |
