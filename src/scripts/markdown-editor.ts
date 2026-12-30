import {
  Editor,
  Extension,
  InputRule,
  type InputRuleMatch,
  type JSONContent,
} from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import ImageExtension from "@tiptap/extension-image";
import Bold from "@tiptap/extension-bold";
import Italic from "@tiptap/extension-italic";
import { BlockMath, InlineMath } from "@tiptap/extension-mathematics";
import { TableKit } from "@tiptap/extension-table";
import { Markdown } from "@tiptap/markdown";
import type { Node } from "@tiptap/pm/model";
import { closeHistory } from "@tiptap/pm/history";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { KatexOptions } from "katex";
import { marked } from "marked";
import { normalizeLatex, normalizeMathInput } from "@/utils/normalizeLatex";

export type EditorImageInfo = {
  width: number;
  height: number;
  src: string;
  zoomSrc: string;
  srcset?: string;
  sizes?: string;
};

const KATEX_OPTIONS = {
  throwOnError: false,
  strict: "ignore",
} satisfies KatexOptions;

/**
 * Mark image paragraphs for CSS without changing the document or its caret
 * geometry. A lone image stays inline-centred; paragraphs that mix text and
 * images (or contain several images) render pictures as centred blocks, just
 * like the published article does.
 */
function imageParagraphDecorations(doc: Node) {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "paragraph") return true;
    let images = 0;
    let hasText = false;
    node.forEach(child => {
      if (child.type.name === "image") images++;
      else if (
        (child.isText && child.text?.trim()) ||
        child.type.name === "inlineMath"
      )
        hasText = true;
    });
    if (images) {
      decorations.push(
        Decoration.node(pos, pos + node.nodeSize, {
          class: images === 1 && !hasText ? "image-solo" : "image-block",
        })
      );
    }
    return false;
  });
  return DecorationSet.create(doc, decorations);
}

const ImageParagraphLayout = Extension.create({
  name: "imageParagraphLayout",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("imageParagraphLayout"),
        props: { decorations: state => imageParagraphDecorations(state.doc) },
      }),
    ];
  },
});

function endsWithPunctuation(context?: { meta?: Record<string, unknown> }) {
  return (
    typeof context?.meta?.markText === "string" &&
    /[\p{P}\p{S}]$/u.test(context.meta.markText.trimEnd())
  );
}

// Use ordinary Markdown dollars: $...$ is inline and $$...$$ is a block.
// The official Tiptap nodes handle parsing, serialization and KaTeX rendering;
// only their double/triple-dollar typing shortcuts need this Markdown adapter.
function findInlineMath(text: string): InputRuleMatch | null {
  const pattern = /\$([^$\n]+?)\$/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    const index = match.index;
    const latex = match[1];
    const before = text[index - 1];
    const after = text[pattern.lastIndex];
    const invalid =
      before === "$" ||
      before === "\\" ||
      after === "$" ||
      (after !== undefined && /\d/.test(after)) ||
      !latex.trim() ||
      latex !== latex.trim();
    if (!invalid) return { index, text: match[0], data: { latex } };
    pattern.lastIndex = index + 1;
  }
  return null;
}

function normalizeMathNodes(nodes: JSONContent[]) {
  for (const node of nodes) {
    if (
      (node.type === "inlineMath" || node.type === "blockMath") &&
      typeof node.attrs?.latex === "string"
    )
      node.attrs.latex = normalizeLatex(node.attrs.latex);
    if (node.content) normalizeMathNodes(node.content);
  }
  return nodes;
}

// A formula edited in the dialog while wrapped in its own $$ delimiters used
// to be serialized inside another block. Older local previews and article
// commits may still carry that harmless-looking but uneditable nesting.
function repairNestedMathBlocks(body: string) {
  return body.replace(
    /(^|\n)\$\$[ \t]*\r?\n\$\$([^\n]+?)\$\$[ \t]*\r?\n\$\$/g,
    (_, prefix: string, latex: string) =>
      prefix + "$$\n" + normalizeLatex(latex.trim()) + "\n$$"
  );
}

