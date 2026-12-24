import type { createEditor, EditorImageInfo } from "./markdown-editor";
import { composer, DraftError } from "./drafts";
import { forgetEdit, localEdit, rememberEdit } from "./edit-drafts";
import { createPreviewToc } from "./live-toc";
import {
  localPost,
  remember,
  rememberDeletion,
  removeLocalPost,
  watchDeployment,
} from "./local-posts";

type Source = {
  path: string;
  body: string;
  header: string;
  title?: string;
  description?: string;
  tags?: string[];
  imageInfo?: Record<string, EditorImageInfo>;
};
type StoredEdit = NonNullable<Awaited<ReturnType<typeof localEdit>>>;
// Compose pages autosave to the shared draft box: shortly after typing stops,
// or at least every 15 seconds while typing continues.
const AUTOSAVE_IDLE = 2000;
const AUTOSAVE_MAX_WAIT = 15000;
function headerWithMeta(
  header: string,
  updates: { title?: string; description?: string; tags?: string[] }
) {
  const lines = header.match(/[^\n]*\n|[^\n]+$/g) ?? [header];
  if (
    lines.length < 3 ||
    lines[0].trim() !== "---" ||
    lines[lines.length - 1].trim() !== "---"
  )
    return header;
  const fields: [string | null, string[]][] = [];
  for (const line of lines.slice(1, -1)) {
    const match = /^([A-Za-z_][A-Za-z0-9_-]*):/.exec(line);
    if (match) fields.push([match[1], [line]]);
    else if (fields.length) fields[fields.length - 1][1].push(line);
    else fields.push([null, [line]]);
  }
  const replacements: Record<string, string> = {};
  if (updates.title !== undefined)
    replacements.title = "title: " + JSON.stringify(updates.title) + "\n";
  if (updates.description !== undefined)
    replacements.description =
      "description: " + JSON.stringify(updates.description) + "\n";
  if (updates.tags !== undefined)
    replacements.tags = "tags: " + JSON.stringify(updates.tags) + "\n";
  const output: string[] = [];
  const seen = new Set<string>();
  for (const [key, block] of fields) {
    if (key && Object.hasOwn(replacements, key)) {
      if (!seen.has(key)) {
        output.push(replacements[key]);
        seen.add(key);
      }
    } else output.push(...block);
  }
  for (const key of ["title", "description", "tags"]) {
    if (Object.hasOwn(replacements, key) && !seen.has(key))
      output.push(replacements[key]);
  }
  return lines[0] + output.join("") + lines[lines.length - 1];
}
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
    discard = button("discard"),
    remove = button("delete");
  const metaBox = root.querySelector<HTMLElement>("[data-meta]")!;
  const titleInput = root.querySelector<HTMLInputElement>("[data-title]")!;
  const descriptionInput =
    root.querySelector<HTMLTextAreaElement>("[data-description]")!;
  const tagsInput = root.querySelector<HTMLInputElement>("[data-tags]")!;
  const bar = root.querySelector<HTMLElement>(".bar")!;
  const picker = root.querySelector<HTMLInputElement>('input[type="file"]')!;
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
  let originalHeader = "";
  let originalTitle = "";
  let originalDescription = "";
  let originalTags: string[] = [];
  const writingLabel = () => document.querySelector("[data-writing]")!;
  const toc =
    !writing && root.hasAttribute("data-toc")
      ? createPreviewToc(mount, true)
      : undefined;
  const tagsEqual = (a: string[], b: string[]) =>
    a.length === b.length && a.every((tag, index) => tag === b[index]);
  const readTags = (value: string) =>
    Array.from(
      new Set(
        value
          .split(/[,，]/)
          .map(tag => tag.trim())
          .filter(Boolean)
      )
    );
  const readMeta = () => ({
    title: titleInput.value.trim(),
    description: descriptionInput.value.trim(),
    tags: readTags(tagsInput.value),
  });
  const showTitle = (title: string) => {
    const heading = document.querySelector<HTMLElement>("main h1");
    if (!writing && heading && title) heading.textContent = title;
  };
  const setMetaBaseline = (
    title: string,
    description: string,
    tags: string[]
  ) => {
    originalTitle = title;
    originalDescription = description;
    originalTags = [...tags];
    titleInput.value = title;
    descriptionInput.value = description;
    tagsInput.value = tags.join(", ");
  };
  const draftIsRedundant = (
    draft: StoredEdit,
    body: string,
    title: string,
    description: string,
    tags: string[]
  ) =>
    draft.body === body &&
    (draft.title === undefined || draft.title === title) &&
    (draft.description === undefined ||
      (draft.description === description && tagsEqual(draft.tags ?? [], tags)));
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
    else metaBox.inert = value;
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
      try {
        await writing.saveDraft(body, session!.images());
        if (signal.aborted || published) return;
        autoRetry = 0;
        // Keep the unsaved state if typing continued during the request.
        if (seq === revision) {
          dirty = false;
          firstDirty = 0;
        } else firstDirty = Date.now();
      } catch (e) {
        if (signal.aborted || published) return;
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
    const meta = readMeta();
    if (
      body === original &&
      meta.title === originalTitle &&
      meta.description === originalDescription &&
      tagsEqual(meta.tags, originalTags)
    ) {
      // Editing back to the published values leaves nothing recoverable to keep.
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
      titleInput.value = meta.title;
      descriptionInput.value = meta.description;
      tagsInput.value = meta.tags.join(", ");
      return;
    }
    const saved = await rememberEdit(root.dataset.id!, {
      base: original,
      baseHeader: originalHeader,
      baseTitle: originalTitle,
      baseDescription: originalDescription,
      baseTags: [...originalTags],
      body,
      title: meta.title,
      description: meta.description,
      tags: meta.tags,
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
  }
  const changed = () => {
    if (!session) return;
    dirty = true;
    revision++;
    if (!firstDirty) firstDirty = Date.now();
    if (writing) {
      scheduleAuto();
    } else {
      scheduleLocal();
      if (editing) discard.hidden = false;
      // Rebuild the outline only when heading text, order or nesting changes.
      toc?.sync();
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
      // Locking makes the editor inert, which drops its DOM focus while the
      // image is prepared. Return to the selection after the inserted images
      // so Enter immediately continues on the next line.
      if (editing && session && !session.editor.isDestroyed)
        session.editor.commands.focus();
    }
  };
  const mode = (on: boolean) => {
    const wasEditing = editing;
    const active = on || dirty || published || !!writing;
    // Metadata fields sit above the editor body. Measure the visible content
    // before toggling them (and before swapping the article for the editor),
    // then restore the same reading anchor after the new layout exists.
    let anchorSource: HTMLElement | undefined;
    if (article) {
      if (article.hidden !== active) anchorSource = active ? article : mount;
      else if (active && wasEditing !== on) anchorSource = mount;
    }
    const restore = anchorSource ? anchorFor(anchorSource) : undefined;
    if (!writing) metaBox.hidden = !on;
    if (article && article.hidden !== active) {
      article.hidden = active;
      mount.hidden = !active;
    }
    if (restore) restore(active ? mount : (article ?? mount));
    editing = on;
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
    if (toc) {
      if (on) toc.close();
      if (active) toc.sync();
      else toc.restore();
    }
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
      if (cached) {
        source.body = cached.body;
        if (cached.source) source.header = cached.source.header;
        source.title =
          cached.meta?.title ??
          cached.source?.title ??
          source.title ??
          cached.title;
        if (cached.meta) {
          source.description = cached.meta.description;
          source.tags = cached.meta.tags;
        }
      }
      original = source.body;
      originalHeader = source.header;
      const folder = source.path.slice("src/content/posts/".length, -3);
      const deployedTitle = source.title ?? "";
      const deployedDescription = source.description ?? "";
      const deployedTags = source.tags ?? [];
      const draft =
        stored &&
        !draftIsRedundant(
          stored,
          source.body,
          deployedTitle,
          deployedDescription,
          deployedTags
        )
          ? stored
          : undefined;
      if (stored && !draft) void forgetEdit(root.dataset.id!);
      if (draft) {
        // Send the body this local draft started from, not the newer deployed
        // body, so publishing a stale draft is rejected by the version check.
        original = draft.base;
        originalHeader = draft.baseHeader ?? source.header;
        originalTitle = draft.baseTitle ?? deployedTitle;
        originalDescription = draft.baseDescription ?? deployedDescription;
        originalTags = [...(draft.baseTags ?? deployedTags)];
        titleInput.value = draft.title ?? originalTitle;
        descriptionInput.value = draft.description ?? originalDescription;
        tagsInput.value = (draft.tags ?? originalTags).join(", ");
        showTitle(titleInput.value);
        const compatible =
          draft.base === source.body &&
          (draft.baseHeader === undefined ||
            draft.baseHeader === source.header) &&
          (draft.baseTitle === undefined ||
            draft.baseTitle === deployedTitle) &&
          (draft.baseDescription === undefined ||
            draft.baseDescription === deployedDescription) &&
          (draft.baseTags === undefined ||
            tagsEqual(draft.baseTags, deployedTags));
        session = module.createEditor(
          mount,
          draft.body,
          folder,
          changed,
          insert,
          { ...(cached?.images ?? {}), ...draft.images },
          source.imageInfo
        );
        if (cached) session.markPublished(Object.keys(cached.images ?? {}));
        dirty = true;
        revision = 0;
        localSavedRevision = 0;
        firstDirty = 0;
        save.hidden = !available;
        mode(true);
        say(
          compatible
            ? "已恢复上次未保存的修改，可继续编辑并发布。"
            : "已恢复本机旧草稿，但线上正文已有更新；请先导出备份，再点右侧垃圾桶放弃草稿并刷新核对。",
          0
        );
        return;
      }
      setMetaBaseline(deployedTitle, deployedDescription, deployedTags);
      showTitle(deployedTitle);
      session = module.createEditor(
        mount,
        source.body,
        folder,
        changed,
        insert,
        cached?.images,
        source.imageInfo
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
  if (!writing) {
    titleInput.addEventListener(
      "input",
      () => {
        showTitle(titleInput.value.trim());
        changed();
      },
      { signal }
    );
    descriptionInput.addEventListener("input", changed, { signal });
    tagsInput.addEventListener("input", changed, { signal });
  }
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
  remove.onclick = async () => {
    if (writing || !session || busy) return;
    const title =
      document.querySelector("main h1")?.textContent?.trim() || "这篇文章";
    if (
      !confirm(
        "确定删除《" +
          title +
          "》吗？删除后文章会从网站移除，无法恢复，未发布的修改也会丢失。"
      )
    )
      return;
    clearTimeout(localTimer);
    lock(true);
    say("正在删除文章…", 0);
    try {
      const result = await fetch("/_access/edit", {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete_post",
          id: root.dataset.id,
          original,
          originalHeader,
        }),
      });
      if (result.ok) {
        dirty = false;
        firstDirty = 0;
        localSavedRevision = revision;
        await Promise.all([
          forgetEdit(root.dataset.id!),
          removeLocalPost(root.dataset.id!),
          rememberDeletion(root.dataset.id!),
        ]);
        location.href = "/";
        return;
      }
      const messages: Record<number, string> = {
        400: "删除请求格式有误，请刷新后重试。",
        401: "登录已过期，请重新登录后再删除。",
        403: "没有删除权限，请重新登录。",
        404: "文章已不存在，请刷新核对。",
        409: "文章版本已变化，请先导出备份，刷新核对后再删除。",
        413: "内容过大，无法删除。",
        429: "有人正在保存或发布，请稍后再删除。",
      };
      say(messages[result.status] ?? "删除服务不可用，请稍后重试。", 8000);
    } catch {
      say("未确认删除结果，请刷新首页核对后再试。", 8000);
    } finally {
      lock(false);
    }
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
    let header = writing?.exportHeader() ?? source.header;
    if (!writing) {
      const meta = readMeta();
      const updates: {
        title?: string;
        description?: string;
        tags?: string[];
      } = {};
      if (meta.title !== originalTitle) updates.title = meta.title;
      if (meta.description !== originalDescription)
        updates.description = meta.description;
      if (!tagsEqual(meta.tags, originalTags)) updates.tags = meta.tags;
      header = headerWithMeta(header, updates);
    }
    link.href = URL.createObjectURL(
      new Blob([header, session!.exportText()], {
        type: "text/markdown",
      })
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
    const meta = readMeta();
    if (!meta.title) {
      say("标题不能为空。");
      titleInput.focus();
      return;
    }
    const changeTitle = meta.title !== originalTitle;
    const changeDescription = meta.description !== originalDescription;
    const changeTags = !tagsEqual(meta.tags, originalTags);
    if (
      body === original &&
      !changeTitle &&
      !changeDescription &&
      !changeTags
    ) {
      dirty = false;
      localSavedRevision = revision;
      firstDirty = 0;
      save.disabled = true;
      discard.hidden = true;
      clearTimeout(localTimer);
      void forgetEdit(root.dataset.id!);
      titleInput.value = meta.title;
      descriptionInput.value = meta.description;
      tagsInput.value = meta.tags.join(", ");
      say("正文未修改。");
      return;
    }
    lock(true);
    clearTimeout(localTimer);
    say("正在提交文章和图片…", 0);
    try {
      const payload: Record<string, unknown> = {
        id: root.dataset.id,
        original,
        originalHeader,
        body,
        images: session.images(),
        returnHeader: true,
      };
      if (changeTitle) payload.title = meta.title;
      if (changeDescription) payload.description = meta.description;
      if (changeTags) payload.tags = meta.tags;
      const result = await fetch("/_access/edit", {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (result.ok) {
        let returnedHeader = source.header;
        const info = await result.json().catch(() => null);
        if (info && typeof info.header === "string")
          returnedHeader = info.header;
        const cached = await remember({
          id: root.dataset.id!,
          source: {
            path: source.path,
            header: returnedHeader,
            title: meta.title,
            imageInfo: source.imageInfo,
          },
          title: meta.title,
          description: meta.description,
          tags: [...meta.tags],
          url: location.pathname,
          created: false,
          body,
          images: session.previewImages(),
          meta: {
            title: meta.title,
            description: meta.description,
            tags: meta.tags,
          },
        });
        session.markPublished();
        dirty = false;
        published = true;
        localSavedRevision = revision;
        firstDirty = 0;
        original = body;
        originalHeader = returnedHeader;
        originalTitle = meta.title;
        originalDescription = meta.description;
        originalTags = [...meta.tags];
        titleInput.value = meta.title;
        descriptionInput.value = meta.description;
        tagsInput.value = meta.tags.join(", ");
        showTitle(meta.title);
        source.body = body;
        source.header = returnedHeader;
        source.title = meta.title;
        source.description = meta.description;
        source.tags = [...meta.tags];
        void forgetEdit(root.dataset.id!);
        mode(false);
        say(
          cached
            ? "已提交，首页已显示本机版本。"
            : "已提交，本机存储不可用，请等待部署。"
        );
      } else {
        const messages: Record<number, string> = {
          400: "标题、图片、简介或标签格式有误，请检查后重试。",
          401: "登录已过期，请先导出备份。",
          403: "没有发布权限，请重新登录。",
          409: "文章版本已变化，请先导出备份，再点右侧垃圾桶放弃草稿并刷新核对。",
          413: "本次新增图片总量过大，请先发布一部分，再继续添加。",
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
          source.title =
            cached.meta?.title ??
            cached.source.title ??
            cached.title ??
            source.title;
          if (cached.meta) {
            source.description = cached.meta.description;
            source.tags = cached.meta.tags;
          }
          if (!cached.meta || !cached.source.imageInfo) {
            // Previews saved before metadata became editable have no meta yet.
            try {
              const response = await fetch(
                "/edit-source/" + root.dataset.id + ".json",
                { cache: "no-store", signal }
              );
              if (response.ok && !response.redirected) {
                const info = await response.json();
                if (!cached.meta) {
                  source.title = info.title ?? cached.title;
                  source.description = info.description ?? "";
                  source.tags = info.tags ?? [];
                }
                if (!cached.source.imageInfo) source.imageInfo = info.imageInfo;
              }
            } catch {
              /* Offline preview: keep existing header when metadata is untouched. */
            }
          }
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
        if (signal.aborted) return;
        original = source.body;
        originalHeader = source.header;
        const folder = source.path.slice("src/content/posts/".length, -3);
        const deployedTitle = source.title ?? "";
        const deployedDescription = source.description ?? "";
        const deployedTags = source.tags ?? [];
        const draft =
          stored &&
          !draftIsRedundant(
            stored,
            source.body,
            deployedTitle,
            deployedDescription,
            deployedTags
          )
            ? stored
            : undefined;
        if (stored && !draft) void forgetEdit(root.dataset.id!);
        if (!cached && !draft) return;
        let images = cached?.images ?? {};
        if (draft) images = { ...(cached?.images ?? {}), ...draft.images };
        const body = draft?.body ?? cached!.body;
        session = createEditor(
          mount,
          body,
          folder,
          changed,
          insert,
          images,
          source.imageInfo
        );
        // Photos from the local preview cache were already submitted; only the
        // draft's own new photos still need to be published.
        if (cached) session.markPublished(Object.keys(cached.images ?? {}));
        if (draft) {
          original = draft.base;
          originalHeader = draft.baseHeader ?? source.header;
          originalTitle = draft.baseTitle ?? deployedTitle;
          originalDescription = draft.baseDescription ?? deployedDescription;
          originalTags = [...(draft.baseTags ?? deployedTags)];
          titleInput.value = draft.title ?? originalTitle;
          descriptionInput.value = draft.description ?? originalDescription;
          tagsInput.value = (draft.tags ?? originalTags).join(", ");
          showTitle(titleInput.value);
          dirty = true;
          revision = 0;
          localSavedRevision = 0;
          firstDirty = 0;
        } else {
          setMetaBaseline(deployedTitle, deployedDescription, deployedTags);
          showTitle(deployedTitle);
        }
        if (cached) published = true;
        if (draft) {
          const compatible =
            draft.base === source.body &&
            (draft.baseHeader === undefined ||
              draft.baseHeader === source.header) &&
            (draft.baseTitle === undefined ||
              draft.baseTitle === deployedTitle) &&
            (draft.baseDescription === undefined ||
              draft.baseDescription === deployedDescription) &&
            (draft.baseTags === undefined ||
              tagsEqual(draft.baseTags, deployedTags));
          mode(true);
          say(
            compatible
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
    toc?.destroy();
    session?.editor.destroy();
  };
}
