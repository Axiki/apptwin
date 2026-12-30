# Contributing to AppTwin

We welcome real improvements, reproducible bug reports and honest feedback from developers who maintain their own demos.

## Pick your first contribution

1. [Play the café](https://apptwin-demo.axiki.chatgpt.site), or clone the project and try the [framework-free starter](examples/vanilla-tasks/README.md) if you want the smallest working example.
2. Browse the [open, unassigned good first issues](https://github.com/Axiki/apptwin/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22+no%3Aassignee). A small task with a reproduction and acceptance checks is a good starting point. If a task is assigned or someone is actively discussing their approach, pick another or coordinate rather than duplicate it.
3. Comment with the change you propose before beginning a larger task. For bugs, describe the current and expected behavior with synthetic data. No credentials, production records or customer information.
4. Fork, make one focused change and open a pull request using the provided template. Explain why, not just what changed.

The [roadmap](https://github.com/Axiki/apptwin/issues/6) covers larger features and experimental integrations. No payment is promised. A useful reproduction or honest incompatibility report is welcome even if you do not open a PR.

## Local checks

Use the latest Node 22 release (at least 22.13 for the framework-free example) and npm. Clone and install dependencies with `npm ci` from the repository root. Work from the appropriate directory and choose the checks relevant to your change:

| Change | Minimum checks to run before opening your PR |
| --- | --- |
| Documentation only | Verify every command or link you added; if you edited executable examples, run them. |
| Engine / synthetic route behavior | `npm test` (from root); add a focused regression when changing behavior. |
| Public types or package metadata | `npm test`, `npm run test:types`, `npm run pack:check` (from root). |
| Café UI, static build, service worker or browser behavior | `npm test`, `npm run build`, `npx playwright install --with-deps chromium`, `npm run test:e2e` (from root). |
| Vanilla task-list example | `cd examples/vanilla-tasks && npm ci && npm test`; start the example with `npm start` and check the changed interaction in your browser. |

GitHub CI still runs the full existing core/types/build/browser/pack checks. The example also has a dedicated CI job ([#18](https://github.com/Axiki/apptwin/pull/18)), which uses its committed lockfile and runs its local DOM smoke test. Tell us which checks you ran and which you could not run, with the exact failure or limitation; don't claim a passing test you didn't execute.

## What we review

- Add docs when changing the API and keep changes scoped.
- Preserve the [safe demo boundaries](docs/safety.md): explicit synthetic routes, fail closed, no production credentials/data or network fallback, separate demo origin.
- Contributions must be your own work or appropriately licensed; by contributing you agree to the MIT license. AI-assisted work is welcome when you personally understand, review and test it. Please disclose material automation so reviewers can evaluate the evidence.
- Feedback, tests, documentation and accessibility fixes are valued as much as features. Please don't submit duplicate, cosmetic-only or generated PRs merely to increase activity metrics.

Be respectful and constructive. There is no contributor quota and no promise of acceptance or payment.
