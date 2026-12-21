import { clear, createStore, get, keys, set } from "idb-keyval";
import { clearEdits } from "./edit-drafts";

type Post = {
  id: string;
  title: string;
  description: string;
  body: string;
  images: Record<string, string>;
  url: string;
  created: boolean;
  source?: { path: string; header: string };
};
type Copy = Post & { time: number };
const store = createStore("wingsluo-published", "posts");
const lifetime = 24 * 60 * 60 * 1000;
export const previewUrl = (id: string) =>
  "/preview/?id=" + encodeURIComponent(id);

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
        const response = await fetch("/edit-source/" + post.id + ".json", {
          cache: "no-store",
          redirect: "error",
          signal,
        });
        const body = response.ok ? (await response.json()).body : null;
        if (body === post.body || (post.created && body === "\n" + post.body)) {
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
  const ids = await keys<string>(store).catch(() => []);
  const copies = (await Promise.all(ids.map(localPost))).filter(
    (p): p is Copy => !!p
  );
  if (signal.aborted) return;
  for (const post of copies.sort((a, b) => b.time - a.time)) {
    const row = template.content.firstElementChild!.cloneNode(
      true
    ) as HTMLElement;
    const link = row.querySelector("a")!;
    link.textContent = post.title;
    link.href = post.created ? previewUrl(post.id) : post.url;
    row.querySelector("p")!.textContent = post.description;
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
    void Promise.all([clear(store).catch(() => {}), clearEdits()]).finally(() =>
      form.submit()
    );
  }
});
