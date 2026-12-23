export class TwinError extends Error {
  readonly status: number;
  constructor(status: number, message: string);
}
export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export interface Route<S, R extends string> {
  method: Method;
  path: string;
  roles: R[];
  handle(ctx: {
    state: S;
    body: unknown;
    role: R;
    error(status: number, message: string): never;
  }): unknown;
}
export interface Twin<R extends string> {
  request<T = unknown>(method: Method, path: string, body?: unknown): T;
  get<T = unknown>(path: string): T;
  post<T = unknown>(path: string, body?: unknown): T;
  put<T = unknown>(path: string, body?: unknown): T;
  delete<T = unknown>(path: string, body?: unknown): T;
  subscribe(listener: () => void): () => void;
  getRevision(): number;
  getRole(): R;
  getStorageWarning(): string | null;
  setRole(role: R): void;
  reset(): void;
}
export function createTwin<S extends object, R extends string>(options: {
  id: string;
  version?: number;
  seed: S | (() => S);
  routes: Route<S, R>[];
  roles: R[];
  initialRole: R;
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
}): Twin<R>;
