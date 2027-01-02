type Heading = { depth: number; text: string; slug: string };
type TocNode = Heading & { children: TocNode[] };

function buildTree(headings: Heading[]) {
  const root: TocNode[] = [];
  const stack: TocNode[] = [];
  for (const heading of headings) {
    const node: TocNode = { ...heading, children: [] };
    while (stack.length && stack[stack.length - 1].depth >= node.depth)
      stack.pop();
    (stack[stack.length - 1]?.children ?? root).push(node);
    stack.push(node);
  }
  return root;
}

function renderList(items: TocNode[]) {
  const list = document.createElement("ol");
  for (const item of items) {
    const entry = document.createElement("li");
    const link = document.createElement("a");
    link.href = "#" + item.slug;
    link.textContent = item.text;
    entry.append(link);
    if (item.children.length) entry.append(renderList(item.children));
    list.append(entry);
  }
  return list;
}

/**
 * The static table of contents belongs to the deployed Markdown. While the
 * editor is open (editing or showing a local preview), rebuild the same
 * side/popover TOCs from the live headings so they follow every heading edit
 * and point at the text currently visible in the editor.
 */
export function createPreviewToc(mount: HTMLElement, allowed: boolean) {
  const side = document.querySelector<HTMLElement>(".toc-side");
  const popover = document.querySelector<HTMLElement>(".toc-popover");
  const fabButton = document
    .getElementById("post-fab")
    ?.querySelector<HTMLButtonElement>("button");
  const sideNav = side?.querySelector<HTMLElement>("[data-toc-nav]");
  const popoverNav = popover?.querySelector<HTMLElement>("[data-toc-nav]");
  const originalSideList = sideNav
    ?.querySelector<HTMLOListElement>(":scope > ol")
    ?.cloneNode(true);
  const originalPopoverList = popoverNav
    ?.querySelector<HTMLOListElement>(":scope > ol")
    ?.cloneNode(true);
  const originalSideEmpty = side?.hasAttribute("data-toc-empty") ?? false;
  const originalButton = fabButton
    ? {
        hasToc: fabButton.hasAttribute("data-has-toc"),
        target: fabButton.getAttribute("popovertarget"),
        label: fabButton.getAttribute("aria-label"),
      }
    : undefined;
  const tocLabel =
    side?.querySelector(".toc-label")?.textContent?.trim() || "目录";
  const backLabel =
    side?.querySelector("[data-back-to-top]")?.textContent?.trim() ||
    originalButton?.label ||
    "返回顶部";
  let lastSignature: string | undefined;
  const controller = new AbortController();

  function editorHeadings() {
    const content = mount.querySelector<HTMLElement>(".tiptap");
    if (!content) return [];
    return Array.from(
      content.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6")
    ).filter(heading => !!heading.textContent?.trim());
  }

  function notify() {
    window.dispatchEvent(new Event("wingsluo:toc-change"));
    window.dispatchEvent(new Event("resize"));
  }

  function updateButton(present: boolean) {
    if (!fabButton) return;
    if (present) {
      fabButton.setAttribute("data-has-toc", "");
      fabButton.setAttribute("popovertarget", "toc-popover");
      fabButton.setAttribute("aria-label", tocLabel);
    } else {
      fabButton.removeAttribute("data-has-toc");
      fabButton.removeAttribute("popovertarget");
      fabButton.setAttribute("aria-label", backLabel);
    }
  }

  function restoreButton() {
    if (!fabButton || !originalButton) return;
    if (originalButton.hasToc) fabButton.setAttribute("data-has-toc", "");
    else fabButton.removeAttribute("data-has-toc");
    if (originalButton.target === null)
      fabButton.removeAttribute("popovertarget");
    else fabButton.setAttribute("popovertarget", originalButton.target);
    if (originalButton.label === null) fabButton.removeAttribute("aria-label");
    else fabButton.setAttribute("aria-label", originalButton.label);
  }

  function replaceList(
    nav: HTMLElement | null | undefined,
    list: HTMLOListElement | undefined
  ) {
    if (!nav || !list) return;
    const current = nav.querySelector<HTMLOListElement>(":scope > ol");
    const scrollTop = current?.scrollTop ?? 0;
    if (current) current.replaceWith(list);
    else nav.append(list);
    const next = nav.querySelector<HTMLOListElement>(":scope > ol");
    if (next) next.scrollTop = scrollTop;
  }

  function close() {
    if (popover?.matches(":popover-open")) popover.hidePopover();
  }

  // ProseMirror may recreate heading elements while typing or on blur, which
  // drops plain DOM ids. Navigate by the live heading order instead of relying
  // on the browser finding a persisted id.
  function followTocLink(event: Event) {
    const anchor = (event.target as Element | null)?.closest<HTMLAnchorElement>(
      'a[href^="#editor-toc-"]'
    );
    const match = anchor?.getAttribute("href")?.match(/^#editor-toc-(\d+)$/);
    if (!anchor || !match) return;
    const target = editorHeadings()[Number(match[1])];
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({
      block: "start",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
    history.pushState(history.state, "", anchor.hash);
    close();
  }
  sideNav?.addEventListener("click", followTocLink, {
    signal: controller.signal,
  });
  popoverNav?.addEventListener("click", followTocLink, {
    signal: controller.signal,
  });

  return {
    sync() {
      if (!allowed) return;
      const elements = editorHeadings();
      if (!mount.querySelector(".tiptap")) return;
      const headings: Heading[] = [];
      elements.forEach(heading => {
        const text = heading.textContent!.trim();
        const slug = "editor-toc-" + headings.length;
        if (heading.id !== slug) heading.id = slug;
        headings.push({
          depth: Number(heading.tagName.slice(1)),
          text,
          slug,
        });
      });
      const signature = JSON.stringify(
        headings.map(heading => [heading.depth, heading.text])
      );
      if (signature === lastSignature) return;
      lastSignature = signature;
      const present = headings.length >= 2;
      const tree = buildTree(headings);
      replaceList(sideNav, renderList(tree));
      replaceList(popoverNav, renderList(tree));
      side?.toggleAttribute("data-toc-empty", !present);
      if (!present) close();
      updateButton(present);
      notify();
    },
    restore() {
      if (!allowed) return;
      lastSignature = undefined;
      close();
      replaceList(
        sideNav,
        originalSideList?.cloneNode(true) as HTMLOListElement | undefined
      );
      replaceList(
        popoverNav,
        originalPopoverList?.cloneNode(true) as HTMLOListElement | undefined
      );
      side?.toggleAttribute("data-toc-empty", originalSideEmpty);
      restoreButton();
      notify();
    },
    close,
    destroy() {
      controller.abort();
    },
  };
}
