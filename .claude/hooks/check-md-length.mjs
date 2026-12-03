// Keeps every Markdown file in the project at 200 lines or fewer (.claude/rules/md-size.md).
// Hook mode (PostToolUse Edit|Write): reads the tool call from stdin; exit 2 reports to Claude.
// Manual mode: `node .claude/hooks/check-md-length.mjs --all` scans the whole project.
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";

import { projectRoot, readHookInput, relativeToRoot } from "./_lib.mjs";

const LIMIT = 200;
// Our own skills are governed. Every other folder in .claude/skills/ is third-party and exempt.
const OWN_SKILLS = new Set([
  "e2e",
  "feature",
  "fix-issue",
  "plan-feature",
  "review",
  "ui-review",
  "verify",
]);
const SKIPPED_DIRS = new Set([
  "node_modules",
  "dist",
  "test-results",
  "playwright-report",
  ".git",
  ".kilo",
]);

function isGoverned(rel) {
  if (!rel.endsWith(".md") || rel.startsWith("..")) return false;
  const parts = rel.split("/");
  if (parts.some((part) => SKIPPED_DIRS.has(part))) return false;
  if (parts[0] === ".claude" && parts[1] === "skills") return OWN_SKILLS.has(parts[2] ?? "");
  return true;
}

function lineCount(rel) {
  const text = readFileSync(path.join(projectRoot, rel), "utf8");
  return text === "" ? 0 : text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
}

function* walk(dir) {
  for (const entry of readdirSync(path.join(projectRoot, dir), { withFileTypes: true })) {
    const rel = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRS.has(entry.name)) yield* walk(rel);
    } else yield rel;
  }
}

function overLimit(rel) {
  if (!isGoverned(rel) || !existsSync(path.join(projectRoot, rel))) return null;
  const lines = lineCount(rel);
  return lines > LIMIT
    ? `${rel} has ${lines} lines (limit ${LIMIT}). Split it by topic: see .claude/rules/md-size.md`
    : null;
}

if (process.argv.includes("--all")) {
  const problems = [...walk("")].map(overLimit).filter(Boolean);
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log(`All governed Markdown files are within ${LIMIT} lines.`);
  process.exit(0);
}

const filePath = readHookInput().tool_input?.file_path;
const problem = filePath ? overLimit(relativeToRoot(filePath)) : null;
if (problem) {
  console.error(problem); // the edit already happened; exit 2 sends this message back to Claude
  process.exit(2);
}
process.exit(0);
