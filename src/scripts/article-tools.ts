import type { createEditor } from "./markdown-editor";
import { composer } from "./drafts";
import { localPost, remember, watchDeployment } from "./local-posts";

type Source = { path: string; body: string; header: string };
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
    photo = button("photo");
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
  };
  const changed = () => {
    if (!session) return;
    dirty = true;
    if (writing)
      document.querySelector("[data-writing]")!.textContent = "未保存";
    save.disabled = busy;
    say("");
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
      const [module, response, available, cached] = await Promise.all([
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
      ]);
      if (!response.ok || response.redirected)
        throw new Error("加载失败，请刷新并确认登录状态。");
      source = await response.json();
      if (signal.aborted) return;
      if (cached) source.body = cached.body;
      session = module.createEditor(
        mount,
        source.body,
        source.path.slice("src/content/posts/".length, -3),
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
    say(publish ? "正在提交文章和图片…" : "正在保存草稿…", 0);
    try {
      await writing.save(
        session.serialize(),
        session.images(),
        publish,
        session.editor.getText()
      );
      dirty = false;
      if (publish) {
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
    if (body === source.body) {
      dirty = false;
      save.disabled = true;
      say("正文未修改。");
      return;
    }
    lock(true);
    say("正在提交文章和图片…", 0);
    try {
      const result = await fetch("/_access/edit", {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: root.dataset.id,
          original: source.body,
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
        source.body = body;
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
          409: "文章版本已变化，请导出备份后刷新核对。",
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
    void localPost(root.dataset.id!).then(async cached => {
      if (!cached || signal.aborted || busy || session) return;
      lock(true);
      try {
        const { createEditor } = await import("./markdown-editor");
        if (signal.aborted) return;
        if (!cached.source) return;
        source = { ...cached.source, body: cached.body };
        session = createEditor(
          mount,
          cached.body,
          cached.id,
          changed,
          insert,
          cached.images
        );
        session.markPublished();
        published = true;
        mode(false);
        say("本机预览 · 正在同步");
        watchDeployment(cached, signal, () => {
          if (!dirty && !editing && !busy) location.reload();
        });
      } catch {
        if (!signal.aborted) say("无法加载本机预览，请等待部署。");
      } finally {
        lock(false);
      }
    });
  }
  window.addEventListener(
    "beforeunload",
    e => {
      if (dirty) e.preventDefault();
    },
    { signal }
  );
  document.addEventListener(
    "astro:before-preparation",
    e => {
      if (dirty && !confirm("离开会丢失未保存的修改，确定离开吗？"))
        e.preventDefault();
    },
    { signal }
  );
  return () => {
    controller.abort();
    clearTimeout(timer);
    session?.editor.destroy();
  };
}
