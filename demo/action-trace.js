import { TwinError } from "../src/index.js";

// Opt-in, demo-local explanation of explicit café actions, not an audit log.
// Never retain request/response bodies, caller arguments or error messages.
export function createActionTrace(twin) {
  const entries = [];
  const role = () => {
    const value = twin.getRole();
    return value === "guest" || value === "staff" ? value : "unknown";
  };

  function run(action, perform) {
    const roleBefore = role();
    const revisionBefore = twin.getRevision();
    let status = "error";
    try {
      const result = perform();
      status = "success";
      return result;
    } catch (error) {
      if (error instanceof TwinError && error.status === 403) status = "denied";
      throw error;
    } finally {
      entries.push({
        action, status, roleBefore, roleAfter: role(),
        revisionBefore, revisionAfter: twin.getRevision(),
      });
      if (entries.length > 100) entries.shift();
    }
  }

  return {
    placeOrder: (body) => run("POST /orders", () => twin.post("/orders", body)),
    advanceOrder: (body) => run("PATCH /orders/stage", () => twin.request("PATCH", "/orders/stage", body)),
    setRole: (next) => run("setRole", () => twin.setRole(next)),
    reset: () => run("reset", () => twin.reset()),
    snapshot: () => entries.map((entry) => ({ ...entry })),
    clear: () => { entries.length = 0; },
  };
}
