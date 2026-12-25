# Contributing

We welcome real improvements, reproducible bug reports and honest feedback from developers who maintain their own demos.

- Start with an issue describing your real use case and a minimal synthetic reproduction. Do not attach credentials or customer records.
- Keep changes scoped; tests for both the explicit routes and shipped demo are especially valuable.
- Run `npm ci`, `npm test`, `npm run test:types`, `npm run build`, `npx playwright install --with-deps chromium`, and `npm run test:e2e`.
- Add docs when changing the API. Preserve the no-network-fallback design. Contributions must be your own work or appropriately licensed; by contributing you agree to the MIT license.
- Feedback, tests, documentation and accessibility fixes are valued as much as features. Please don't submit cosmetic or generated PRs merely to increase activity metrics.

Be respectful and constructive. There is no contributor quota and no promise of acceptance or payment.
