import test from "node:test";
import assert from "node:assert/strict";
import { cafeTwin } from "../demo/cafe.js";
import { createActionTrace } from "../demo/action-trace.js";

test("explicit cafe actions record success, denial, role and revision", () => {
  const twin = cafeTwin();
  const trace = createActionTrace(twin);
  const order = trace.placeOrder({ items: [{ id: "flatwhite", qty: 1 }] });
  assert.equal(order.id, 101);
  assert.equal(order.total, 450);
  assert.throws(
    () => trace.advanceOrder({ id: order.id, stage: "preparing" }),
    { status: 403 },
  );
  assert.equal(twin.getRevision(), 1);
  assert.equal(twin.get("/orders")[0].stage, "received");
  assert.equal(trace.setRole("staff"), undefined);
  assert.equal(trace.advanceOrder({ id: order.id, stage: "preparing" }).stage, "preparing");
  assert.equal(trace.reset(), undefined);
  assert.deepEqual(trace.snapshot(), [
    { action: "POST /orders", status: "success", roleBefore: "guest", roleAfter: "guest", revisionBefore: 0, revisionAfter: 1 },
    { action: "PATCH /orders/stage", status: "denied", roleBefore: "guest", roleAfter: "guest", revisionBefore: 1, revisionAfter: 1 },
    { action: "setRole", status: "success", roleBefore: "guest", roleAfter: "staff", revisionBefore: 1, revisionAfter: 2 },
    { action: "PATCH /orders/stage", status: "success", roleBefore: "staff", roleAfter: "staff", revisionBefore: 2, revisionAfter: 3 },
    { action: "reset", status: "success", roleBefore: "staff", roleAfter: "guest", revisionBefore: 3, revisionAfter: 4 },
  ]);
  assert.deepEqual(twin.get("/orders"), []);
});

test("failed action preserves original error and records no raw data", () => {
  const twin = cafeTwin();
  const failure = new Error("synthetic private-marker");
  const trace = createActionTrace({ ...twin, post() { throw failure; } });
  assert.throws(
    () => trace.placeOrder({ items: [{ id: "synthetic secret", qty: 1 }] }),
    (error) => error === failure,
  );
  assert.deepEqual(trace.snapshot(), [
    { action: "POST /orders", status: "error", roleBefore: "guest", roleAfter: "guest", revisionBefore: 0, revisionAfter: 0 },
  ]);
});

test("trace entries are capped, copied and clear does not change the demo", () => {
  const twin = cafeTwin();
  const trace = createActionTrace(twin);
  trace.placeOrder({ items: [{ id: "flatwhite", qty: 1 }] });
  for (let i = 0; i < 102; i++) trace.setRole(i % 2 ? "guest" : "staff");
  const history = trace.snapshot();
  assert.equal(history.length, 100);
  assert.equal(history[0].revisionBefore, 3);
  assert.equal(history.at(-1).revisionAfter, 103);
  history[0].status = "changed";
  history.pop();
  assert.equal(trace.snapshot()[0].status, "success");
  assert.equal(trace.snapshot().length, 100);
  trace.clear();
  assert.deepEqual(trace.snapshot(), []);
  assert.equal(twin.getRevision(), 103);
  assert.equal(twin.get("/orders").length, 1);
  twin.setRole("staff"); // Calls outside the opt-in wrapper aren't traced.
  assert.deepEqual(trace.snapshot(), []);
});
