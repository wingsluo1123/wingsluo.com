import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

// Run after `astro build`. Article Markdown can contain Markdown images and
// Typora HTML images, so working on the built HTML covers both. The source
// files in public/images stay untouched; responsive WebP renditions live only
// in the build output and are served next to the originals.
const root = process.cwd();
const dist = path.join(root, "dist");
const publicDir = path.join(root, "public");
const outputDir = path.join(dist, "_optimized-images");
const widths = [480, 960, 1600];
const quality = 82;
const sizes = "(min-width: 60rem) 46rem, calc(100vw - 5rem)";
const concurrency = 4;

async function listHtml(dir) {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const target = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await listHtml(target)));
    else if (entry.name.endsWith(".html")) files.push(target);
  }
  return files;
}

function parseAttributes(tag) {
  const attrs = new Map();
  const source = tag.replace(/^<img\b/i, "").replace(/\/?>$/, "");
  const pattern =
    /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = pattern.exec(source))) {
    const name = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? null;
    const quote =
      match[2] !== undefined ? '"' : match[3] !== undefined ? "'" : '"';
    attrs.set(name, { name, value, quote });
  }
  return attrs;
}

function setAttribute(attrs, name, value) {
  attrs.set(name, { name, value: String(value), quote: '"' });
}

function removeAttribute(attrs, name) {
  attrs.delete(name);
}

function serializeTag(attrs) {
  let html = "<img";
  for (const attr of attrs.values()) {
    html +=
      attr.value === null
        ? ` ${attr.name}`
        : ` ${attr.name}=${attr.quote}${attr.value}${attr.quote}`;
  }
  return html + ">";
}

function localSource(src) {
  if (!src?.startsWith("/images/")) return;
  let pathname;
  try {
    pathname = decodeURIComponent(src.split(/[?#]/, 1)[0]);
  } catch {
    return;
  }
  const absolute = path.resolve(publicDir, "." + pathname);
  if (!absolute.startsWith(publicDir + path.sep)) return;
  return absolute;
}

async function optimize(sourcePath) {
  let buffer;
  try {
    buffer = await readFile(sourcePath);
  } catch {
    return;
  }
  const meta = await sharp(buffer).metadata();
  if (
    !["png", "jpeg", "webp"].includes(meta.format) ||
    (meta.pages ?? 1) > 1 ||
    !meta.width ||
    !meta.height
  )
    return;
  let width = meta.width;
  let height = meta.height;
  if ((meta.orientation ?? 1) >= 5) [width, height] = [height, width];
  const hash = createHash("sha256").update(buffer).digest("hex").slice(0, 16);
  const variants = [];
  for (const target of [
    ...new Set([...widths.filter(w => w < width), width]),
  ]) {
    const result = await sharp(buffer)
      .rotate()
      .resize({ width: target, withoutEnlargement: true })
      .webp({ quality, effort: 4 })
      .toBuffer({ resolveWithObject: true });
    const file = `${hash}-${result.info.width}.webp`;
    await writeFile(path.join(outputDir, file), result.data);
    variants.push({
      url: `/_optimized-images/${file}`,
      width: result.info.width,
      bytes: result.data.length,
    });
  }
  return {
    width,
    height,
    variants,
    originalBytes: buffer.length,
    generatedBytes: variants.reduce((sum, item) => sum + item.bytes, 0),
  };
}

async function mapLimit(items, limit, task) {
  const results = new Map();
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const item = items[cursor++];
      results.set(item, await task(item));
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => worker())
  );
  return results;
}

await mkdir(outputDir, { recursive: true });
const pages = new Map();
const sources = new Set();
for (const file of await listHtml(dist)) {
  const html = await readFile(file, "utf8");
  if (!html.includes("<img")) continue;
  pages.set(file, html);
  for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
    const src = parseAttributes(match[0]).get("src")?.value;
    const absolute = localSource(src);
    if (absolute) sources.add(absolute);
  }
}

const optimized = await mapLimit([...sources], concurrency, optimize);
const bySource = new Map();
let sourceCount = 0;
let originalBytes = 0;
let generatedBytes = 0;
for (const [sourcePath, info] of optimized) {
  if (!info) continue;
  bySource.set(sourcePath, info);
  sourceCount++;
  originalBytes += info.originalBytes;
  generatedBytes += info.generatedBytes;
}

let rewritten = 0;
let variantCount = 0;
for (const [file, html] of pages) {
  let index = 0;
  const output = html.replace(/<img\b[^>]*>/gi, tag => {
    const attrs = parseAttributes(tag);
    const src = attrs.get("src")?.value;
    const info = bySource.get(localSource(src));
    if (!info) return tag;
    const first = index++ === 0;
    const variants = info.variants;
    const fallback =
      variants.find(item => item.width >= 960) ?? variants.at(-1);
    setAttribute(attrs, "src", fallback.url);
    if (variants.length > 1) {
      setAttribute(
        attrs,
        "srcset",
        variants.map(item => `${item.url} ${item.width}w`).join(", ")
      );
      setAttribute(attrs, "sizes", sizes);
    } else {
      removeAttribute(attrs, "srcset");
      removeAttribute(attrs, "sizes");
    }
    setAttribute(attrs, "width", info.width);
    setAttribute(attrs, "height", info.height);
    setAttribute(attrs, "loading", first ? "eager" : "lazy");
    setAttribute(attrs, "decoding", "async");
    if (first) setAttribute(attrs, "fetchpriority", "high");
    else removeAttribute(attrs, "fetchpriority");
    setAttribute(attrs, "data-zoom-src", variants.at(-1).url);
    setAttribute(attrs, "data-progressive", "");
    rewritten++;
    variantCount += variants.length;
    return serializeTag(attrs);
  });
  if (output !== html) await writeFile(file, output);
}

// The inline editor renders Markdown afresh with Tiptap. Give it the same
// intrinsic dimensions and responsive renditions so entering edit mode does
// not collapse and then re-expand every image while the originals load.
let editSources = 0;
const editSourceDir = path.join(dist, "edit-source");
for (const name of await readdir(editSourceDir)) {
  if (!name.endsWith(".json")) continue;
  const file = path.join(editSourceDir, name);
  const doc = JSON.parse(await readFile(file, "utf8"));
  if (typeof doc.body !== "string") continue;
  const imageInfo = {};
  for (const match of doc.body.matchAll(/\/images\/[^\s"'<>)]+/g)) {
    const ref = match[0];
    const info = bySource.get(localSource(ref));
    if (!info) continue;
    const variants = info.variants;
    const fallback =
      variants.find(item => item.width >= 960) ?? variants.at(-1);
    imageInfo[ref] = {
      width: info.width,
      height: info.height,
      src: fallback.url,
      zoomSrc: variants.at(-1).url,
      ...(variants.length > 1
        ? {
            srcset: variants
              .map(item => `${item.url} ${item.width}w`)
              .join(", "),
            sizes,
          }
        : {}),
    };
  }
  if (!Object.keys(imageInfo).length) continue;
  doc.imageInfo = imageInfo;
  await writeFile(file, JSON.stringify(doc));
  editSources++;
}

process.stdout.write(
  `Responsive images: ${sourceCount} sources, ${variantCount} WebP variants, ` +
    `${rewritten} tags rewritten, ${(originalBytes / 1048576).toFixed(1)} MiB -> ` +
    `${(generatedBytes / 1048576).toFixed(1)} MiB across all variants, ` +
    `${editSources} edit-source manifests\n`
);
