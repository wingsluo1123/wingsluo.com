## 站内编辑

所有已登录读者都能修改已发布的 Markdown 正文。请只向可信作者分享登录密码，文章可包含 HTML，提交也会进入 Git 历史和仓库镜像。文章设置 `hideEditPost: true` 可以关闭该文章的编辑入口和接口。草稿、MDX 和独立页面不开放编辑。

点击“编辑文章”后按需加载 CodeMirror 6。“导出 Markdown”包含原始文章信息。未提交的修改不会存到浏览器。提交成功后等 GitHub Actions 完成再刷新，构建失败时线上仍保留旧版，需要检查 Actions 并在仓库修复。遇到版本冲突请导出后刷新合并。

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

令牌只放在服务器配置文件中。撤销令牌或移走该文件即可停止发布。网站服务通过 GitHub Contents API 核对原文并使用文件 SHA 提交，目标路径和文章头来自当前部署的 edit-source 数据。未登录请求应返回 401，同源登录后才可发布。纯静态预览支持编辑和导出，无法提交。
