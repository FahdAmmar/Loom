#!/bin/bash
# Warns when a project-authored markdown file passes the 200-line limit.
# Hook mode (PostToolUse Edit|Write): reads the tool call JSON on stdin.
# Manual mode: `check-md-length.sh --all` scans every governed file.
# Vendored skills and documentation (README, docs/) are deliberately not governed.

LIMIT=200
ROOT="${CLAUDE_PROJECT_DIR:-$(pwd)}"

is_governed() {
  case "$1" in
    CLAUDE.md | .claude/rules/*.md | .claude/agents/*.md | .claude/features/*.md) return 0 ;;
    .claude/skills/feature/*.md | .claude/skills/plan-feature/*.md) return 0 ;;
    .claude/skills/fix-issue/*.md | .claude/skills/review/*.md | .claude/skills/verify/*.md) return 0 ;;
    *) return 1 ;;
  esac
}

check_file() {
  local rel="${1#"$ROOT"/}"
  is_governed "$rel" || return 0
  [ -f "$ROOT/$rel" ] || return 0
  local lines
  lines=$(wc -l < "$ROOT/$rel")
  if [ "$lines" -gt "$LIMIT" ]; then
    echo "$rel has $lines lines (limit $LIMIT). Split it by topic: see .claude/rules/md-size.md" >&2
    return 1
  fi
  return 0
}

if [ "$1" = "--all" ]; then
  status=0
  while IFS= read -r file; do
    check_file "$ROOT/$file" || status=1
  done < <(cd "$ROOT" && find CLAUDE.md .claude -name '*.md' 2>/dev/null)
  [ "$status" -eq 0 ] && echo "All governed markdown files are within $LIMIT lines."
  exit "$status"
fi

INPUT=$(cat)
FILE_PATH=$(echo "$INPUT" | jq -r '.tool_input.file_path // empty')
[ -n "$FILE_PATH" ] || exit 0

# Exit 2 sends the message back to Claude; the edit itself already happened.
check_file "$FILE_PATH" || exit 2
exit 0
