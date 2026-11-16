import ts from "typescript";
import { describe, expect, it } from "vitest";

import allowlist from "./hardcoded-allowlist.json";
import { en } from "./en";

/**
 * Guard against English text that never goes through `t()`.
 *
 * The scanner parses every source file with the TypeScript compiler API (a regex over source text
 * cannot tell a JSX text node from a string in a comment or a type) and reports user-facing
 * literals. `hardcoded-allowlist.json` is a ratchet: it maps a file to the number of offenders it
 * is still allowed to have, and a file may never go above its number. The goal is an empty list.
 */

interface Offender {
  line: number;
  kind: string;
  text: string;
}

const HAS_LETTER = /\p{L}/u;
const BRAND = /\bLoom\b/g;

/** JSX attributes whose value a person reads or hears. */
const TEXT_ATTRIBUTES = new Set([
  "aria-label",
  "aria-description",
  "aria-placeholder",
  "aria-roledescription",
  "placeholder",
  "title",
  "alt",
  "label",
  "description",
  "confirmLabel",
  "cancelLabel",
]);

/** Object properties that hold a visible label (menus, toolbars, option lists, ARIA props). */
const LABEL_PROPERTIES = new Set(["label", "placeholder", "ariaLabel", "aria-label"]);

/**
 * A constant named like UI copy (`PLACEHOLDERS`, `ACTION_LABELS`) is checked as a whole: every
 * string inside it counts. This is a naming heuristic, so name such tables accordingly.
 */
const COPY_TABLE_NAME = /(PLACEHOLDER|LABEL|TITLE|MESSAGE|HINT|CAPTION)S?$/i;

/** A parameter or destructured prop that defaults to words, such as `confirmLabel = "Confirm"`. */
const DEFAULTED_TEXT_NAME = /(Label|Title|Placeholder|Description)$/;

/**
 * Literals that are correct in every language. Anything else must go through `t()`.
 * - Key caps: written the same way on every keyboard.
 * - Language names: each is shown in its own language so a person can find theirs.
 * - A formula sample for the LaTeX placeholder is notation, not prose.
 */
const ALLOWED_LITERALS = new Set(["⌘K", "esc", "Esc", "English", "العربية", "E = mc^2"]);

const EN_KEYS = new Set<string>(Object.keys(en));

/** Typed here because an empty JSON file is inferred as `{}`. */
const ALLOWANCES: Record<string, number> = allowlist;

