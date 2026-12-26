import { clear, createStore, del, get, keys, set } from "idb-keyval";
import { clearEdits } from "./edit-drafts";
import type { EditorImageInfo } from "./markdown-editor";

type Post = {
  id: string;
  title: string;
  description: string;
  body: string;
  images: Record<string, string>;
  url: string;
  created: boolean;
  source?: {
    path: string;
    header: string;
    title?: string;
    imageInfo?: Record<string, EditorImageInfo>;
  };
  meta?: { title?: string; description: string; tags: string[] };
};
type Copy = Post & { time: number };
const store = createStore("wingsluo-published", "posts");
const deletedStore = createStore("wingsluo-deleted", "posts");
const lifetime = 24 * 60 * 60 * 1000;
export const previewUrl = (id: string) =>
  "/preview/?id=" + encodeURIComponent(id);

function deploymentTime(value: unknown) {
  if (typeof value !== "string") return NaN;
  // The deployer writes compact UTC timestamps such as 20261226T002916549978Z.
  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(\d+)?Z$/.exec(
    value
  );
  if (!match) return Date.parse(value);
  const milliseconds = Number((match[7] ?? "").padEnd(3, "0").slice(0, 3));
  return Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6]),
    milliseconds
  );
}

async function latestDeployment(signal?: AbortSignal) {
  try {
    const response = await fetch("/deployment.json", {
      cache: "no-store",
      redirect: "error",
      signal,
    });
    if (!response.ok) return NaN;
    return deploymentTime((await response.json())?.deployedAt);
  } catch {
    return NaN;
  }
}

export async function remember(post: Post) {
  try {
    await set(post.id, { ...post, time: Date.now() }, store);
    try {
      localStorage.setItem("wingsluo-post-change", String(Date.now()));
    } catch {
      /* IndexedDB may still be available. */
    }
    return true;
  } catch {
    // A storage quota or privacy setting must not turn a successful commit into an error.
    return false;
  }
}
export async function localPost(id: string) {
  try {
    const post = await get<Copy>(id, store);
    if (post && Date.now() - post.time < lifetime) return post;
    if (post) await forget(post);
  } catch {
    /* Browsing static pages also works with storage disabled. */
  }
}

export async function removeLocalPost(id: string) {
  try {
    await del(id, store);
  } catch {
    /* A missing local preview must not block the operation. */
  }
}

function changedLocally() {
  try {
    localStorage.setItem("wingsluo-post-change", String(Date.now()));
  } catch {
    /* IndexedDB may still be available. */
  }
}

// A deletion is hidden immediately on pages that still contain the old static
// card. The marker is removed once the deployed edit-source is gone.
export async function rememberDeletion(id: string) {
  try {
    await set(id, { time: Date.now() }, deletedStore);
    changedLocally();
    return true;
  } catch {
    return false;
  }
}

type Deletion = { time: number };

async function currentDeletion(id: string) {
  try {
    const record = await get<Deletion>(id, deletedStore);
    if (!record) return;
    if (Date.now() - record.time < lifetime) return record;
    await del(id, deletedStore);
  } catch {
    /* Storage disabled. */
  }
}

async function forgetDeletion(id: string, time: number) {
  try {
    const record = await get<Deletion>(id, deletedStore);
    if (record?.time === time) await del(id, deletedStore);
  } catch {
    /* Keep hiding the card until the marker expires. */
  }
}

function watchDeletion(id: string, record: Deletion, signal: AbortSignal) {
  let timer: number;
  async function check() {
    if (signal.aborted) return;
    try {
      if (!document.hidden) {
        const current = await get<Deletion>(id, deletedStore);
        if (!current || current.time !== record.time) return;
        const response = await fetch(
          "/edit-source/" + encodeURIComponent(id) + ".json",
          { cache: "no-store", redirect: "error", signal }
        );
        if (response.status === 404) {
          await forgetDeletion(id, record.time);
          if (!signal.aborted) location.reload();
          return;
        }
      }
    } catch {
      /* Deployment or network not ready; keep the local card hidden. */
    }
    if (!signal.aborted && Date.now() - record.time < lifetime) {
      timer = window.setTimeout(check, 15000);
    }
  }
  signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  void check();
}

export async function hideDeletedCards(signal: AbortSignal) {
  const ids = await keys<string>(deletedStore).catch(() => []);
  for (const id of ids) {
    if (signal.aborted) return;
    const record = await currentDeletion(id);
    if (!record) continue;
    for (const item of document.querySelectorAll<HTMLElement>(
      "[data-card-id]"
    )) {
      if (item.dataset.cardId === id) item.hidden = true;
    }
    void removeLocalPost(id);
    watchDeletion(id, record, signal);
  }
}

