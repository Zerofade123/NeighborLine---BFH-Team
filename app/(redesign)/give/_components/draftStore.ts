/*
  The Give draft survives a reload: kept in IndexedDB (photos included) on this device only.
  Every function fails quietly: a browser without IndexedDB simply has no draft.
*/
import type { Attributes, CategoryId, Condition } from "@/lib/client/types";

export interface GiveDraft {
  photos: string[];
  title: string;
  category: CategoryId;
  /** True once the person picked a category: the title no longer re-guesses it. */
  categoryPicked: boolean;
  condition: Condition | null;
  foodConfirmed: boolean;
  area: string;
  pickup: string;
  name: string;
  description: string;
  attributes: Attributes;
  callOptIn: boolean;
  savedAt: number;
}

const DB = "ayllo-give";
const STORE = "drafts";
const KEY = "current";

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") return resolve(null);
      const request = indexedDB.open(DB, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => {
        db.close();
        resolve(request.result ?? null);
      };
      transaction.onerror = transaction.onabort = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function loadDraft(): Promise<GiveDraft | null> {
  const draft = await run<GiveDraft | undefined>("readonly", (store) => store.get(KEY));
  return draft && typeof draft === "object" && Array.isArray(draft.photos) ? draft : null;
}

export async function saveDraft(draft: GiveDraft): Promise<void> {
  await run("readwrite", (store) => store.put(draft, KEY));
}

export async function clearDraft(): Promise<void> {
  await run("readwrite", (store) => store.delete(KEY));
}

/** True when the draft holds something worth offering back: a photo or a few words. */
export function hasContent(draft: GiveDraft | null): draft is GiveDraft {
  return !!draft && (draft.photos.length > 0 || !!draft.title.trim() || !!draft.description.trim());
}
