import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
} from "node:fs";
import { createHash } from "node:crypto";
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

const scripts = new Set();
const directories = [root];
while (directories.length) {
  const directory = directories.pop();
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) directories.push(path);
    else if (entry.name.endsWith(".html")) {
      for (const match of readFileSync(path, "utf8").matchAll(
        /<script\b[^>]*>([\s\S]*?)<\/script>/g
      )) {
        if (match[1])
          scripts.add(
            "'sha256-" +
              createHash("sha256").update(match[1]).digest("base64") +
              "'"
          );
      }
    }
  }
}
writeFileSync(
  resolve(root, "_access/script-hashes.json"),
  JSON.stringify([...scripts].sort()) + "\n"
);
