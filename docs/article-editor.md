## 站内编辑

所有已登录读者都能修改已发布的 Markdown 正文。请只向可信作者分享登录密码，文章可包含 HTML，提交也会进入 Git 历史和仓库镜像。文章设置 `hideEditPost: true` 可以关闭该文章的编辑入口和接口。草稿、MDX 和独立页面不开放编辑。

点击右侧悬浮铅笔，按需加载 Tiptap，在正文中直接修改。点击书本可预览当前草稿，再次点击铅笔可继续编辑。草稿仅在当前页面保留，刷新或离开前请保存。底部工具栏支持撤销、加粗、二级标题、导出和发布。

在正文点一下确定插入位置，点击悬浮图片按钮，从相册或文件中选择图片。也可粘贴截图或拖入图片。浏览器会将可解码的图片转为静态 WebP 或 PNG，最长边限制为 2560 像素。每次最多发布 8 张新图，处理后共 6 MiB。导出 Markdown 会保留文章头并嵌入尚未发布的图片。

保存时图片与文章一起提交，图片存入 `public/images/<文章路径>/`。只有正文仍引用的新图片会上传。提交成功后等 GitHub Actions 完成再刷新，构建失败时线上仍保留旧版，需要检查 Actions 并在仓库修复。遇到版本冲突请导出后刷新合并。

### 首次启用

静态站点推送不会更新 Python 服务。使用仅授权给 `wingsluo1123/wingsluo.com` 的 GitHub fine-grained token，授予 Contents 读写权限，确保能提交到 `feat/astropaper-blog`。在服务器上从新版源码目录以 root 使用 Bash 执行，保留已有的登录配置。先核对 Caddyfile 与线上自定义设置。

```bash
install -m 755 deploy/access-server.py /opt/wingsluo-access/access-server.py
read -rsp 'GitHub token: ' token
echo
if [ -n "$token" ]; then
  install -m 640 -o root -g blogaccess /dev/null /etc/wingsluo-access/github-token
  printf '%s' "$token" > /etc/wingsluo-access/github-token
fi
unset token
systemctl restart wingsluo-access
caddy validate --config deploy/Caddyfile &&
  install -m 644 deploy/Caddyfile /etc/caddy/Caddyfile &&
  systemctl reload caddy
```

令牌只放在服务器配置文件中。撤销令牌或移走该文件即可停止发布。网站服务通过 GitHub Contents API 核对原文，目标路径和文章头来自当前部署的 edit-source 数据。纯文本使用文件 SHA 提交。带图发布通过 Git Data API 创建一棵包含正文和图片的树及一次提交，仅允许快进更新博客分支。升级时先更新 Python 服务，再部署静态站点。未登录的编辑接口应返回 401，同源登录后才可发布。纯静态预览支持编辑和导出，无法提交。
