import test from "node:test";
import assert from "node:assert/strict";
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
