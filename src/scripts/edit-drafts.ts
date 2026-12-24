import { clear, createStore, del, get, set } from "idb-keyval";

// Unsaved edits to already-published articles never go to GitHub or the shared
// draft box. They stay in this browser so a refresh or accidental tab close can
// recover them; publishing or logging out removes them.
export type LocalEdit = {
  // The article body this edit started from. It is sent as `original` so the
  // server's version check still rejects stale local drafts.
  base: string;
  baseHeader?: string;
  baseTitle?: string;
  baseDescription?: string;
  baseTags?: string[];
  body: string;
  title?: string;
  description?: string;
  tags?: string[];
  images: Record<string, string>;
  time: number;
};

const store = createStore("wingsluo-edit-drafts", "edits");

export async function localEdit(id: string) {
  try {
    return await get<LocalEdit>(id, store);
  } catch {
    // Storage may be disabled or unavailable; manual saving still works.
  }
}

export async function rememberEdit(id: string, edit: LocalEdit) {
  try {
    await set(id, edit, store);
    return true;
  } catch {
    return false;
  }
}

export async function forgetEdit(id: string) {
  try {
    await del(id, store);
    return true;
  } catch {
    return false;
  }
}

export async function clearEdits() {
  try {
    await clear(store);
  } catch {
    /* Logging out must still complete when storage is unavailable. */
  }
}
