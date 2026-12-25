// LaTeX copied from JSON-escaped text often arrives as `\\infty` or `\\frac`
// instead of `\infty` / `\frac`. In TeX, `\\` is a line-break command; two
// backslashes directly followed by letters are almost always accidental.
// Legitimate line breaks are normally followed by whitespace, `[` or `*`.
export function normalizeLatex(latex: string) {
  return latex.replace(/\\\\(?=[A-Za-z])/g, "\\");
}

/** Formulas are stored without dollars, even if they are pasted into the edit dialog. */
export function normalizeMathInput(value: string) {
  let latex = normalizeLatex(value.trim());
  for (;;) {
    if (latex.startsWith("$$") && latex.endsWith("$$") && latex.length >= 4)
      latex = latex.slice(2, -2).trim();
    else if (latex.startsWith("$") && latex.endsWith("$") && latex.length >= 2)
      latex = latex.slice(1, -1).trim();
    else return normalizeLatex(latex);
  }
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
