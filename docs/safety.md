# Safe demo checklist

AppTwin is not a browser sandbox, server replacement, or an authorization solution. Developers must explicitly replace network-bound code and validate that their demo is safe to distribute.

1. Build a separate demo entry point, served from a different origin than production. Do not share cookies, storage, service worker scope or environment variables.
2. Generate fixtures from scratch. Review the final bundle (including source maps if published), assets, configuration, and dependency tree for secrets, user data, private brand assets, and real URL references. Never export a production DB or recording with customer details.
3. Route every demo API action through `createTwin` with a defined route and explicit mock roles. Unknown operations must throw; do not fall back to a network client. State is inspectable, mutable browser-local demonstration data: mock authorization is for consistent UX only.
4. Provide a restrictive Content Security Policy via HTTP response headers (the sample also uses a meta policy). Deny connection destinations, remote code, embeds, and form submissions. The sample service worker is scoped to the dedicated demo origin/path and has a static allowlist, not general resource crawling. Neither control makes arbitrary application code safe to include.
5. Test with the internet disconnected. Exercise arbitrary action order, invalid input, refresh/reopen, state recovery and reset. Inspect the network log, including page loads, CSS/images, fonts, analytics and third-party SDKs. Test the production build, not Vite HMR dev mode.
6. Label any mock authentication, prices, workflows and payments clearly. Do not accept real personal information or present simulated transactions as real.

Known limitations in v0.1: synchronous exact route handlers, JSON-compatible seed and state, one active browser tab/session per state, no migration across versions, no SSR, real authentication, payment, WebSocket, network scraping or arbitrary recording capture. The core does not include service worker installation for your own app. Offline shell caching requires initial online install on a secure origin (localhost or HTTPS). Storage can be disabled, full or cleared by the browser; the API warns and continues in memory. If persistent reset fails, the app warns; browser site-data controls can clear old state.