// Keep the exact syntax of untouched blocks (including Typora HTML and downloads).
function loadBlocks(editor: Editor, body: string) {
  body = repairNestedMathBlocks(body);
  const markdown = editor.markdown!;
  const blocks: JSONContent[] = [];
  const originals: string[] = [];
  const separators: string[] = [""];
  for (const token of marked.lexer(body)) {
    const text = token.raw.replace(/\n+$/, "");
    if (!text.trim()) {
      separators[blocks.length] += token.raw;
      continue;
    }
    const nodes = normalizeMathNodes(markdown.parse(text).content ?? []);
    if (nodes.length !== 1)
      throw new Error("文章包含暂不支持的格式，未修改原文。");
    // Tiptap parses a standalone image as a block even with inline images enabled.
    blocks.push(
      nodes[0].type === "image"
        ? { type: "paragraph", content: nodes }
        : nodes[0]
    );
    originals.push(text);
    separators.push(token.raw.slice(text.length));
  }
  if (!blocks.length) return () => editor.getMarkdown();
  editor
    .chain()
    .setMeta("addToHistory", false)
    .setContent(
      { type: "doc", content: blocks },
      { emitUpdate: false, errorOnInvalidContent: true }
    )
    .run();
  const index = new WeakMap<Node, number>();
  editor.state.doc.forEach((node, _, i) => index.set(node, i));
  const initial = editor.state.doc;
  return () => {
    const doc = editor.state.doc;
    if (doc.eq(initial)) return body;
    let output = separators[0];
    doc.forEach((node, _, i) => {
      const key = index.get(node);
      if (i) {
        const prev = index.get(doc.child(i - 1));
        output +=
          prev !== undefined && key === prev + 1 ? separators[key] : "\n\n";
      }
      output +=
        key !== undefined
          ? originals[key]
          : markdown.serialize({ type: "doc", content: [node.toJSON()] });
    });
    return output + (separators.at(-1) || "\n");
  };
}

const limit = 6 * 1024 * 1024;
// Keep in sync with EDIT_IMAGE_BUDGET in deploy/access-server.py. Every editor
// accepts any number of photos; only their submitted size is bounded.
const EDIT_IMAGE_BUDGET = 128 * 1024 * 1024;
async function preparePhoto(file: File) {
  // The login page's image policy permits data URLs, but not blob URLs.
  const photo = new Image();
  try {
    photo.src = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    await photo.decode();
    const scale = Math.min(
      1,
      2560 / Math.max(photo.naturalWidth, photo.naturalHeight)
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(photo.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(photo.naturalHeight * scale));
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/webp", 0.92);
    canvas.width = 0;
    const match = /^data:image\/(webp|png);base64,(.+)$/.exec(data);
    if (!match || match[2].length > (limit * 4) / 3)
      throw new Error("图片过大，请缩小后再试。");
    const hash = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(match[2])
    );
    const id = Array.from(new Uint8Array(hash), b =>
      b.toString(16).padStart(2, "0")
    ).join("");
    return { name: id + "." + match[1], data };
  } finally {
    photo.removeAttribute("src");
  }
}

