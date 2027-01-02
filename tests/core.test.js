import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createTwin, TwinError } from "../src/index.js";
import { cafeTwin } from "../demo/cafe.js";
function storage() {
  const data = new Map();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
    data,
  };
}
const items = [
  { id: "flatwhite", qty: 2 },
  { id: "toast", qty: 1 },
];
test("unscripted order calculates authoritative totals and persists across restart", () => {
  const s = storage();
  const t = cafeTwin(s);
  const o = t.post("/orders", { items, total: 1, stage: "collected" });
  assert.equal(o.total, 1700);
  assert.equal(o.stage, "received");
  assert.deepEqual(cafeTwin(s).get("/orders"), [o]);
});
test("guest cannot perform staff transition, staff cannot order", () => {
  const t = cafeTwin();
  const o = t.post("/orders", { items });
  assert.throws(
    () => t.request("PATCH", "/orders/stage", { id: o.id, stage: "preparing" }),
    { status: 403 },
  );
  t.setRole("staff");
  assert.throws(() => t.post("/orders", { items }), { status: 403 });
});
test("staff follows order lifecycle; no skip or repeat; guest sees final state", () => {
  const t = cafeTwin();
  const o = t.post("/orders", { items });
  t.setRole("staff");
  assert.throws(
    () => t.request("PATCH", "/orders/stage", { id: o.id, stage: "ready" }),
    { status: 409 },
  );
  for (const stage of ["preparing", "ready", "collected"])
    t.request("PATCH", "/orders/stage", { id: o.id, stage });
  assert.throws(
    () => t.request("PATCH", "/orders/stage", { id: o.id, stage: "collected" }),
    { status: 409 },
  );
  t.setRole("guest");
  assert.equal(t.get("/orders")[0].stage, "collected");
});
test("invalid orders do not commit", () => {
  const t = cafeTwin();
  for (const invalid of [
    [],
    [{ id: "toast", qty: -1 }],
    [{ id: "toast", qty: 2.1 }],
    [{ id: "toast", qty: 21 }],
    [{ id: "unknown", qty: 1 }],
    [
      { id: "toast", qty: 1 },
      { id: "toast", qty: 2 },
    ],
  ])
    assert.throws(() => t.post("/orders", { items: invalid }), TwinError);
  assert.deepEqual(t.get("/orders"), []);
});
test("unknown routes, external URLs and path tricks fail closed", () => {
  const t = cafeTwin();
  for (const p of [
    "https://example.invalid/api",
    "//example.invalid",
    "/../admin",
    "/x%2fadmin",
    "/orders?secret=yes",
    "/orders#x",
    "/bad\\path",
  ])
    assert.throws(() => t.get(p), { status: 400 });
  assert.throws(() => t.get("/missing"), { status: 404 });
});
test("reset removes stored snapshot and resets role and order numbering", () => {
  const s = storage();
  const t = cafeTwin(s);
  t.post("/orders", { items });
  t.setRole("staff");
  t.reset();
  assert.equal(t.getRole(), "guest");
  assert.deepEqual(cafeTwin(s).get("/orders"), []);
  assert.equal(t.post("/orders", { items }).id, 101);
});
test("temporary storage remove failure warns, resets in memory, and recovers", () => {
  const s = storage();
  const t = cafeTwin(s);
  const order = t.post("/orders", { items });
  t.setRole("staff");
  const saved = new Map(s.data);
  assert.equal(saved.size, 1);
  const start = t.getRevision();
  const seen = [];
  t.subscribe(() => seen.push(t.getRevision()));

  const remove = s.removeItem;
  s.removeItem = () => {
    throw new Error("synthetic storage remove failure");
  };
  t.reset();
  assert.equal(t.getRole(), "guest");
  assert.deepEqual(t.get("/orders"), []);
  assert.equal(t.getRevision(), start + 1);
  assert.deepEqual(seen, [start + 1]);
  assert.equal(t.getStorageWarning(), "Could not remove the stored demo state.");
  assert.deepEqual(s.data, saved);
  const reopened = cafeTwin(s);
  assert.deepEqual(reopened.get("/orders"), [order]);

  s.removeItem = remove;
  t.reset();
  assert.equal(t.getStorageWarning(), null);
  assert.equal(t.getRole(), "guest");
  assert.deepEqual(t.get("/orders"), []);
  assert.equal(t.getRevision(), start + 2);
  assert.deepEqual(seen, [start + 1, start + 2]);
  assert.equal(s.data.size, 0);
  const fresh = cafeTwin(s);
  assert.equal(fresh.getRole(), "guest");
  assert.equal(fresh.getStorageWarning(), null);
  assert.deepEqual(fresh.get("/orders"), []);
  assert.equal(fresh.post("/orders", { items }).id, 101);
});

