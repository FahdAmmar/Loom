---
name: e2e
description: Run Loom's Playwright end-to-end tests (whole suite or one spec) against the production build.
disable-model-invocation: true
argument-hint: "[spec file]"
allowed-tools: Bash(npm run test:e2e) Bash(npm run test:e2e -- *) Bash(npx playwright *)
---

Run Loom's end-to-end tests. Read `.claude/rules/e2e-testing.md` first if you will write or change a spec.

1. If `$ARGUMENTS` names a spec, run `npm run test:e2e -- $ARGUMENTS --reporter=list`. Otherwise run `npm run test:e2e -- --reporter=list`.
2. Playwright builds the app and serves it itself (port 4173); do not start a dev server. The first run takes a few minutes because of the build.
3. On a failure, read the error and the trace (`npx playwright show-trace <trace.zip>`), find the cause, then fix the product or the test. Never add `waitForTimeout`, weaken an assertion, or skip a test to get green.
4. Re-run only the failed spec, then the whole suite once before reporting.

Report the number of tests passed and failed, and the exact command you ran. If the browser cannot launch, say so; do not call the suite green.
