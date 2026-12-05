/*
  A very small data cache for the browser: one shared copy per resource, deduplicated requests,
  revalidation on focus, optional polling. It exists because the project adds no dependency (no SWR).
  Framework-free; lib/client/hooks.ts connects it to React with useSyncExternalStore.
*/
import { ApiError, toApiError } from "./api.ts";

export interface ResourceState<T> {
  /** Last good value. Kept while revalidating and after a failed revalidation. */
  data: T | undefined;
  error: ApiError | null;
  /** True during the first load, when there is nothing to show yet. */
  loading: boolean;
  /** True whenever a request is in flight. */
  validating: boolean;
}

export interface Resource<T> {
  getState(): ResourceState<T>;
  subscribe(listener: () => void): () => void;
  /** Fetch again. Concurrent calls share one request. Never rejects: errors land in the state. */
  revalidate(): Promise<void>;
  /** Replace the cached value, e.g. for an optimistic update. */
  mutate(next: T | ((current: T | undefined) => T | undefined)): void;
  /** Forget everything, e.g. after sign-out. */
  reset(): void;
  /** Number of mounted subscribers. */
  readonly active: number;
}

const resources = new Set<Resource<unknown>>();
const FOCUS_THROTTLE = 5_000;
let lastFocusRefresh = 0;
let listening = false;

function refreshActive(): void {
  if (typeof document !== "undefined" && document.hidden) return;
  const now = Date.now();
  if (now - lastFocusRefresh < FOCUS_THROTTLE) return;
  lastFocusRefresh = now;
  for (const resource of resources) if (resource.active > 0) void resource.revalidate();
}

// One pair of global listeners for every resource, attached on first use.
function listenOnce(): void {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("focus", refreshActive);
  document.addEventListener("visibilitychange", refreshActive);
}

export function createResource<T>(fetcher: (signal?: AbortSignal) => Promise<T>): Resource<T> {
  const idle: ResourceState<T> = { data: undefined, error: null, loading: true, validating: false };
  let state = idle;
  let inFlight: Promise<void> | null = null;
  let generation = 0;
  const listeners = new Set<() => void>();

  const set = (next: ResourceState<T>) => {
    state = next;
    for (const listener of listeners) listener();
  };

  const resource: Resource<T> = {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      listenOnce();
      return () => {
        listeners.delete(listener);
      };
    },
    revalidate() {
      if (inFlight) return inFlight;
      const current = generation;
      set({ ...state, validating: true });
      inFlight = fetcher()
        .then((data) => {
          if (current === generation) set({ data, error: null, loading: false, validating: false });
        })
        .catch((error: unknown) => {
          if (current === generation) set({ ...state, error: toApiError(error), loading: false, validating: false });
        })
        .finally(() => {
          inFlight = null;
        });
      return inFlight;
    },
    mutate(next) {
      const data = typeof next === "function" ? (next as (current: T | undefined) => T | undefined)(state.data) : next;
      set({ ...state, data, loading: false });
    },
    reset() {
      generation++;
      inFlight = null;
      set(idle);
    },
    get active() {
      return listeners.size;
    },
  };
  resources.add(resource as Resource<unknown>);
  return resource;
}

/** Reset every resource and reload the ones on screen. Call after sign-in and sign-out. */
export function resetAllResources(): void {
  for (const resource of resources) {
    resource.reset();
    if (resource.active > 0) void resource.revalidate();
  }
}
