import { minimalSetup } from "codemirror";
import { markdown } from "@codemirror/lang-markdown";
import { EditorView } from "@codemirror/view";

export function createEditor(
  parent: HTMLElement,
  doc: string,
  changed: () => void
) {
  return new EditorView({
    parent,
    doc,
    extensions: [
      minimalSetup,
      markdown(),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ "aria-label": "Markdown 正文" }),
      EditorView.updateListener.of(update => {
        if (update.docChanged) changed();
      }),
      EditorView.theme({
        "&": { height: "100%", fontSize: "16px" },
        ".cm-scroller": {
          overflow: "auto",
          lineHeight: "1.8",
          fontFamily: "inherit",
        },
        ".cm-content": { padding: "1rem", caretColor: "var(--accent)" },
        ".cm-cursor": { borderLeftColor: "var(--accent)" },
        "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": {
          backgroundColor: "var(--muted)",
        },
      }),
    ],
  });
}