export function createEditor(
  mount: HTMLElement,
  body: string,
  folder: string,
  changed: () => void,
  addFiles: (files: File[], pos: number) => void,
  images: Record<string, string> = {},
  imageInfo: Record<string, EditorImageInfo> = {}
) {
  const photos = new Map<string, string>();
  for (const [name, encoded] of Object.entries(images)) {
    photos.set(
      "/images/" + folder + "/" + name,
      "data:image/" + name.split(".").pop() + ";base64," + encoded
    );
  }
  const published = new Set<string>();
  let editor: Editor;
  let mathEditing: { kind: "inline" | "block"; pos: number } | undefined;
  const root = mount.closest<HTMLElement>("article-editor");
  const mathDialog =
    root?.querySelector<HTMLDialogElement>("[data-math-dialog]");
  const mathForm =
    mathDialog?.querySelector<HTMLFormElement>("[data-math-form]");
  const mathInput =
    mathDialog?.querySelector<HTMLTextAreaElement>("[data-math-latex]");
  const mathTitle = mathDialog?.querySelector<HTMLElement>("[data-math-title]");
  const mathModes = mathDialog?.querySelector<HTMLElement>("[data-math-modes]");
  const mathError = mathDialog?.querySelector<HTMLElement>("[data-math-error]");
  const mathConfirm = mathDialog?.querySelector<HTMLButtonElement>(
    "[data-math-confirm]"
  );

  function openMathDialog(
    kind: "inline" | "block" = "inline",
    pos?: number,
    latex = ""
  ) {
    if (!mathDialog || !mathInput || !mathTitle || !mathModes || !mathError)
      return;
    mathEditing = pos === undefined ? undefined : { kind, pos };
    mathTitle.textContent = mathEditing ? "编辑数学公式" : "插入数学公式";
    if (mathConfirm) mathConfirm.textContent = mathEditing ? "更新" : "插入";
    for (const radio of mathModes.querySelectorAll<HTMLInputElement>(
      'input[type="radio"]'
    )) {
      radio.checked = radio.value === kind;
    }
    mathInput.value = latex;
    mathError.hidden = true;
    mathError.textContent = "";
    mathDialog.showModal();
    mathInput.focus();
    if (mathEditing) mathInput.select();
  }

  /** Replace an existing math atom with the other type inside one undo step. */
  function changeMathKind(
    from: "inline" | "block",
    to: "inline" | "block",
    pos: number,
    latex: string
  ) {
    const { state, view } = editor;
    const node = state.doc.nodeAt(pos);
    const expected = from === "inline" ? "inlineMath" : "blockMath";
    if (!node || node.type.name !== expected) return false;
    const tr = state.tr;
    if (from === "inline" && to === "block") {
      const $pos = state.doc.resolve(pos);
      const parent = $pos.parent;
      const offset = $pos.parentOffset;
      const before = parent.content.cut(0, offset);
      const after = parent.content.cut(offset + node.nodeSize);
      const nodes: Node[] = [];
      if (before.size)
        nodes.push(parent.type.create(parent.attrs, before, parent.marks));
      nodes.push(editor.schema.nodes.blockMath.create({ latex }));
      if (after.size)
        nodes.push(parent.type.create(parent.attrs, after, parent.marks));
      tr.replaceWith($pos.before(), $pos.after(), nodes);
    } else if (from === "block" && to === "inline") {
      const paragraph = editor.schema.nodes.paragraph.create(null, [
        editor.schema.nodes.inlineMath.create({ latex }),
      ]);
      tr.replaceWith(pos, pos + node.nodeSize, paragraph);
      tr.setSelection(TextSelection.create(tr.doc, pos + 2));
    } else {
      return false;
    }
    view.dispatch(tr);
    editor.commands.focus();
    return true;
  }

  editor = new Editor({
    element: mount,
    extensions: [
      StarterKit.configure({
        link: { openOnClick: false },
        trailingNode: false,
        bold: false,
        italic: false,
      }),
      Markdown,
      TableKit,
      ImageParagraphLayout,
      ImageExtension.extend({
        addAttributes() {
          return {
            ...this.parent?.(),
            zoom: {
              default: null,
              parseHTML: el => el.style.zoom || null,
              renderHTML: attrs =>
                attrs.zoom ? { style: "zoom:" + attrs.zoom } : {},
            },
          };
        },
        renderHTML({ HTMLAttributes }) {
          const src = HTMLAttributes.src;
          const local = photos.get(src);
          if (local)
            return [
              "img",
              {
                ...HTMLAttributes,
                src: local,
                loading: "lazy",
                decoding: "async",
              },
            ];
          const info = imageInfo[src];
          if (info)
            return [
              "img",
              {
                ...HTMLAttributes,
                src: info.src,
                ...(info.srcset
                  ? { srcset: info.srcset, sizes: info.sizes }
                  : {}),
                width: info.width,
                height: info.height,
                loading: "lazy",
                decoding: "async",
              },
            ];
          return [
            "img",
            { ...HTMLAttributes, loading: "lazy", decoding: "async" },
          ];
        },
      }).configure({ inline: true }),
      // CommonMark treats Chinese punctuation such as "：" or "）" as a
      // delimiter boundary. `**重点：**后文` is therefore shown as literal
      // asterisks in remark/GitHub even though Tiptap rendered it as bold.
      // A trailing space after the closing delimiter keeps the ordinary
      // Markdown syntax valid (and Tiptap parses the space back outside the
      // mark). Inline HTML would be treated as an HTML block when it starts
      // a line, so pure Markdown is safer for editor round-trips too.
      Bold.extend({
        renderMarkdown(node, helpers, context) {
          return `**${helpers.renderChildren(node)}**${endsWithPunctuation(context) ? " " : ""}`;
        },
      }),
      Italic.extend({
        renderMarkdown(node, helpers, context) {
          return `*${helpers.renderChildren(node)}*${endsWithPunctuation(context) ? " " : ""}`;
        },
      }),
      InlineMath.extend({
        addInputRules() {
          return [
            new InputRule({
              find: findInlineMath,
              handler: ({ state, range, match }) => {
                const raw = match.data?.latex;
                if (typeof raw !== "string") return null;
                const latex = normalizeLatex(raw);
                state.tr.replaceWith(
                  range.from,
                  range.to,
                  this.type.create({ latex })
                );
              },
            }),
          ];
        },
      }).configure({
        katexOptions: KATEX_OPTIONS,
        onClick: (node, pos) =>
          openMathDialog("inline", pos, String(node.attrs.latex ?? "")),
      }),
      BlockMath.extend({
        addInputRules() {
          return [
            new InputRule({
              find: /^\$\$([^$]+?)\$\$$/,
              handler: ({ state, range, match }) => {
                const latex = normalizeLatex(match[1].trim());
                if (!latex) return;
                const { tr } = state;
                const $from = state.doc.resolve(range.from);
                const consumesHostTextblock =
                  $from.depth > 0 &&
                  $from.parent.isTextblock &&
                  range.from === $from.start() &&
                  range.to === $from.end();
                const canReplaceHostTextblock =
                  consumesHostTextblock &&
                  $from
                    .node(-1)
                    .canReplaceWith(
                      $from.index(-1),
                      $from.indexAfter(-1),
                      this.type
                    );
                const replacementRange = canReplaceHostTextblock
                  ? { from: $from.before(), to: $from.after() }
                  : range;
                tr.replaceWith(
                  replacementRange.from,
                  replacementRange.to,
                  this.type.create({ latex })
                );
              },
            }),
          ];
        },
      }).configure({
        katexOptions: KATEX_OPTIONS,
        onClick: (node, pos) =>
          openMathDialog("block", pos, String(node.attrs.latex ?? "")),
      }),
    ],
    editorProps: {
      attributes: {
        "aria-label": "文章正文",
        role: "textbox",
        "aria-multiline": "true",
      },
      handlePaste(view, event) {
        const files = Array.from(event.clipboardData?.files ?? []).filter(f =>
          f.type.startsWith("image/")
        );
        if (files.length) {
          addFiles(files, view.state.selection.from);
          return true;
        }
        const text = event.clipboardData?.getData("text/plain") ?? "";
        if (!text || (!findInlineMath(text) && !/\$\$[\s\S]+?\$\$/.test(text)))
          return false;
        const parsed = editor.markdown?.parse(text);
        if (!parsed?.content?.length) return false;
        const nodes = normalizeMathNodes(parsed.content);
        // A single paragraph is inline content (for example pasting "$x$"
        // into a sentence); block nodes can be inserted normally.
        const content =
          nodes.length === 1 &&
          nodes[0].type === "paragraph" &&
          nodes[0].content?.some(node => node.type === "inlineMath")
            ? nodes[0].content
            : nodes;
        return editor
          .chain()
          .focus()
          .insertContentAt(view.state.selection.from, content)
          .run();
      },
      scrollMargin: { top: 20, right: 0, bottom: 110, left: 0 },
      handleDrop(view, event, _, moved) {
        if (moved || !event.dataTransfer?.files.length) return false;
        const pos = view.posAtCoords({
          left: event.clientX,
          top: event.clientY,
        })?.pos;
        addFiles(
          Array.from(event.dataTransfer.files),
          pos ?? view.state.selection.from
        );
        return true;
      },
    },
    onUpdate: changed,
  });
  let serialize;
  try {
    serialize = loadBlocks(editor, body);
  } catch (err) {
    editor.destroy();
    throw err;
  }
  const mathController = new AbortController();
  const { signal: mathSignal } = mathController;
  root?.querySelector<HTMLButtonElement>("[data-math]")?.addEventListener(
    "click",
    event => {
      event.preventDefault();
      openMathDialog();
    },
    { signal: mathSignal }
  );
  mathDialog
    ?.querySelector("[data-math-cancel]")
    ?.addEventListener("click", () => mathDialog.close(), {
      signal: mathSignal,
    });
  mathDialog?.addEventListener(
    "close",
    () => {
      mathEditing = undefined;
    },
    { signal: mathSignal }
  );
  mathInput?.addEventListener(
    "keydown",
    event => {
      if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        mathForm?.requestSubmit();
      }
    },
    { signal: mathSignal }
  );
  mathForm?.addEventListener(
    "submit",
    event => {
      event.preventDefault();
      if (!mathDialog || !mathInput || !mathError || !mathModes) return;
      const latex = normalizeMathInput(mathInput.value);
      if (!latex) {
        mathError.textContent = "请输入 LaTeX 公式。";
        mathError.hidden = false;
        mathInput.focus();
        return;
      }
      const selected = mathModes.querySelector<HTMLInputElement>(
        'input[type="radio"]:checked'
      )?.value;
      const kind = selected === "block" ? "block" : "inline";
      const editing = mathEditing;
      mathDialog.close();
      editor.commands.focus();
      if (editing) {
        if (kind !== editing.kind) {
          changeMathKind(editing.kind, kind, editing.pos, latex);
        } else if (kind === "inline") {
          editor.commands.updateInlineMath({ latex, pos: editing.pos });
        } else {
          editor.commands.updateBlockMath({ latex, pos: editing.pos });
        }
      } else if (kind === "inline") {
        editor.commands.insertInlineMath({ latex });
      } else {
        editor.commands.insertBlockMath({ latex });
      }
    },
    { signal: mathSignal }
  );
  editor.on("destroy", () => {
    mathController.abort();
    if (mathDialog?.open) mathDialog.close();
  });
  const active = () => {
    const refs = new Set<string>();
    editor.state.doc.descendants(node => {
      if (
        node.type.name === "image" &&
        photos.has(node.attrs.src) &&
        !published.has(node.attrs.src)
      )
        refs.add(node.attrs.src);
    });
    return refs;
  };
  return {
    editor,
    serialize,
    previewImages() {
      const images: Record<string, string> = {};
      editor.state.doc.descendants(node => {
        if (node.type.name !== "image") return;
        const path: string = node.attrs.src;
        const data = photos.get(path);
        if (data) images[path.split("/").pop()!] = data.split(",")[1];
      });
      return images;
    },
    markPublished(names?: string[]) {
      if (names) {
        for (const name of names)
          published.add("/images/" + folder + "/" + name);
        return;
      }
      for (const path of active()) published.add(path);
    },
    async insert(files: File[], pos: number) {
      if (editor.state.doc.resolve(pos).parent.type.spec.code)
        throw new Error("请在代码块外点击图片插入位置。");
      const refs = active();
      const nodes = [];
      for (const file of files) {
        const { name, data } = await preparePhoto(file);
        const src = "/images/" + folder + "/" + name;
        photos.set(src, data);
        if (!published.has(src)) refs.add(src);
        nodes.push({ type: "image", attrs: { src, alt: "配图" } });
      }
      const total = [...refs].reduce(
        (n, path) => n + photos.get(path)!.split(",")[1].length,
        0
      );
      if (total > EDIT_IMAGE_BUDGET)
        throw new Error("本次新增图片总量过大，请先发布一部分，再继续添加。");
      if (editor.isDestroyed) return;
      // An image selection is one undo step, even after rapid pastes.
      editor.view.dispatch(closeHistory(editor.state.tr));
      if (!editor.chain().insertContentAt(pos, nodes).scrollIntoView().run())
        throw new Error("请点击正文后再插图。");
      editor.view.dispatch(closeHistory(editor.state.tr));
    },
    images() {
      return Object.fromEntries(
        [...active()].map(path => [
          path.split("/").pop()!,
          photos.get(path)!.split(",")[1],
        ])
      );
    },
    exportText() {
      let text = serialize();
      for (const path of active())
        text = text.replaceAll(path, photos.get(path)!);
      return text;
    },
  };
}
