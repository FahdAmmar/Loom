---
paths:
  - "src/lib/html.ts"
  - "src/lib/embeds.ts"
  - "src/lib/youtube.ts"
  - "src/lib/url.ts"
  - "src/api/backup*.ts"
  - "src/api/markdownImport.ts"
  - "src/features/editor/**"
  - "src/features/markdown/**"
  - "vercel.json"
  - "public/_headers"
  - "index.html"
---

# Security for a local-first, frontend-only app

There is no server, account or network API, so the threats are XSS from stored or imported content,
malicious backup files, unsafe embeds and a weak content-security policy.

## Content and HTML

- Treat all stored, pasted and imported HTML or Markdown as untrusted. Pass rich text through
  `sanitizeRichText` (`src/lib/html.ts`) before it is rendered; use `parseHtmlFragment` (inert parse) to inspect it.
- Never use `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML` or `document.write` with unsanitized strings.
  A new rendering path for rich content needs a test in `src/lib/html.test.ts` with a hostile payload
  (`<img onerror>`, `javascript:` URL, `<svg onload>`).
- External links open with `rel="noopener noreferrer"`. Validate URL schemes with `src/lib/url.ts`; allow only
  `http(s)`, `mailto` and in-app links.
- Embeds are limited to what `src/lib/embeds.ts` and `src/lib/youtube.ts` validate (YouTube via
  `youtube-nocookie.com`). Add a provider only with a strict URL parser, a test, and a CSP `frame-src` entry.

## Data in and out

- Backups and imports are parsed with the zod schema in `src/api/backupSchema.ts`. Never trust a parsed shape
  or restore unvalidated JSON. Keep length and count caps on every field, and keep rejecting a backup from a
  newer `EXPORT_FORMAT_VERSION` than the app understands.
- Do not log document content. No analytics, no remote fonts or scripts, no `fetch` to third parties.

## Headers

- The CSP lives in **both** `vercel.json` and `public/_headers`; keep them identical.
  `src/test/securityHeaders.test.ts` asserts the policy. Changing it means updating both files and the test.
- `script-src 'self'` forbids inline scripts. That is why `public/theme-init.js` is a separate file.
  Do not add `unsafe-inline` or `unsafe-eval` to `script-src`, or widen `connect-src` beyond `'self'`.

## Dependencies

- No `postinstall` scripts from new packages. Check `npm audit` before and after adding a dependency;
  do not run `npm audit fix --force`. Use `security-auditor` for any change in this area.
