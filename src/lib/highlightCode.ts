import type { LanguageFn } from "highlight.js";

/** Languages offered in the code block picker. Each loads on demand. */
export const CODE_LANGUAGES = {
  javascript: () => import("highlight.js/lib/languages/javascript"),
  typescript: () => import("highlight.js/lib/languages/typescript"),
  json: () => import("highlight.js/lib/languages/json"),
  xml: () => import("highlight.js/lib/languages/xml"),
  css: () => import("highlight.js/lib/languages/css"),
  python: () => import("highlight.js/lib/languages/python"),
  bash: () => import("highlight.js/lib/languages/bash"),
  sql: () => import("highlight.js/lib/languages/sql"),
  markdown: () => import("highlight.js/lib/languages/markdown"),
  java: () => import("highlight.js/lib/languages/java"),
  csharp: () => import("highlight.js/lib/languages/csharp"),
  cpp: () => import("highlight.js/lib/languages/cpp"),
  go: () => import("highlight.js/lib/languages/go"),
  rust: () => import("highlight.js/lib/languages/rust"),
  php: () => import("highlight.js/lib/languages/php"),
  yaml: () => import("highlight.js/lib/languages/yaml"),
  diff: () => import("highlight.js/lib/languages/diff"),
  dockerfile: () => import("highlight.js/lib/languages/dockerfile"),
  kotlin: () => import("highlight.js/lib/languages/kotlin"),
  swift: () => import("highlight.js/lib/languages/swift"),
  ruby: () => import("highlight.js/lib/languages/ruby"),
  powershell: () => import("highlight.js/lib/languages/powershell"),
  ini: () => import("highlight.js/lib/languages/ini"),
} satisfies Record<string, () => Promise<{ default: LanguageFn }>>;

export type CodeLanguage = keyof typeof CODE_LANGUAGES;

const ALIASES: Record<string, CodeLanguage> = {
  js: "javascript",
  jsx: "javascript",
  ts: "typescript",
  tsx: "typescript",
  html: "xml",
  sh: "bash",
  shell: "bash",
  py: "python",
  md: "markdown",
  cs: "csharp",
  "c#": "csharp",
  c: "cpp",
  "c++": "cpp",
  golang: "go",
  rs: "rust",
  yml: "yaml",
  ps1: "powershell",
  docker: "dockerfile",
  kt: "kotlin",
  rb: "ruby",
  toml: "ini",
};

/** Names are proper nouns, so they are not translated. */
const LANGUAGE_NAMES: Record<CodeLanguage, string> = {
  javascript: "JavaScript",
  typescript: "TypeScript",
  json: "JSON",
  xml: "HTML / XML",
  css: "CSS",
  python: "Python",
  bash: "Bash",
  sql: "SQL",
  markdown: "Markdown",
  java: "Java",
  csharp: "C#",
  cpp: "C / C++",
  go: "Go",
  rust: "Rust",
  php: "PHP",
  yaml: "YAML",
  diff: "Diff",
  dockerfile: "Dockerfile",
  kotlin: "Kotlin",
  swift: "Swift",
  ruby: "Ruby",
  powershell: "PowerShell",
  ini: "INI / TOML",
};

/** The picker's options, in alphabetical order of the name shown. */
export const CODE_LANGUAGE_OPTIONS: { value: CodeLanguage; label: string }[] = (
  Object.keys(CODE_LANGUAGES) as CodeLanguage[]
)
  .map((value) => ({ value, label: LANGUAGE_NAMES[value] }))
  .sort((a, b) => a.label.localeCompare(b.label, "en"));

export function resolveCodeLanguage(name: string | undefined): CodeLanguage | null {
  const key = (name ?? "").trim().toLowerCase();
  if (key in CODE_LANGUAGES) return key as CodeLanguage;
  return ALIASES[key] ?? null;
}

const registered = new Set<CodeLanguage>();

/** Returns highlighted HTML (highlight.js escapes the source), or null for plain text. */
export async function highlightCode(
  code: string,
  name: string | undefined,
): Promise<string | null> {
  const language = resolveCodeLanguage(name);
  if (!language || code === "") return null;
  const { default: hljs } = await import("highlight.js/lib/core");
  if (!registered.has(language)) {
    const module = await CODE_LANGUAGES[language]();
    hljs.registerLanguage(language, module.default);
    registered.add(language);
  }
  return hljs.highlight(code, { language, ignoreIllegals: true }).value;
}
