// PostToolUse (Edit|Write): formats the file Claude just changed with the project's Prettier.
// Silent on success. Files Prettier ignores or does not know are skipped.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

import { projectRoot, readHookInput } from "./_lib.mjs";

const filePath = readHookInput().tool_input?.file_path;
const cli = path.join(projectRoot, "node_modules", "prettier", "bin", "prettier.cjs");

if (filePath && existsSync(cli) && existsSync(filePath)) {
  spawnSync(
    process.execPath,
    [cli, "--write", "--ignore-unknown", "--log-level", "silent", filePath],
    {
      cwd: projectRoot,
      stdio: "ignore",
    },
  );
}
process.exit(0);
