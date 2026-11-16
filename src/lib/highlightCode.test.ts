import { describe, expect, it } from "vitest";

import {
  CODE_LANGUAGE_OPTIONS,
  CODE_LANGUAGES,
  highlightCode,
  resolveCodeLanguage,
  type CodeLanguage,
} from "@/lib/highlightCode";

describe("resolveCodeLanguage", () => {
  it("maps aliases and ignores case", () => {
    expect(resolveCodeLanguage("TS")).toBe("typescript");
    expect(resolveCodeLanguage("html")).toBe("xml");
  });

  it.each([
    ["cs", "csharp"],
    ["C#", "csharp"],
    ["golang", "go"],
    ["rs", "rust"],
    ["yml", "yaml"],
    ["ps1", "powershell"],
    ["docker", "dockerfile"],
    ["kt", "kotlin"],
    ["rb", "ruby"],
    ["c++", "cpp"],
  ])("resolves the alias %s to %s", (alias, expected) => {
    expect(resolveCodeLanguage(alias)).toBe(expected);
  });

  it("returns null for unknown or empty names", () => {
    expect(resolveCodeLanguage("cobol")).toBeNull();
    expect(resolveCodeLanguage(undefined)).toBeNull();
  });
});

describe("highlightCode", () => {
  it("wraps tokens in hljs spans", async () => {
    const html = await highlightCode("const a = 1;", "javascript");
    expect(html).toContain('<span class="hljs-keyword">const</span>');
  });

  it("escapes markup so source can never become HTML", async () => {
    const html = await highlightCode('const s = "<img onerror=x>";', "javascript");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });

  it("returns null for plain text and empty code", async () => {
    expect(await highlightCode("hello", undefined)).toBeNull();
    expect(await highlightCode("", "javascript")).toBeNull();
  });
});

describe("every language in the picker", () => {
  // One line of real code each: a typo in an import path or a language with no grammar fails here.
  const SAMPLES: Record<CodeLanguage, string> = {
    javascript: "const a = 1;",
    typescript: "interface A { b: string }",
    json: '{ "a": 1 }',
    xml: "<div class='a'></div>",
    css: "a { color: red; }",
    python: "def run(): return 1",
    bash: "echo $HOME",
    sql: "SELECT id FROM users;",
    markdown: "# Title",
    java: "public class A { void run() {} }",
    csharp: "public class A { void Run() {} }",
    cpp: "#include <iostream>\nint main() { return 0; }",
    go: "func main() { return }",
    rust: "fn main() { let x = 1; }",
    php: "<?php echo 1; ?>",
    yaml: "key: value",
    diff: "- old\n+ new",
    dockerfile: "FROM node:24",
    kotlin: "fun main() { val x = 1 }",
    swift: "let x = 1\nfunc run() {}",
    ruby: "def run\n  1\nend",
    powershell: "Get-Process | Select-Object Name",
    ini: "[section]\nkey = value",
  };

  it("has a sample for every language", () => {
    expect(Object.keys(SAMPLES).sort()).toEqual(Object.keys(CODE_LANGUAGES).sort());
  });

  it.each(Object.entries(SAMPLES))("highlights %s", async (language, code) => {
    const html = await highlightCode(code, language);
    expect(html).toContain('<span class="hljs-');
  });

  it("lists each language once, by a readable name, in alphabetical order", () => {
    const labels = CODE_LANGUAGE_OPTIONS.map((option) => option.label);
    expect(new Set(CODE_LANGUAGE_OPTIONS.map((option) => option.value)).size).toBe(
      Object.keys(CODE_LANGUAGES).length,
    );
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b, "en")));
    expect(labels).toContain("C#");
    expect(labels).toContain("JavaScript");
  });
});
