import { remember, previewUrl } from "./local-posts";
type Fields = { title: string; tags: string; description: string };
type Draft = Fields & {
  body: string;
  images: Record<string, string>;
  version: string | null;
};

export async function draftRequest<T = void>(payload: object): Promise<T> {
  const response = await fetch("/_access/edit", {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).catch(() => {
    throw new Error("未确认保存结果，请检查网络后查看草稿箱或首页。");
  });
  const messages: Record<number, string> = {
    400: "请检查标题、正文和标签。标签用逗号分隔，最多 15 个，每个不超过 40 字。",
    401: "登录已过期，请先导出备份。",
    403: "没有发布权限，请重新登录。",
    404: "草稿已删除或已发布，请回到草稿箱查看。",
    409: "文章或草稿版本已变化，请先导出备份，再刷新核对。",
    413: "内容过大，请减少正文或图片。",
    429: "有人正在保存，请稍后重试。",
  };
  if (!response.ok)
    throw new Error(
      messages[response.status] ?? "服务暂不可用，请稍后重试或导出备份。"
    );
  return response.status === 204 ? (undefined as T) : response.json();
}

export function composer() {
  const fields = document.querySelector<HTMLElement>("[data-fields]")!;
  const heading = document.querySelector<HTMLElement>("[data-writing]")!;
  const title = fields.querySelector<HTMLInputElement>("#post-title")!;
  const tags = fields.querySelector<HTMLInputElement>("#post-tags")!;
  const description =
    fields.querySelector<HTMLTextAreaElement>("#post-description")!;
  const existing = new URLSearchParams(location.search).get("draft");
  const id =
    existing ?? "post-" + crypto.randomUUID().replaceAll("-", "").slice(0, 16);
  let version: string | null = null;
  const metadata = () => ({
    title: title.value.trim(),
    tags: tags.value,
    description: description.value.trim(),
  });
  return {
    id,
    fields,
    async load() {
      if (!existing) return { body: "", images: {} };
      const draft = await draftRequest<Draft>({ action: "load", id });
      title.value = draft.title;
      tags.value = draft.tags;
      description.value = draft.description;
      version = draft.version;
      heading.textContent = "继续写作";
      return draft;
    },
    exportHeader() {
      const info = metadata();
      const labels = info.tags
        .split(/[,，]/)
        .map(s => s.trim())
        .filter(Boolean);
      return [
        "---",
        "title: " + JSON.stringify(info.title),
        "pubDatetime: " + new Date().toISOString(),
        "description: " + JSON.stringify(info.description),
        "tags: " + JSON.stringify(labels),
        "draft: true",
        "---",
        "",
        "",
      ].join("\n");
    },
    async save(
      body: string,
      images: Record<string, string>,
      publish: boolean,
      excerpt: string
    ) {
      const info = metadata();
      if (publish && !info.title) {
        title.focus();
        throw new Error("请填写文章标题。");
      }
      if (publish && !body.trim()) throw new Error("请先写入正文。");
      if (publish && !info.description)
        info.description = excerpt.replace(/\s+/g, " ").trim().slice(0, 120);
      const payload = { ...info, body, images, id, version };
      if (!publish) {
        const saved = await draftRequest<{ version: string }>({
          ...payload,
          action: "draft",
        });
        version = saved.version;
        history.replaceState(history.state, "", "/write/?draft=" + id);
        heading.textContent = "草稿已保存";
        return;
      }
      await draftRequest({ ...payload, action: "create" });
      fields.hidden = true;
      heading.textContent = "已提交";
      const result = document.querySelector<HTMLElement>("[data-created]")!;
      result.hidden = false;
      result.querySelector("h2")!.textContent = info.title;
      const link = result.querySelector<HTMLAnchorElement>("[data-post]")!;
      const url = "/posts/" + id + "/";
      const cached = await remember({
        id,
        title: info.title,
        description: info.description,
        body,
        images,
        url,
        created: true,
      });
      if (cached) {
        link.href = previewUrl(id);
        link.hidden = false;
        result.querySelector("p")!.textContent = "已提交，可在本机立即查看。";
      }
      history.replaceState(history.state, "", "/write/");
      window.scrollTo(0, 0);
      const check = async () => {
        if (!result.isConnected) return;
        const response = await fetch(url, {
          method: "HEAD",
          cache: "no-store",
        }).catch(() => null);
        if (response?.ok && !response.redirected) {
          result.querySelector("p")!.textContent = "已发布。";
          link.href = url;
          link.hidden = false;
        } else if (result.isConnected) window.setTimeout(check, 15000);
      };
      window.setTimeout(check, 15000);
    },
  };
}
