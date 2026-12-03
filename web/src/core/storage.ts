/** Namespaced, JSON-encoded localStorage that never throws. */

const PREFIX = "fashionsouls:";

export interface KeyValueStore {
  get<T>(key: string, fallback: T): T;
  set(key: string, value: unknown): void;
}

export function createStore(backend: Storage | null = safeLocalStorage()): KeyValueStore {
  return {
    get<T>(key: string, fallback: T): T {
      try {
        const raw = backend?.getItem(PREFIX + key) ?? null;
        return raw === null ? fallback : (JSON.parse(raw) as T);
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try {
        backend?.setItem(PREFIX + key, JSON.stringify(value));
      } catch {
        /* storage full or blocked: the session still works */
      }
    },
  };
}

function safeLocalStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export const store = createStore();
