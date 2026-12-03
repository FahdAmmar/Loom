---
name: ui-review
description: Review uncommitted Loom UI changes for accessibility, RTL/Arabic, dark mode, design tokens, motion and responsive behaviour.
disable-model-invocation: true
context: fork
agent: ui-reviewer
---

Review the current uncommitted UI changes (`git diff` and `git status`) against Loom's design-system, i18n-rtl, accessibility and performance rules. Report Critical / Warning / Suggestion findings with `file:line` and a concrete fix, and list separately what needs a human visual check in light, dark and Arabic.
