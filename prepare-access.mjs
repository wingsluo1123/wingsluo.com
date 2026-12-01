import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve("dist");
const queue = ["/access-login/index.html"];
const assets = new Set();

while (queue.length) {
  const source = queue.pop();
  const content = readFileSync(resolve(root, "." + source), "utf8");
  for (const match of content.matchAll(/["'(]([^"'()\s]+)["')]/g)) {
    const reference = match[1];
    if (
      !reference.startsWith("/_astro/") &&
      !reference.startsWith("./") &&
      !reference.startsWith("../")
    )
      continue;
    const asset = new URL(reference, "https://wingsluo.com" + source).pathname;
    if (!asset.startsWith("/_astro/") || assets.has(asset)) continue;
    if (!existsSync(resolve(root, "." + asset)))
      throw new Error("Missing login asset: " + asset);
    assets.add(asset);
    if (/\.(?:js|css)$/.test(asset)) queue.push(asset);
  }
}

assets.add("/favicon.svg");
mkdirSync(resolve(root, "_access"), { recursive: true });
writeFileSync(
  resolve(root, "_access/assets.json"),
  JSON.stringify([...assets].sort()) + "\n"
);
