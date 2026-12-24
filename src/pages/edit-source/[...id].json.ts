import { getCollection } from "astro:content";
import { readFile } from "node:fs/promises";
import { getSortedPosts } from "@/utils/getSortedPosts";

export async function getStaticPaths() {
  return getSortedPosts(await getCollection("posts"))
    .filter(p => !p.data.hideEditPost && p.filePath?.endsWith(".md"))
    .map(p => ({
      params: { id: p.id },
      props: {
        path: p.filePath!,
        title: p.data.title,
        description: p.data.description ?? "",
        tags: p.data.tags ?? [],
      },
    }));
}

export async function GET({
  props,
}: {
  props: { path: string; title: string; description: string; tags: string[] };
}) {
  const raw = (await readFile(props.path, "utf8")).replaceAll("\r\n", "\n");
  const header = raw.match(/^---\n[\s\S]*?\n---[ \t]*\n/)?.[0];
  if (!header) throw new Error("Invalid frontmatter in " + props.path);
  return Response.json({
    path: props.path,
    header,
    body: raw.slice(header.length),
    title: props.title,
    description: props.description,
    tags: props.tags,
  });
}