test("demo IDs and versions isolate storage and reset only one snapshot", () => {
  const s = storage();
  const makeTwin = (id, version, seed) => createTwin({
    id, version, seed: { count: seed }, storage: s,
    roles: ["guest", "staff"], initialRole: "guest",
    routes: [
      { method: "GET", path: "/count", roles: ["guest", "staff"], handle: ({ state }) => state.count },
      { method: "POST", path: "/count", roles: ["guest", "staff"], handle: ({ state }) => ++state.count },
    ],
  });
  const first = makeTwin("demo-a", 1, 10);
  const other = makeTwin("demo-b", 1, 20);
  assert.equal(first.post("/count", {}), 11);
  assert.equal(other.post("/count", {}), 21);
  const newer = makeTwin("demo-a", 2, 30);
  assert.equal(newer.get("/count"), 30);
  assert.equal(newer.post("/count", {}), 31);
  assert.equal(s.data.size, 3);
  assert.equal(makeTwin("demo-a", 1, 10).get("/count"), 11);
  assert.equal(makeTwin("demo-b", 1, 20).get("/count"), 21);
  assert.equal(makeTwin("demo-a", 2, 30).get("/count"), 31);

  const untouched = new Map(s.data);
  untouched.delete("apptwin:demo-a:v1");
  first.setRole("staff");
  first.reset();
  assert.equal(first.get("/count"), 10);
  assert.equal(first.getRole(), "guest");
  assert.deepEqual(s.data, untouched);
  assert.equal(makeTwin("demo-a", 1, 10).get("/count"), 10);
  assert.equal(makeTwin("demo-b", 1, 20).get("/count"), 21);
  assert.equal(makeTwin("demo-a", 2, 30).get("/count"), 31);
});
test("failed handler rolls back writes; GET cannot mutate; results are detached", () => {
  const t = createTwin({
    id: "atomic",
    seed: { count: 1 },
    roles: ["user"],
    initialRole: "user",
    routes: [
      {
        method: "POST",
        path: "/fail",
        roles: ["user"],
        handle: ({ state, error }) => {
          state.count = 99;
          error(400, "fail");
        },
      },
      {
        method: "GET",
        path: "/read",
        roles: ["user"],
        handle: ({ state }) => {
          const prior = state.count;
          state.count = 77;
          return { prior };
        },
      },
    ],
  });
  assert.throws(() => t.post("/fail"), { status: 400 });
  const first = t.get("/read");
  first.prior = 100;
  assert.equal(t.get("/read").prior, 1);
});
test("no network fallback, even if fetch available", () => {
  const prior = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = () => {
    calls++;
    throw Error("network");
  };
  try {
    const t = cafeTwin();
    t.post("/orders", { items });
    assert.throws(() => t.get("/unknown"));
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = prior;
  }
});
test("unavailable storage produces warning and keeps session usable", () => {
  const t = cafeTwin({
    getItem() {
      throw Error();
    },
    setItem() {
      throw Error();
    },
    removeItem() {
      throw Error();
    },
  });
  assert.ok(t.getStorageWarning());
  t.post("/orders", { items });
  assert.equal(t.get("/orders").length, 1);
  assert.ok(t.getStorageWarning());
});
test("temporary storage write failure keeps commits in memory and recovers persistence", () => {
  const s = storage();
  const save = s.setItem;
  let failNextWrite = false;
  s.setItem = (key, value) => {
    if (failNextWrite) {
      failNextWrite = false;
      throw new Error("synthetic storage quota");
    }
    save(key, value);
  };
  const t = cafeTwin(s);
  const start = t.getRevision();
  const first = t.post("/orders", { items });
  assert.equal(t.getRevision(), start + 1);
  assert.equal(t.getStorageWarning(), null);
  assert.deepEqual(cafeTwin(s).get("/orders"), [first]);

  failNextWrite = true;
  const second = t.post("/orders", { items: [{ id: "toast", qty: 2 }] });
  assert.equal(t.getRevision(), start + 2);
  assert.ok(t.getStorageWarning());
  assert.deepEqual(t.get("/orders"), [first, second]);
  assert.deepEqual(cafeTwin(s).get("/orders"), [first]);

  const third = t.post("/orders", { items: [{ id: "flatwhite", qty: 1 }] });
  assert.equal(t.getRevision(), start + 3);
  assert.equal(t.getStorageWarning(), null);
  assert.equal(new Set([first.id, second.id, third.id]).size, 3);
  assert.deepEqual(t.get("/orders"), [first, second, third]);
  const reopened = cafeTwin(s);
  assert.equal(reopened.getStorageWarning(), null);
  assert.deepEqual(reopened.get("/orders"), [first, second, third]);
});
test("listeners notified only on writes and role change; unsubscribe works", () => {
  const t = cafeTwin();
  let x = 0;
  const off = t.subscribe(() => x++);
  t.get("/menu");
  t.post("/orders", { items });
  t.setRole("staff");
  off();
  t.reset();
  assert.equal(x, 2);
});
test("throwing subscriber does not interrupt committed writes, persistence, or other listeners", () => {
  const s = storage();
  const t = cafeTwin(s);
  const startRev = t.getRevision();
  const seen = [];
  const offBroken = t.subscribe(() => {
    throw new Error("broken observer");
  });
  t.subscribe(() => seen.push(t.getRevision()));

  const first = t.post("/orders", { items });
  assert.equal(first.total, 1700);
  assert.equal(t.getRevision(), startRev + 1);
  assert.deepEqual(seen, [startRev + 1]);
  assert.deepEqual(cafeTwin(s).get("/orders"), [first]);

  offBroken();
  const second = t.post("/orders", { items });
  assert.equal(t.getRevision(), startRev + 2);
  assert.deepEqual(seen, [startRev + 1, startRev + 2]);
  assert.deepEqual(cafeTwin(s).get("/orders"), [first, second]);
});
test("generic CRUD routes support put and delete with explicit data validation", () => {
  const t = createTwin({
    id: "crud",
    seed: { items: [] },
    roles: ["editor"],
    initialRole: "editor",
    routes: [
      {
        method: "GET",
        path: "/items",
        roles: ["editor"],
        handle: ({ state }) => state.items,
      },
      {
        method: "POST",
        path: "/items",
        roles: ["editor"],
        handle: ({ state, body }) => {
          state.items.push({ id: 1, name: body.name });
          return state.items[0];
        },
      },
      {
        method: "PUT",
        path: "/items",
        roles: ["editor"],
        handle: ({ state, body, error }) => {
          const x = state.items.find((i) => i.id === body.id);
          if (!x) error(404, "not found");
          x.name = body.name;
          return x;
        },
      },
      {
        method: "DELETE",
        path: "/items",
        roles: ["editor"],
        handle: ({ state, body }) => {
          state.items = state.items.filter((x) => x.id !== body.id);
          return { ok: true };
        },
      },
    ],
  });
  t.post("/items", { name: "draft" });
  t.put("/items", { id: 1, name: "renamed" });
  assert.equal(t.get("/items")[0].name, "renamed");
  t.delete("/items", { id: 1 });
  assert.deepEqual(t.get("/items"), []);
});