/** Product name and sample web addresses are not translated; file names and code are skipped by path. */
function isUserFacing(text: string): boolean {
  const trimmed = text.trim();
  if (ALLOWED_LITERALS.has(trimmed) || /^https?:\/\//.test(trimmed)) return false;
  return HAS_LETTER.test(trimmed.replace(BRAND, ""));
}

type Literal = ts.StringLiteral | ts.NoSubstitutionTemplateLiteral | ts.TemplateExpression;

function isLiteral(node: ts.Node | undefined): node is Literal {
  return (
    !!node &&
    (ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateExpression(node))
  );
}

/** The fixed parts of a literal: `${n} items` is checked as " items". */
function staticText(node: Literal): string {
  if (ts.isTemplateExpression(node)) {
    return [node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join(" ");
  }
  return node.text;
}

/** Literals an expression can evaluate to: `a ? "x" : "y"`, `cond && "x"`, `a || "x"`, `"a" + "b"`. */
function literalLeaves(node: ts.Expression | undefined): Literal[] {
  if (!node) return [];
  if (isLiteral(node)) return [node];
  if (ts.isParenthesizedExpression(node)) return literalLeaves(node.expression);
  if (ts.isConditionalExpression(node)) {
    return [...literalLeaves(node.whenTrue), ...literalLeaves(node.whenFalse)];
  }
  if (ts.isBinaryExpression(node)) {
    const operator = node.operatorToken.kind;
    if (
      operator === ts.SyntaxKind.AmpersandAmpersandToken ||
      operator === ts.SyntaxKind.BarBarToken ||
      operator === ts.SyntaxKind.QuestionQuestionToken ||
      operator === ts.SyntaxKind.PlusToken
    ) {
      return [...literalLeaves(node.left), ...literalLeaves(node.right)];
    }
  }
  return [];
}

/** Literals a property can hold, minus message keys: `label: "history.addBlock"` goes through `t()`. */
function messageLiterals(node: ts.Expression | undefined): Literal[] {
  return literalLeaves(node).filter(
    (literal) => !(ts.isStringLiteral(literal) && EN_KEYS.has(literal.text)),
  );
}

function scanSource(fileName: string, source: string): Offender[] {
  const kind = fileName.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, kind);
  const found: Offender[] = [];

  const report = (node: ts.Node, label: string, text: string) => {
    const { line } = file.getLineAndCharacterOfPosition(node.getStart(file));
    found.push({ line: line + 1, kind: label, text: text.trim().replace(/\s+/g, " ") });
  };

  const check = (node: ts.Node, label: string, literals: Literal[]) => {
    for (const literal of literals) {
      const text = staticText(literal);
      if (isUserFacing(text)) report(node, label, text);
    }
  };

  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) {
      if (isUserFacing(node.text)) report(node, "JSX text", node.text);
    } else if (
      ts.isJsxExpression(node) &&
      (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))
    ) {
      check(node, "JSX child", literalLeaves(node.expression));
    } else if (ts.isJsxAttribute(node)) {
      const name = node.name.getText(file);
      if (TEXT_ATTRIBUTES.has(name) && node.initializer) {
        const value = node.initializer;
        const literals = ts.isJsxExpression(value) ? literalLeaves(value.expression) : [value];
        check(node, name, literals.filter(isLiteral));
      }
    } else if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "toast"
    ) {
      check(node, "toast", literalLeaves(node.arguments[0] as ts.Expression | undefined));
    } else if (
      (ts.isBindingElement(node) || ts.isParameter(node)) &&
      ts.isIdentifier(node.name) &&
      DEFAULTED_TEXT_NAME.test(node.name.text) &&
      isLiteral(node.initializer)
    ) {
      check(node, `${node.name.text} =`, [node.initializer]);
    } else if (
      ts.isPropertyAssignment(node) &&
      (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)) &&
      LABEL_PROPERTIES.has(node.name.text)
    ) {
      check(node, `${node.name.text}:`, messageLiterals(node.initializer));
    } else if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      COPY_TABLE_NAME.test(node.name.text) &&
      node.initializer &&
      (ts.isObjectLiteralExpression(node.initializer) ||
        ts.isArrayLiteralExpression(node.initializer))
    ) {
      const table = node.name.text;
      const visitCopy = (inner: ts.Node) => {
        if (isLiteral(inner as ts.Expression))
          check(inner, `${table}:`, messageLiterals(inner as ts.Expression));
        else ts.forEachChild(inner, visitCopy);
      };
      ts.forEachChild(node.initializer, visitCopy);
    }
    ts.forEachChild(node, visit);
  };

  visit(file);
  return found;
}

/**
 * Not scanned, and why: tests and fixtures hold sample data; `i18n/` is the dictionaries; `api/` is
 * the mock backend, whose seed pages and templates are stored content that people edit, not chrome.
 */
function isScanned(path: string): boolean {
  return (
    /\.tsx?$/.test(path) &&
    !/\.(test|d)\.tsx?$/.test(path) &&
    !path.startsWith("/src/test/") &&
    !path.startsWith("/src/i18n/") &&
    !path.startsWith("/src/api/")
  );
}

/** Files whose offender count is above what the ratchet allows. */
function overAllowance(
  counts: Record<string, number>,
  allowed: Record<string, number>,
): { file: string; count: number; allowed: number }[] {
  return Object.entries(counts)
    .filter(([file, count]) => count > (allowed[file] ?? 0))
    .map(([file, count]) => ({ file, count, allowed: allowed[file] ?? 0 }));
}

