# AppTwin

**Let people try your real interface, without giving them your real backend.**

AppTwin is a small, dependency-free JavaScript toolkit for building interactive, synthetic-data demos. Instead of recording a prescribed click path, retain your app's components and explicitly implement the local API behavior you want to demonstrate. Visitors can choose their own actions and see the results, even offline after the example is cached.

> Early preview (0.1.0). This is not a universal application cloner, a network interceptor, or an authentication sandbox. You author the synthetic behavior. See the [safety checklist](docs/safety.md).

**[Try the live café demo (no signup)](https://apptwin-demo.axiki.chatgpt.site)** · [Run the tiny vanilla JS example](examples/vanilla-tasks) · [Install the engine](#use-the-engine-in-your-app) · [Contribute](CONTRIBUTING.md)

[![18-second walkthrough of a synthetic café order, from Guest to Kitchen and back](docs/apptwin-live-cafe-demo-18s.gif)](https://apptwin-demo.axiki.chatgpt.site)

Actual captures from the interactive demo. [Try it yourself](https://apptwin-demo.axiki.chatgpt.site).

![The example café guest interface](docs/demo-guest.png)

## Try the café

In 30 seconds: add any items, place an order, switch to Kitchen, progress the order, return to Guest, and reload. It is a real, stateful synthetic workflow rather than a fixed recording. **[Play it now](https://apptwin-demo.axiki.chatgpt.site)**.

To run it locally, use Node.js 22.13+ (the latest Node 22 release is recommended) and npm, matching the example CI environment and satisfying Vite's Node 22.12+ requirement. No database, API key or account required.

```sh
git clone https://github.com/Axiki/apptwin.git
cd apptwin
npm ci
npm run build
npm run preview
```

Open `http://127.0.0.1:4173`. Pick any combination of six items, place an order, switch from **Guest** to **Kitchen**, prepare it, mark it ready, and hand it over. Switch to Guest to see status. Reload to recover saved state. Reset clears the synthetic state. Wait for **Offline shell ready** before disconnecting; then the built demo can reload without internet. The development server intentionally does not install a service worker.

![The example Kitchen view](docs/demo-kitchen.png)

## A smaller example without React

The [vanilla JavaScript task list](examples/vanilla-tasks/README.md) is a useful starting point if the full café feels too big. It has one mock viewer/editor switch, two invented tasks, a rejected write, a successful write and a reset. It keeps state in memory, so reloading resets the example. It is not the persistence demo.

With Node 22.13+ (use the latest Node 22 release) and a clone of this repository:

```sh
cd examples/vanilla-tasks
npm ci
npm test
npm start
```

Open `http://127.0.0.1:4174`. No database, account, API key, build step or React required. The example installs AppTwin from the repository checkout and uses its public API. See the [example README](examples/vanilla-tasks/README.md) for expected behavior.

## Why this exists

A screenshot-driven demo is useful for guided walkthroughs, but it cannot represent every order, edit or status combination. A traditional staging environment can be expensive to maintain or accidentally retain customer data. AppTwin is an alternative for teams willing to maintain a small synthetic API alongside their frontend. It complements, not replaces, a test environment or production security controls.

## Use the engine in your app

Use an immutable source snapshot of the public package with passing Node.js 22 CI, including the async-route fix and storage regression checks. Node.js 22+ is supported. No npm registry release yet; the engine has zero runtime dependencies.

In an existing project, run:

```sh
npm install --ignore-scripts https://codeload.github.com/Axiki/apptwin/tar.gz/7145f944ae410642c325b741a5dc47e0028c278d
```

Starting from scratch? Create a folder, run `npm init -y` and the install command above, save this example as `quickstart.mjs`, then run `node quickstart.mjs`. No server, credentials or database required.

```js
import { createTwin } from 'apptwin';

const twin = createTwin({
  id: 'my-product-demo',
  version: 1,
  roles: ['viewer', 'editor'],
  initialRole: 'viewer',
  // storage: localStorage, // optional, browser only; omit for ephemeral sessions
  seed: () => ({ tasks: [{ id: 1, title: 'Example task', done: false }] }),
  routes: [
    {
      method: 'GET', path: '/tasks', roles: ['viewer', 'editor'],
      handle: ({ state }) => state.tasks
    },
    {
      method: 'POST', path: '/tasks', roles: ['editor'],
      handle: ({ state, body, error }) => {
        if (typeof body?.title !== 'string' || !body.title.trim()) {
          error(400, 'Title required');
        }
        const task = { id: Math.max(0, ...state.tasks.map(t => t.id)) + 1,
          title: body.title, done: false };
        state.tasks.push(task);
        return task;
      }
    }
  ]
});

console.log(twin.get('/tasks')); // one synthetic task
try {
  twin.post('/tasks', { title: 'Not allowed yet' });
} catch (error) {
  console.log(error.status); // 403: viewer cannot write
}
twin.setRole('editor'); // deliberately simulated identity, not real login
twin.post('/tasks', { title: 'A new synthetic task' });
console.log(twin.get('/tasks')); // two synthetic tasks
twin.reset();
console.log(twin.get('/tasks')); // back to one
```

### Adapter pattern

Keep your real UI and define a separate tiny local adapter in an explicitly selected demo build. E.g. in a React screen:

```jsx
const revision = useSyncExternalStore(twin.subscribe, twin.getRevision);
const tasks = twin.get('/tasks');
```

The hook re-renders on writes, role changes and reset. Use your existing UI's normal API adapter separately. Keep production endpoints and credentials out of the demo bundle entirely; do not add a fallback to real `fetch()` or implement a runtime switch that can escape the demo.

### API

| Member | Behavior |
| --- | --- |
| `createTwin(config)` | Creates an isolated instance, optionally restores versioned local state. |
| `request(method, path, body?)` | Calls the exact synthetic route, synchronously. Unknown paths and roles fail closed. |
| `get`, `post`, `put`, `delete` | Convenience wrappers around request. PATCH uses `request`. |
| `setRole(role)` / `getRole()` | Choose a mock role; client-side demonstration only. |
| `subscribe(listener)` / `getRevision()` | Observe changes and integrate external-store hooks. Returns unsubscribe. |
| `reset()` | Replace state with the seed, remove this version's snapshot, reset mock role. |
| `getStorageWarning()` | Check whether reading, saving or clearing browser storage failed. |
| `TwinError.status` | Numeric error code for explicit bad requests, missing routes, wrong mock role or state. |

Handlers receive cloned state and input and return cloned results. GET writes are discarded, successful writes commit atomically at the instance level, thrown handlers roll back. Exact local paths only; no query strings, wildcards, dynamic URL parameters or asynchronous handlers in version 0.1.0. Supply identifiers in validated request bodies. Handlers and seed must be trusted, deterministic, synchronous and JSON-compatible; persistence is browser-local and does not synchronize multiple tabs. A version bump uses a separate storage key. Seed snapshots on the same origin are not private or authenticated.

## Safety boundaries

- The engine has no fetch transport and cannot fall back to production. It **does not** sandbox arbitrary handler code or third-party scripts.
- The example build uses a restrictive production CSP (`connect-src 'none'`, no remote scripts/forms), and its service worker caches only the versioned bundled files and denies other intercepted requests. First load still downloads the static app shell.
- Use a separate dedicated origin for your demo. Never share an origin with a production app: the example worker owns its scope and will deny unlisted paths.
- All café menu, prices and orders are invented. No real logins or payments. Do not embed user records, credentials or live tokens.
- This is a demo runtime, not a security boundary for hostile code. Review your own code and enforce production server authorization normally.

## Develop, test, contribute

```sh
npm ci
npm test                       # unit and domain tests
npm run test:types             # compile a TypeScript consumer against the packed package
npm run build
npx playwright install --with-deps chromium
npm run test:e2e                # desktop and phone-sized browser workflows
npm run pack:check              # inspect the package contents
```

The first preview targets static React/Vite apps; the engine itself does not depend on React. Next priorities: adapters for more patterns, opt-in schema validation, and fixture tooling based on feedback from developers maintaining real applications.

Want to improve AppTwin? Start with the [unassigned starter tasks](https://github.com/Axiki/apptwin/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22+no%3Aassignee) and comment on one issue before coding. If you choose an engine regression, `npm ci && npm test` from the repository root is enough to get started: you do not need Playwright, a live server, database, or API key. The [contributor guide](CONTRIBUTING.md) explains the specific checks required for each kind of change. See the [0.2 roadmap](https://github.com/Axiki/apptwin/issues/6) before attempting a bigger adapter or packaging change. Useful feedback and tested minimal reproductions are welcome even if you never send a pull request.

MIT licensed. No paid plan or telemetry in the project.
