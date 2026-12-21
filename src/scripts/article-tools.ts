import type { createEditor } from "./markdown-editor";
import { composer, DraftError } from "./drafts";
import { forgetEdit, localEdit, rememberEdit } from "./edit-drafts";
import { localPost, remember, watchDeployment } from "./local-posts";

type Source = { path: string; body: string; header: string };
// Compose pages autosave to the shared draft box: shortly after typing stops,
// or at least every 15 seconds while typing continues.
const AUTOSAVE_IDLE = 2000;
const AUTOSAVE_MAX_WAIT = 15000;
function anchorFor(article: HTMLElement) {
  const items = (root: HTMLElement) =>
    Array.from(root.querySelectorAll("h1,h2,h3,h4,h5,h6,p,li,img,pre"));
  const key = (el: Element) =>
    el instanceof HTMLImageElement
      ? el.src
      : el.textContent?.trim().replace(/#$/, "").trim().slice(0, 32);
  const current = items(article).find(
    el =>
      el.getBoundingClientRect().bottom > 0 &&
      el.getBoundingClientRect().top < innerHeight &&
      key(el)
  );
  if (!current) return;
  const y = current.getBoundingClientRect().top;
  const label = key(current);
  return (next: HTMLElement) => {
    const match = items(next).find(el => key(el) === label);
    if (match)
      window.scrollBy({
        top: match.getBoundingClientRect().top - y,
        behavior: "instant",
      });
  };
}

export function initArticleEditor(root: HTMLElement) {
  const controller = new AbortController();
  const { signal } = controller;
  const article = document.getElementById("article");
  const writing = root.hasAttribute("data-compose") ? composer() : null;
  const mount = root.querySelector<HTMLElement>("[data-document]")!;
  const button = (name: string) =>
    root.querySelector<HTMLButtonElement>("[data-" + name + "]")!;
  const toggle = button("toggle"),
    save = button("save"),
    photo = button("photo"),
    discard = button("discard");
  const bar = root.querySelector<HTMLElement>(".bar")!;
  const picker = root.querySelector("input")!;
  const status = root.querySelector("p")!;
  let source: Source;
  let session: ReturnType<typeof createEditor> | undefined;
  let editing = false,
    busy = false,
    dirty = false,
    published = false;
  let position = 0;
  let timer: number;
  let autoTimer: number | undefined;
  let autoRunning: Promise<void> | null = null;
  let autoStopped = false;
  let autoRetry = 0;
  let firstDirty = 0;
  let revision = 0;
  let localTimer: number | undefined;
  let localSavedRevision = 0;
  // Body that the next publish must use as `original` for the version check.
  let original = "";
  const writingLabel = () => document.querySelector("[data-writing]")!;
  const say = (text: string, delay = 4500) => {
    clearTimeout(timer);
    status.textContent = text;
    if (delay)
      timer = window.setTimeout(() => (status.textContent = ""), delay);
  };
  const keyboard = () => {
    const v = window.visualViewport;
    root.style.setProperty(
      "--keyboard",
      (editing && v ? Math.max(0, innerHeight - v.height - v.offsetTop) : 0) +
        "px"
    );
  };
  window.visualViewport?.addEventListener("resize", keyboard, { signal });
  window.visualViewport?.addEventListener("scroll", keyboard, { signal });
  const lock = (value: boolean) => {
    busy = value;
    for (const b of root.querySelectorAll("button")) b.disabled = value;
    save.disabled = value || (!dirty && !writing);
    if (writing) writing.fields.inert = value;
    mount.inert = value;
    if (!value && writing && dirty && !autoStopped && !published)
      scheduleAuto();
    else if (!value && !writing && dirty && localSavedRevision < revision)
      scheduleLocal();
  };
  function scheduleAuto(delay?: number) {
    if (!writing || !session || autoStopped || published || signal.aborted)
      return;
    clearTimeout(autoTimer);
    autoTimer = window.setTimeout(
      () => void runAuto(),
      Math.max(
        0,
        delay ??
          Math.min(AUTOSAVE_IDLE, firstDirty + AUTOSAVE_MAX_WAIT - Date.now())
      )
    );
  }
  async function runAuto() {
    autoTimer = undefined;
    if (
      !writing ||
      !session ||
      busy ||
      autoRunning ||
      autoStopped ||
      published ||
      signal.aborted
    )
      return;
    const info = writing.metadata();
    const body = session.serialize();
    // Opening a blank /write/ page must not leave an empty draft behind.
    if (!info.title && !info.tags.trim() && !info.description && !body.trim())
      return;
    const seq = revision;
    autoRunning = (async () => {
      let retry = false;
      writingLabel().textContent = "正在自动保存…";
      try {
        await writing.saveDraft(body, session!.images());
        if (signal.aborted || published) return;
        autoRetry = 0;
        // Keep the unsaved state if typing continued during the request.
        if (seq === revision) {
          dirty = false;
          firstDirty = 0;
        } else firstDirty = Date.now();
        writingLabel().textContent =
          "已自动保存 " +
          new Date().toLocaleTimeString("zh-CN", {
            hour: "2-digit",
            minute: "2-digit",
          });
      } catch (e) {
        if (signal.aborted || published) return;
        writingLabel().textContent = "未保存";
        say((e as Error).message, 8000);
        const code = e instanceof DraftError ? e.status : undefined;
        if (code === undefined || code === 429 || code >= 500) {
          autoRetry = Math.min(30000, autoRetry ? autoRetry * 2 : 5000);
          retry = true;
        } else {
          // Conflicts, an expired login and oversized drafts need the author's
          // attention; retrying automatically would only repeat the same error.
          autoStopped = true;
          writingLabel().textContent = "自动保存已暂停";
        }
      } finally {
        autoRunning = null;
        if (dirty && !autoStopped && !busy && !published && !signal.aborted)
          scheduleAuto(retry ? autoRetry : undefined);
      }
    })();
    await autoRunning;
  }
  function scheduleLocal() {
    if (writing || !session || signal.aborted) return;
    clearTimeout(localTimer);
    localTimer = window.setTimeout(
      () => void saveLocal(),
      Math.max(
        0,
        Math.min(AUTOSAVE_IDLE, firstDirty + AUTOSAVE_MAX_WAIT - Date.now())
      )
    );
  }
  async function saveLocal() {
    localTimer = undefined;
    if (writing || !session || busy || !dirty || signal.aborted) return;
    const seq = revision;
    const body = session.serialize();
    if (body === original) {
      // Editing back to the published body leaves nothing recoverable to keep.
      const removed = await forgetEdit(root.dataset.id!);
      if (signal.aborted || seq !== revision) return;
      if (!removed) {
        say("无法清除本机草稿，请手动保存或导出备份。", 8000);
        return;
      }
      dirty = false;
      localSavedRevision = seq;
      firstDirty = 0;
      save.disabled = true;
      discard.hidden = true;
      return;
    }
    const saved = await rememberEdit(root.dataset.id!, {
      base: original,
      body,
      images: session.images(),
      time: Date.now(),
    });
    if (signal.aborted) return;
    // A manual publish may have finished while IndexedDB was writing.
    if (!dirty) return;
    if (!saved) {
      say("无法自动保存到本机，请手动保存或导出备份。", 8000);
      return;
    }
    localSavedRevision = Math.max(localSavedRevision, seq);
    if (seq !== revision) {
      firstDirty = Date.now();
      scheduleLocal();
      return;
    }
    firstDirty = 0;
    say("已自动保存到本机", 2200);
  }
  const changed = () => {
    if (!session) return;
    dirty = true;
    revision++;
    if (!firstDirty) firstDirty = Date.now();
    if (writing) {
      writingLabel().textContent = autoStopped ? "自动保存已暂停" : "未保存";
      scheduleAuto();
    } else {
      scheduleLocal();
      if (editing) discard.hidden = false;
    }
    save.disabled = busy;
    if (!autoStopped) say("");
  };
  const insert = async (files: File[], at: number) => {
    if (!session || !files.length || busy || !editing) return;
    lock(true);
    say("正在处理图片…", 0);
    try {
      await session.insert(files, at);
      say("");
    } catch (e) {
      say(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "无法读取这张图片，请换用 JPG 或 PNG。"
      );
    } finally {
      lock(false);
    }
  };
  const mode = (on: boolean) => {
    editing = on;
    const active = on || dirty || published || !!writing;
    if (article && article.hidden !== active) {
      const restore = anchorFor(active ? article : mount);
      article.hidden = active;
      mount.hidden = !active;
      restore?.(active ? mount : article);
    }
    session?.editor.setEditable(on, false);
    if (writing) {
      mount.hidden = false;
      writing.fields.inert = !on;
    }
    toggle.title = on ? "返回阅读" : "编辑文章";
    toggle.setAttribute("aria-label", toggle.title);
    toggle.setAttribute("aria-pressed", String(on));
    root.toggleAttribute("data-active", active);
    root.toggleAttribute("data-editing", on);
    photo.hidden = bar.hidden = !on;
    if (!writing) discard.hidden = !on || !dirty;
    keyboard();
    if (!on && dirty) say("正在预览未保存的草稿，重新编辑可发布。");
  };
  toggle.onclick = async () => {
    if (session) {
      mode(!editing);
      return;
    }
    lock(true);
    say("正在加载编辑器…", 0);
    try {
      if (writing) {
        const [module, draft] = await Promise.all([
          import("./markdown-editor"),
          writing.load(),
        ]);
        if (signal.aborted) return;
        root.dataset.id = writing.id;
        session = module.createEditor(
          mount,
          draft.body,
          writing.id,
          changed,
          insert,
          draft.images
        );
        writing.fields.addEventListener("input", changed, { signal });
        mode(true);
        say("");
        return;
      }
      const [module, response, available, cached, stored] = await Promise.all([
        import("./markdown-editor"),
        fetch("/edit-source/" + root.dataset.id + ".json", {
          cache: "no-store",
          signal,
        }),
        fetch("/_access/edit", {
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(6000),
        })
          .then(r => r.status === 204)
          .catch(() => false),
        localPost(root.dataset.id!),
        localEdit(root.dataset.id!),
      ]);
      if (!response.ok || response.redirected)
        throw new Error("加载失败，请刷新并确认登录状态。");
      source = await response.json();
      if (signal.aborted) return;
      if (cached) source.body = cached.body;
      original = source.body;
      const folder = source.path.slice("src/content/posts/".length, -3);
      const draft = stored && stored.body !== source.body ? stored : undefined;
      if (stored && !draft) void forgetEdit(root.dataset.id!);
      if (draft) {
        // Send the body this local draft started from, not the newer deployed
        // body, so publishing a stale draft is rejected by the version check.
        original = draft.base;
        session = module.createEditor(
          mount,
          draft.body,
          folder,
          changed,
          insert,
          { ...(cached?.images ?? {}), ...draft.images }
        );
        if (cached) session.markPublished(Object.keys(cached.images ?? {}));
        dirty = true;
        revision = 0;
        localSavedRevision = 0;
        firstDirty = 0;
        save.hidden = !available;
        mode(true);
        say(
          draft.base === source.body
            ? "已恢复上次未保存的修改，可继续编辑并发布。"
            : "已恢复本机旧草稿，但线上正文已有更新；请先导出备份，再点右侧垃圾桶放弃草稿并刷新核对。",
          0
        );
        return;
      }
      session = module.createEditor(
        mount,
        source.body,
        folder,
        changed,
        insert,
        cached?.images
      );
      if (cached) session.markPublished();
      save.hidden = !available;
      mode(true);
      say(available ? "" : "发布服务不可用，请导出 Markdown 保存修改。");
    } catch (e) {
      say(e instanceof Error ? e.message : "加载编辑器失败。");
    } finally {
      lock(false);
    }
  };
  // Keep ProseMirror's selection when toolbar controls or the OS picker take focus.
  root
    .querySelectorAll("button")
    .forEach(b => (b.onmousedown = e => e.preventDefault()));
  photo.onclick = () => {
    const { selection } = session!.editor.state;
    position = selection.head;
    picker.value = "";
    picker.click();
  };
  picker.onchange = () => void insert(Array.from(picker.files ?? []), position);
  discard.onclick = async () => {
    if (writing || !session || busy || !dirty) return;
    if (!confirm("放弃尚未发布的修改，恢复为最近一次保存或发布的版本？"))
      return;
    clearTimeout(localTimer);
    lock(true);
    const removed = await forgetEdit(root.dataset.id!);
    if (removed) {
      // The local copy is gone, so leaving needs no unsaved-changes prompt.
      dirty = false;
      localSavedRevision = revision;
      firstDirty = 0;
      location.reload();
      return;
    }
    lock(false);
    say("无法清除本机草稿，请稍后重试。", 8000);
  };
  button("bold").onclick = () =>
    session?.editor.chain().focus().toggleBold().run();
  button("heading").onclick = () =>
    session?.editor.chain().focus().toggleHeading({ level: 2 }).run();
  button("undo").onclick = () => session?.editor.chain().focus().undo().run();
  button("export").onclick = () => {
    const link = document.createElement("a");
    link.download = writing
      ? writing.id + ".md"
      : source.path.split("/").pop()!;
    link.href = URL.createObjectURL(
      new Blob(
        [writing?.exportHeader() ?? source.header, session!.exportText()],
        {
          type: "text/markdown",
        }
      )
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  const submitNew = async (publish: boolean) => {
    if (!session || !writing || busy) return;
    lock(true);
    clearTimeout(autoTimer);
    say(publish ? "正在提交文章和图片…" : "正在保存草稿…", 0);
    try {
      // The manual action must use the draft version returned by the autosave.
      if (autoRunning) await autoRunning;
      if (signal.aborted) return;
      await writing.save(
        session.serialize(),
        session.images(),
        publish,
        session.editor.getText()
      );
      dirty = false;
      firstDirty = 0;
      autoRetry = 0;
      if (publish) {
        published = true;
        mode(false);
        toggle.hidden = true;
        say("");
      } else say("草稿已保存，可在草稿箱继续编辑。");
    } catch (e) {
      say((e as Error).message, 8000);
    } finally {
      lock(false);
    }
  };
  save.onclick = async () => {
    if (writing) return submitNew(true);
    if (!session || busy || !dirty) return;
    const body = session.serialize();
    if (!body.trim()) {
      say("正文不能为空。");
      return;
    }
    if (body === original) {
      dirty = false;
      localSavedRevision = revision;
      firstDirty = 0;
      save.disabled = true;
      discard.hidden = true;
      clearTimeout(localTimer);
      void forgetEdit(root.dataset.id!);
      say("正文未修改。");
      return;
    }
    lock(true);
    clearTimeout(localTimer);
    say("正在提交文章和图片…", 0);
    try {
      const result = await fetch("/_access/edit", {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: root.dataset.id,
          original,
          body,
          images: session.images(),
        }),
      });
      if (result.status === 204) {
        const cached = await remember({
          id: root.dataset.id!,
          source: { path: source.path, header: source.header },
          title: document.querySelector("main h1")!.textContent!.trim(),
          description: session.editor
            .getText()
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 120),
          url: location.pathname,
          created: false,
          body,
          images: session.previewImages(),
        });
        session.markPublished();
        dirty = false;
        published = true;
        localSavedRevision = revision;
        firstDirty = 0;
        original = body;
        source.body = body;
        void forgetEdit(root.dataset.id!);
        mode(false);
        say(
          cached
            ? "已提交，首页已显示本机版本。"
            : "已提交，本机存储不可用，请等待部署。"
        );
      } else {
        const messages: Record<number, string> = {
          400: "图片或正文格式有误，请检查后重试。",
          401: "登录已过期，请先导出备份。",
          403: "没有发布权限，请重新登录。",
          409: "文章版本已变化，请先导出备份，再点右侧垃圾桶放弃草稿并刷新核对。",
          413: "内容过大，请减少图片数量。",
          429: "正在发布其他文章，请稍后再试。",
        };
        say(messages[result.status] ?? "发布服务不可用，请导出备份。", 8000);
      }
    } catch {
      say("未确认提交结果，请先导出备份。");
    } finally {
      lock(false);
    }
  };
  if (writing) {
    button("draft").onclick = () => submitNew(false);
    toggle.click();
  } else {
    void Promise.all([
      localPost(root.dataset.id!),
      localEdit(root.dataset.id!),
    ]).then(async ([cached, stored]) => {
      if ((!cached && !stored) || signal.aborted || busy || session) return;
      lock(true);
      try {
        const { createEditor } = await import("./markdown-editor");
        if (signal.aborted) return;
        if (cached) {
          if (!cached.source) return;
          source = { ...cached.source, body: cached.body };
        } else {
          // A local edit draft can outlive the 24-hour local preview cache.
          const response = await fetch(
            "/edit-source/" + root.dataset.id + ".json",
            {
              cache: "no-store",
              signal,
            }
          );
          if (!response.ok || response.redirected) return;
          source = await response.json();
          if (signal.aborted) return;
        }
        original = source.body;
        const folder = source.path.slice("src/content/posts/".length, -3);
        const draft =
          stored && stored.body !== source.body ? stored : undefined;
        if (stored && !draft) void forgetEdit(root.dataset.id!);
        if (!cached && !draft) return;
        let images = cached?.images ?? {};
        if (draft) images = { ...(cached?.images ?? {}), ...draft.images };
        const body = draft?.body ?? cached!.body;
        session = createEditor(mount, body, folder, changed, insert, images);
        // Photos from the local preview cache were already submitted; only the
        // draft's own new photos still need to be published.
        if (cached) session.markPublished(Object.keys(cached.images ?? {}));
        if (draft) {
          original = draft.base;
          dirty = true;
          revision = 0;
          localSavedRevision = 0;
          firstDirty = 0;
        }
        if (cached) published = true;
        if (draft) {
          mode(true);
          say(
            draft.base === source.body
              ? "已恢复上次未保存的修改，可继续编辑并发布。"
              : "已恢复本机旧草稿，但线上正文已有更新；请先导出备份，再点右侧垃圾桶放弃草稿并刷新核对。",
            0
          );
        } else {
          mode(false);
          say("本机预览 · 正在同步");
        }
        if (cached?.source)
          watchDeployment(cached, signal, () => {
            if (!dirty && !editing && !busy) location.reload();
          });
      } catch {
        if (!signal.aborted) say("无法加载本机草稿或预览，请稍后重试。");
      } finally {
        lock(false);
      }
    });
  }
  window.addEventListener(
    "beforeunload",
    e => {
      if (dirty && (writing || localSavedRevision < revision))
        e.preventDefault();
    },
    { signal }
  );
  document.addEventListener(
    "astro:before-preparation",
    e => {
      if (
        dirty &&
        (writing || localSavedRevision < revision) &&
        !confirm("离开会丢失未保存的修改，确定离开吗？")
      )
        e.preventDefault();
    },
    { signal }
  );
  return () => {
    controller.abort();
    clearTimeout(timer);
    clearTimeout(autoTimer);
    clearTimeout(localTimer);
    session?.editor.destroy();
  };
}