// Run a separate process so Node treats any abandoned rejection as fatal.
test("unsupported async routes do not leave an unhandled rejection or commit", () => {
  const engine = new URL("../src/index.js", import.meta.url).href;
  const child = spawnSync(process.execPath, [
    "--unhandled-rejections=strict", "--input-type=module", "-e", `
      import assert from "node:assert/strict";
      import { createTwin } from ${JSON.stringify(engine)};
      let writes = 0, notices = 0, thenCalls = 0;
      const storage = {
        getItem: () => null,
        setItem: () => { writes++; },
      };
      const twin = createTwin({
        id: "async-test", seed: { n: 0 }, roles: ["editor"], initialRole: "editor", storage,
        routes: [
          { method: "GET", path: "/n", roles: ["editor"], handle: ({ state }) => state.n },
          { method: "POST", path: "/reject", roles: ["editor"], async handle({ state }) {
            state.n = 99;
            throw Error("synthetic rejected handler");
          } },
          { method: "POST", path: "/resolve", roles: ["editor"], async handle({ state }) {
            state.n = 99;
            return state.n;
          } },
          { method: "POST", path: "/thenable", roles: ["editor"], handle: () => ({
            then() { thenCalls++; },
          }) },
          { method: "POST", path: "/increment", roles: ["editor"], handle: ({ state }) => ++state.n },
        ],
      });
      twin.subscribe(() => { notices++; });
      for (const path of ["/reject", "/resolve", "/thenable"]) {
        assert.throws(() => twin.post(path), { name: "TypeError", message: "Async routes are not supported." });
        assert.equal(twin.get("/n"), 0);
        assert.equal(twin.getRevision(), 0);
        assert.equal(writes, 0);
        assert.equal(notices, 0);
      }
      assert.equal(thenCalls, 0);
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(twin.post("/increment"), 1);
      assert.equal(twin.get("/n"), 1);
      assert.equal(twin.getRevision(), 1);
      assert.equal(writes, 1);
      assert.equal(notices, 1);
      console.log("async rejection handled, sync route works");
    `,
  ], { encoding: "utf8", timeout: 10000 });
  assert.ifError(child.error);
  assert.equal(child.status, 0, child.stderr);
  assert.match(child.stdout, /async rejection handled, sync route works/);
});
