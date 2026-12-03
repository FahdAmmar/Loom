// Shared helpers for the project hooks. Plain Node, so the hooks run the same on
// Windows, macOS and Linux and need nothing beyond the Node.js the project already requires.
import { readFileSync } from "node:fs";
import path from "node:path";

/** Hook input arrives as one JSON document on stdin. Returns {} when it is empty or invalid. */
export function readHookInput() {
  try {
    return JSON.parse(readFileSync(0, "utf8"));
  } catch {
    return {};
  }
}

export const projectRoot = path.resolve(process.env.CLAUDE_PROJECT_DIR || process.cwd());

/** Path of `file` relative to the project root, with forward slashes. */
export function relativeToRoot(file) {
  return path.relative(projectRoot, path.resolve(projectRoot, file)).split(path.sep).join("/");
}
