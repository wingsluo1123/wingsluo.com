// LaTeX copied from JSON-escaped text often arrives as `\\infty` or `\\frac`
// instead of `\infty` / `\frac`. In TeX, `\\` is a line-break command; two
// backslashes directly followed by letters are almost always accidental.
// Legitimate line breaks are normally followed by whitespace, `[` or `*`.
export function normalizeLatex(latex: string) {
  return latex.replace(/\\\\(?=[A-Za-z])/g, "\\");
}

type MathNode = {
  type?: string;
  value?: unknown;
  data?: { hChildren?: { type?: string; value?: unknown }[] };
  children?: MathNode[];
};

/** Normalize mdast inlineMath/math values before rehype-katex renders them. */
export function remarkNormalizeLatex() {
  return (tree: MathNode) => {
    const visit = (node: MathNode) => {
      if (
        (node.type === "inlineMath" || node.type === "math") &&
        typeof node.value === "string"
      ) {
        node.value = normalizeLatex(node.value);
        // remark-math caches the converted hast children here. Keep that cache
        // in sync so rehype-katex receives the normalized TeX too.
        for (const child of node.data?.hChildren ?? [])
          if (child.type === "text" && typeof child.value === "string")
            child.value = normalizeLatex(child.value);
      }
      for (const child of node.children ?? []) visit(child);
    };
    visit(tree);
  };
}
