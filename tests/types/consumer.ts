import { createTwin, TwinError } from "apptwin";
import type { Method, Route, Twin } from "apptwin";

interface TaskState {
  tasks: { id: number; title: string; done: boolean }[];
}

type Role = "viewer" | "editor";

const listTasks: Route<TaskState, Role> = {
  method: "GET",
  path: "/tasks",
  roles: ["viewer", "editor"],
  handle: ({ state, role }) => {
    const currentRole: Role = role;
    void currentRole;
    return state.tasks;
  },
};

const twin: Twin<Role> = createTwin<TaskState, Role>({
  id: "type-check-demo",
  version: 1,
  roles: ["viewer", "editor"],
  initialRole: "viewer",
  seed: () => ({ tasks: [{ id: 1, title: "Example task", done: false }] }),
  routes: [
    listTasks,
    {
      method: "POST",
      path: "/tasks",
      roles: ["editor"],
      handle: ({ state, body, error }) => {
        if (typeof body !== "object" || body === null) {
          error(400, "Task body required");
        }
        return state.tasks;
      },
    },
  ],
});

const method: Method = "PATCH";
twin.request(method, "/tasks");
twin.setRole("editor");
const role: Role = twin.getRole();
void role;

const failure = new TwinError(403, "Demo role is not allowed");
const status: number = failure.status;
void status;

// @ts-expect-error - "admin" is not one of the declared roles
twin.setRole("admin");

createTwin<TaskState, Role>({
  id: "invalid-role-demo",
  roles: ["viewer", "editor"],
  // @ts-expect-error - the initial role must be a declared role
  initialRole: "admin",
  seed: { tasks: [] },
  routes: [
    {
      method: "GET",
      path: "/tasks",
      // @ts-expect-error - route roles must be declared roles
      roles: ["admin"],
      handle: ({ state }) => state.tasks,
    },
  ],
});

const invalidRoute: Route<TaskState, Role> = {
  // @ts-expect-error - only supported HTTP methods are allowed
  method: "OPTIONS",
  path: "/tasks",
  roles: ["viewer"],
  handle: ({ state }) => state.tasks,
};
void invalidRoute;