describe("scanSource", () => {
  const scan = (source: string, name = "/src/Sample.tsx") => scanSource(name, source);

  it("flags JSX text and text-bearing attributes", () => {
    const found = scan(`
      export function A() {
        return <button aria-label="Close" title={\`Delete \${name}\`} placeholder={"Search"}>Save</button>;
      }
    `);
    expect(found.map((f) => `${f.kind}: ${f.text}`)).toEqual([
      "aria-label: Close",
      "title: Delete",
      "placeholder: Search",
      "JSX text: Save",
    ]);
  });

  it("flags literals that an expression can evaluate to", () => {
    const found = scan(`
      export const A = () => <p>{saving ? "Saving…" : "Saved"}{error && "Failed"}{name || "Untitled"}</p>;
    `);
    expect(found.map((f) => f.text)).toEqual(["Saving…", "Saved", "Failed", "Untitled"]);
  });

  it("flags literals joined with +", () => {
    const found = scan(`
      export const A = () => <Empty description={"Save a page " + "as a template."} />;
    `);
    expect(found.map((f) => f.text)).toEqual(["Save a page", "as a template."]);
  });

  it("flags default values that are words", () => {
    const found = scan(`
      export function Dialog({ confirmLabel = "Confirm", variant = "default" }: Props) {}
    `);
    expect(found.map((f) => `${f.kind} ${f.text}`)).toEqual(["confirmLabel = Confirm"]);
  });

  it("flags toast messages and visible label properties, in plain .ts files too", () => {
    const found = scan(
      `
      toast("Saved", "default");
      toast(\`Deleted \${title}\`, "error");
      const items = [{ label: "Bold" }, { label: "history.undo" }];
    `,
      "/src/hooks/useThing.ts",
    );
    expect(found.map((f) => `${f.kind} ${f.text}`)).toEqual([
      "toast Saved",
      "toast Deleted",
      "label: Bold",
    ]);
  });

  it("flags ARIA properties with a fallback, and tables of copy named like one", () => {
    const found = scan(
      `
      const attributes = { "aria-label": placeholder ?? "Block content" };
      const PLACEHOLDERS = { paragraph: "Type something", heading1: "blockType.heading1" };
      const CLASS_NAMES = { paragraph: "text-sm" };
    `,
      "/src/features/editor/Sample.ts",
    );
    expect(found.map((f) => `${f.kind} ${f.text}`)).toEqual([
      "aria-label: Block content",
      "PLACEHOLDERS: Type something",
    ]);
  });

  it("ignores text that goes through t() and text that is not words", () => {
    expect(
      scan(`
        export function A() {
          return (
            <nav aria-label={t("nav.navigation")}>
              <span>{t("nav.tags")}</span>
              <span>{count}</span>
              <kbd>⌘</kbd> · <span>{a} / {b}</span>
            </nav>
          );
        }
      `),
    ).toEqual([]);
  });

  it("allows the product name, sample web addresses and the documented literals", () => {
    expect(
      scan(`
        export function A() {
          return (
            <header title="Loom">
              <input placeholder="https://example.com/image.png" />
              <kbd>esc</kbd>
              <h1>{t("recovery.title")} · Loom</h1>
            </header>
          );
        }
      `),
    ).toEqual([]);
  });

  it("does not look inside comments or type positions", () => {
    expect(
      scan(`
        // Click to continue writing
        type Variant = "Click to continue";
        export const A = () => <p>{/* Click here */}</p>;
      `),
    ).toEqual([]);
  });

  it("reports the line of the offender", () => {
    const [found] = scan(`export const A = () => (\n  <p>\n    Hello there\n  </p>\n);`);
    expect(found?.line).toBe(3);
  });
});

describe("overAllowance", () => {
  it("passes when no file exceeds its allowance", () => {
    expect(overAllowance({ "/src/a.tsx": 2 }, { "/src/a.tsx": 2 })).toEqual([]);
    expect(overAllowance({ "/src/a.tsx": 1 }, { "/src/a.tsx": 2 })).toEqual([]);
  });

  it("fails when a count goes up, and for any file that is not on the list", () => {
    expect(overAllowance({ "/src/a.tsx": 3 }, { "/src/a.tsx": 2 })).toEqual([
      { file: "/src/a.tsx", count: 3, allowed: 2 },
    ]);
    expect(overAllowance({ "/src/b.tsx": 1 }, {})).toEqual([
      { file: "/src/b.tsx", count: 1, allowed: 0 },
    ]);
  });
});

describe("source files", () => {
  const files = import.meta.glob<string>("/src/**/*.{ts,tsx}", {
    query: "?raw",
    import: "default",
    eager: true,
  });

  it("scans the app code, not the tests", () => {
    const scanned = Object.keys(files).filter(isScanned);
    expect(scanned).toContain("/src/layouts/AppShell.tsx");
    expect(scanned).not.toContain("/src/i18n/hardcodedStrings.test.ts");
    expect(scanned.some((path) => path.startsWith("/src/api/"))).toBe(false);
  });

  it("have no more hard-coded UI text than hardcoded-allowlist.json allows", () => {
    const offenders: Record<string, Offender[]> = {};
    for (const [path, source] of Object.entries(files)) {
      if (!isScanned(path)) continue;
      const found = scanSource(path, source);
      if (found.length > 0) offenders[path] = found;
    }

    const counts = Object.fromEntries(
      Object.entries(offenders).map(([path, found]) => [path, found.length]),
    );
    const over = overAllowance(counts, ALLOWANCES);
    const report = over
      .flatMap(({ file, count, allowed }) => [
        `${file}: ${count} hard-coded strings (allowed ${allowed})`,
        ...(offenders[file] ?? []).map((o) => `  line ${o.line} ${o.kind} → ${o.text}`),
      ])
      .join("\n");
    expect(over, `Move these into src/i18n/en.ts and ar.ts and use t():\n${report}`).toEqual(
      [],
    );

    for (const [file, allowed] of Object.entries(ALLOWANCES)) {
      const count = counts[file] ?? 0;
      if (count < allowed) {
        console.info(`hardcoded-allowlist.json: lower "${file}" from ${allowed} to ${count}.`);
      }
    }
  });
});
