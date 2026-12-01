# 博客访问密码

生产站点由 Caddy 和仅监听 `127.0.0.1:4323` 的 Python 服务验证访问密码。
访问首页、文章、搜索索引、图片或附件前都要先登录；登录页不加载任何博客正文。
登录后返回最初请求的页面，登录状态保留 7 天，页脚“退出登录”可清除登录状态。
同一 IP 在 10 分钟内输错 10 次后暂时限制重试。

密码只保存在服务器的加盐 PBKDF2 哈希配置中，登录 Cookie 使用签名、Secure 和 HttpOnly。
网页和 Git 仓库中均不包含访问密码。已公开的源码仓库、以前下载的文件不受这个登录入口控制。

## 修改密码

以 root 登录阿里云后运行：

```bash
python3 /opt/wingsluo-access/set-access-password.py
```

按提示输入两遍新密码，输入时不显示字符。程序会重启验证服务，所有旧登录状态立即失效。
配置文件为 `/etc/wingsluo-access/credentials.json`，不要提交到仓库。

## 服务与部署

```bash
systemctl status wingsluo-access
journalctl -u wingsluo-access -n 50 --no-pager
curl -I https://wingsluo.com/
curl http://127.0.0.1:4322/deployment.json
```

第一个 HTTP 请求未登录时应返回 303，跳转到密码页。第二个地址仅供服务器本机的部署检查使用，
不能从公网访问，保持原来的推送自动部署流程。
如果密码服务停止，Caddy 拒绝访问正文，不会绕过验证。

初始化安装时，先安装 `access-server.py`、`set-access-password.py`
到 `/opt/wingsluo-access/`，创建系统用户 `blogaccess`，安装 `wingsluo-access.service`，
设置密码并启动服务，再验证和加载 `deploy/Caddyfile`。
同时把新版 `deploy/receive-release.py` 安装到 `/usr/local/bin/wingsluo-deploy`。
日常文章更新只替换静态文件，不覆盖验证服务与密码配置。

登录页源文件为 `src/pages/access-login.astro`，直接复用博客的布局、页头、页脚、字体和主题脚本。
验证服务读取当前发布版本中构建出的登录页，之后修改博客主题会同步更新登录页。
`prepare-access.mjs` 在构建时生成登录页的静态资源白名单，未登录时仅放行此页面需要的样式、字体、脚本和图标，文章及附件仍需验证。
构建同时生成可信内联脚本的 CSP 哈希，确保登录后通过客户端路由打开文章时，阅读进度条等功能正常执行。
登录表单使用 Astro ClientRouter，与文章跳转共用页面过渡效果；关闭 JavaScript 时仍可正常提交密码，减少动态效果偏好由 Astro 自动处理。

`public/_redirects` 让 Cloudflare 的备用部署跳转到带密码验证的主站，避免备用站直接展示正文。