async function forget(post: Copy) {
  // A slower poll must never discard a later edit from this browser.
  return store(
    "readwrite",
    db =>
      new Promise<boolean>((resolve, reject) => {
        const req = db.get(post.id);
        let removed = false;
        req.onsuccess = () => {
          if (req.result?.time === post.time) {
            db.delete(post.id);
            removed = true;
          }
        };
        db.transaction.oncomplete = () => resolve(removed);
        db.transaction.onabort = () => reject(db.transaction.error);
      })
  );
}

export function watchDeployment(
  post: Copy,
  signal: AbortSignal,
  ready: () => void
) {
  let timer: number;
  async function check() {
    if (signal.aborted) return;
    try {
      if (!document.hidden) {
        const current = await localPost(post.id);
        // A newer save replaces this copy; its own watcher will take over.
        if (!current) {
          ready();
          return;
        }
        if (current.time !== post.time) return;
        const deployedAt = await latestDeployment(signal);
        if (
          Number.isFinite(deployedAt) &&
          deployedAt >= post.time &&
          deployedAt < post.time + lifetime
        ) {
          await forget(post);
          if (!signal.aborted && !(await localPost(post.id))) ready();
          return;
        }
        const response = await fetch("/edit-source/" + post.id + ".json", {
          cache: "no-store",
          redirect: "error",
          signal,
        });
        const info = response.ok ? await response.json() : null;
        const body = info?.body ?? null;
        // Existing articles must wait for the header (title/description/tags)
        // too: a metadata-only publish has the same body as the old deployment.
        if (
          post.source
            ? info?.header === post.source.header && body === post.body
            : body === post.body || (post.created && body === "\n" + post.body)
        ) {
          await forget(post);
          if (!signal.aborted && !(await localPost(post.id))) ready();
          return;
        }
      }
    } catch {
      /* Keep the local copy while the deployment or network is unavailable. */
    }
    if (!signal.aborted && Date.now() - post.time < lifetime)
      timer = window.setTimeout(check, 15000);
  }
  signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  void check();
}

export async function showLocalPosts(
  section: HTMLElement,
  signal: AbortSignal
) {
  const list = section.querySelector("ul")!;
  window.addEventListener(
    "storage",
    e => {
      if (e.key === "wingsluo-post-change" && location.pathname === "/")
        location.reload();
    },
    { signal }
  );
  const template = section.querySelector("template")!;
  void hideDeletedCards(signal);
  const deletedIds = new Set<string>();
  for (const id of await keys<string>(deletedStore).catch(() => [])) {
    if (await currentDeletion(id)) deletedIds.add(id);
  }
  const ids = await keys<string>(store).catch(() => []);
  const deployedAt = await latestDeployment(signal);
  const saved = await Promise.all(ids.map(localPost));
  const copies: Copy[] = [];
  for (const post of saved) {
    if (!post || deletedIds.has(post.id)) continue;
    // A newer deployment may contain a corrected or further-edited version
    // than a cached preview. Time, unlike exact body equality, still tells us
    // that deployment has moved past this local copy.
    if (Number.isFinite(deployedAt) && deployedAt >= post.time) {
      await forget(post);
      continue;
    }
    copies.push(post);
  }
  if (signal.aborted) return;
  for (const post of copies.sort((a, b) => b.time - a.time)) {
    const row = template.content.firstElementChild!.cloneNode(
      true
    ) as HTMLElement;
    const link = row.querySelector("a")!;
    link.textContent = post.title;
    link.href = post.created ? previewUrl(post.id) : post.url;
    // Older saved copies held a body excerpt at the top level; their metadata
    // still has the authored description.
    row.querySelector("[data-description]")!.textContent =
      post.meta?.description ?? post.description;
    row.querySelector("time")!.textContent =
      new Date(post.time).toLocaleString("zh-CN", {
        month: "numeric",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }) + " · 本机可见，正在同步";
    for (const item of document.querySelectorAll<HTMLElement>(
      "[data-card-id]"
    )) {
      if (item.dataset.cardId === post.id) item.hidden = true;
    }
    list.append(row);
    section.hidden = false;
    watchDeployment(post, signal, () => location.reload());
  }
}

document.addEventListener("submit", event => {
  const form = event.target;
  if (
    form instanceof HTMLFormElement &&
    form.getAttribute("action") === "/_access/logout"
  ) {
    event.preventDefault();
    void Promise.all([
      clear(store).catch(() => {}),
      clearEdits(),
      clear(deletedStore).catch(() => {}),
    ]).finally(() => form.submit());
  }
});

let deletionController: AbortController | undefined;
document.addEventListener("astro:before-swap", () =>
  deletionController?.abort()
);
document.addEventListener("astro:page-load", () => {
  deletionController?.abort();
  deletionController = new AbortController();
  void hideDeletedCards(deletionController.signal);
});
