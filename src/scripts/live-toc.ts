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
 * editor shows a local preview (an unsaved draft or a just-published article
 * that Actions has not deployed yet), rebuild the same side/popover TOCs from
 * the preview headings so they stay visible and point at the visible text.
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
    if (current) current.replaceWith(list);
    else nav.append(list);
  }

  function close() {
    if (popover?.matches(":popover-open")) popover.hidePopover();
  }

  return {
    sync() {
      if (!allowed) return;
      const content = mount.querySelector<HTMLElement>(".tiptap");
      if (!content) return;
      const headings: Heading[] = [];
      content.querySelectorAll<HTMLElement>("h2, h3").forEach(heading => {
        const text = heading.textContent?.trim();
        if (!text) return;
        const slug = "editor-toc-" + headings.length;
        heading.id = slug;
        headings.push({
          depth: Number(heading.tagName.slice(1)),
          text,
          slug,
        });
      });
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
  };
}
