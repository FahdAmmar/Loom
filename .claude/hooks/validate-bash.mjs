// PreToolUse (Bash): blocks a short list of clearly destructive or unsafe commands.
// Deliberately narrow: false positives teach people to distrust a hook, so only patterns
// with no legitimate day-to-day use are blocked.
import { readHookInput } from "./_lib.mjs";

const command = String(readHookInput().tool_input?.command ?? "");

const RULES = [
  [
    /\brm\s+-[a-z]*r[a-z]*f?[a-z]*\s+(\/|~|\.\.?|\*)(\s|$)/i,
    "rm -rf on a broad path. Target a specific file or folder instead",
  ],
  [
    /\bgit\s+push\b.*(\s--force(?!-with-lease)\b|\s-f\b)/,
    "force push. Use --force-with-lease if you are sure",
  ],
  [
    /\bgit\s+reset\s+--hard\b/,
    "git reset --hard discards uncommitted work. Confirm with the user first",
  ],
  [
    /\bgit\s+clean\s+-[a-z]*f[a-z]*x|\bgit\s+clean\s+-[a-z]*x[a-z]*f/,
    "git clean -fdx removes untracked AND ignored files (node_modules included). Confirm first",
  ],
  [
    /\b(curl|wget)\b[^|;&]*\|\s*(sudo\s+)?(ba|z)?sh\b/,
    "piping a download into a shell. Download, read, then run it",
  ],
  [
    /\bnpm\s+audit\s+fix\b.*--force/,
    "npm audit fix --force applies breaking upgrades. Review each advisory instead",
  ],
  [/\bnpm\s+publish\b/, "Loom is a private app; nothing here is published to npm"],
];

for (const [pattern, reason] of RULES) {
  if (pattern.test(command)) {
    console.error(`Blocked: ${reason}`);
    process.exit(2);
  }
}
process.exit(0);
