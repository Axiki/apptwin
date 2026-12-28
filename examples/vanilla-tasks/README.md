# Vanilla JavaScript task list

A small AppTwin example with no framework and no build step. All data is invented and the roles are mock roles. No account or API is needed.

Requires Node.js 22.13 or newer. From the repository root:

```sh
cd examples/vanilla-tasks
npm ci
npm test
npm start
```

Then open `http://127.0.0.1:4174`.

`npm ci` installs AppTwin from this repository (`file:../..`), and jsdom for the test.

## Try it

1. As **viewer**, add a task or tick a box. The write is rejected with 403 and the list does not change.
2. Choose **editor**, then add and tick tasks.
3. Press **Reset** to get the starting tasks and the viewer role back.

`twin.js` holds the mock API, `app.js` connects it to the page and `app.test.js` is the DOM smoke test. Data is kept in memory, so reloading also starts again.
