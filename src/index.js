/** AppTwin: explicit synthetic routes, no network transport. */
export class TwinError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "TwinError";
    this.status = status;
  }
}
const copy = (value) => structuredClone(value);
const routeKey = (method, path) => `${method.toUpperCase()} ${path}`;
const fail = (status, message) => {
  throw new TwinError(status, message);
};
function normalizePath(path) {
  if (
    typeof path !== "string" ||
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("\\") ||
    /[?#]/.test(path)
  )
    fail(
      400,
      "Use an explicit local path, without query strings or fragments.",
    );
  const parts = path.split("/").slice(1);
  if (
    parts.some(
      (part) =>
        !part || part === "." || part === ".." || /%2f|%5c|%2e/i.test(part),
    )
  )
    fail(400, "Invalid local path.");
  return path;
}
export function createTwin({
  id,
  version = 1,
  seed,
  routes,
  roles,
  initialRole,
  storage,
}) {
  if (
    !/^[a-z][a-z0-9-]{0,60}$/.test(id) ||
    !Number.isInteger(version) ||
    version < 1 ||
    !Array.isArray(roles) ||
    !roles.includes(initialRole)
  )
    throw new TypeError("Invalid twin configuration");
  const key = `apptwin:${id}:v${version}`;
  const fresh = () => copy(typeof seed === "function" ? seed() : seed);
  const table = new Map();
  for (const route of routes) {
    normalizePath(route.path);
    const k = routeKey(route.method, route.path);
    if (
      table.has(k) ||
      typeof route.handle !== "function" ||
      !Array.isArray(route.roles) ||
      route.roles.some((r) => !roles.includes(r))
    )
      throw new TypeError(`Invalid or duplicate route: ${k}`);
    table.set(k, route);
  }
  let state = fresh(),
    role = initialRole,
    revision = 0,
    storageError = null;
  try {
    const raw = storage?.getItem(key);
    if (raw !== null && raw !== undefined) {
      const saved = JSON.parse(raw);
      if (
        saved.version !== version ||
        typeof saved.state !== "object" ||
        saved.state === null
      )
        throw Error("Invalid snapshot");
      state = saved.state;
    }
  } catch {
    state = fresh();
    storageError =
      "Saved demo state could not be read. Started with seed data.";
  }
  let active = false;
  const listeners = new Set();
  function persist(next) {
    try {
      storage?.setItem(key, JSON.stringify({ version, state: next }));
      storageError = null;
    } catch {
      storageError = "Storage unavailable. Changes last only for this session.";
    }
  }
  function publish() {
    revision += 1;
    for (const listener of [...listeners])
      try {
        listener();
      } catch {
        /* application listener must not break a transaction */
      }
  }
  function request(method, path, body) {
    if (active) fail(409, "Nested requests are not supported.");
    const local = normalizePath(path);
    const route = table.get(routeKey(method, local));
    if (!route) fail(404, `No synthetic route: ${routeKey(method, local)}`);
    if (!route.roles.includes(role))
      fail(403, "Demo role is not allowed to perform this action.");
    const draft = copy(state);
    active = true;
    let result;
    try {
      result = route.handle({
        state: draft,
        body: copy(body),
        role,
        error: fail,
      });
      if (result && typeof result.then === "function") {
        // Discarded native Promises still need a rejection observer. Use the
        // intrinsic method so ordinary custom thenables are not invoked.
        try {
          Promise.prototype.then.call(result, undefined, () => {});
        } catch {
          // Non-Promise thenables cannot be observed without invoking them.
        }
        throw new TypeError("Async routes are not supported.");
      }
      result = copy(result);
      if (method.toUpperCase() !== "GET") {
        state = draft;
        persist(state);
      }
    } finally {
      active = false;
    }
    if (method.toUpperCase() !== "GET") publish();
    return result;
  }
  return Object.freeze({
    request,
    get: (path) => request("GET", path),
    post: (path, body) => request("POST", path, body),
    put: (path, body) => request("PUT", path, body),
    delete: (path, body) => request("DELETE", path, body),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getRevision: () => revision,
    getRole: () => role,
    getStorageWarning: () => storageError,
    setRole(next) {
      if (active) fail(409, "Cannot change role during a transaction.");
      if (!roles.includes(next)) fail(400, "Unknown demo role.");
      role = next;
      publish();
    },
    reset() {
      if (active) fail(409, "Cannot reset during a transaction.");
      const next = fresh();
      state = next;
      role = initialRole;
      try {
        storage?.removeItem(key);
        storageError = null;
      } catch {
        storageError = "Could not remove the stored demo state.";
      }
      publish();
    },
  });
}
