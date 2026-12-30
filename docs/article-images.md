# 文章图片加载优化

文章里的 Markdown 图片和 Typora 写入的 HTML `<img>` 都由构建后的 HTML 统一处理，源 Markdown 和 `public/images/` 里的原图保持不变。

## 构建产物

`npm run build` 在 `astro build` 之后运行 `optimize-images.mjs`：

- 扫描构建后的文章 HTML，找到引用 `/images/` 的 `<img>`。
- 对 PNG、JPEG、静态 WebP 用 Sharp 生成 WebP 响应式版本：宽度不超过原图时取 480、960、1600 像素，并保留原图宽度的一档；不会放大图片。动图、GIF 和 SVG 不处理。
- 文件名使用原图内容哈希和实际宽度，例如 `/_optimized-images/<16 位哈希>-960.webp`，只写入 `dist/`，不提交进仓库。
- 为图片写入真实 `width`、`height`，防止加载时页面抖动；加入 `srcset`、`sizes`，让浏览器按屏幕宽度和像素密度选择合适的一档。
- 每篇文章第一张图片 `loading="eager"`、`fetchpriority="high"`；其余图片 `loading="lazy"`、`decoding="async"`，滚动到附近才发起请求。
- 额外记录 `data-zoom-src` 指向该图最大的优化版本，供灯箱放大查看使用。

### 进入编辑模式时不重排

`optimize-images.mjs` 还会把每张原图的宽高、优化后的 `src`／`srcset` 写入 `dist/edit-source/<文章 ID>.json` 的 `imageInfo`。Tiptap 编辑器渲染已有图片时直接使用同一套响应式 WebP、真实宽高、`loading="lazy"` 和 `decoding="async"`：

- 原图尚未请求前，段落已经按真实比例占好高度；编辑器中不再把 100 多张原图从零高度撑开。
- 编辑器里的图片和阅读页一样居中：只有一张图的段落保留紧凑的行内图片并居中显示；夹有文字或含多张图的段落由 ProseMirror 装饰类单独把每张图排成居中的块，文字仍保持左对齐。包含图片的段落采用与阅读页相同的 `2em` 上下间距，切换编辑模式时文章总高度基本不变。
- 进入编辑时先记录视野中正在阅读的元素，再显示标题／简介／标签面板并切换为 Tiptap，随后按新布局恢复该元素的屏幕位置；从编辑返回预览时同样处理面板收起造成的位移。
- 本地缓存的本机预览也会保存这份图片尺寸信息，刷新后继续使用优化版本。

## 占位和渐显

构建后的图片带有 `data-progressive` 属性。加载完成前显示随主题变化的占位底色和轻微流光；图片加载后加上 `is-loaded` 淡入显示。若加载失败则停止占位，不遮挡替代文字。系统开启“减少动态效果”时禁用动画。脚本在文章页加载时为图片绑定一次性的 `load` / `error` 事件，已经命中的缓存图片直接显示，不重复播放动画。

## 浏览器缓存

生产环境由 `deploy/Caddyfile` 设置缓存策略：

| 路径                                                  | Cache-Control                          |
| ----------------------------------------------------- | -------------------------------------- |
| HTML、编辑接口、搜索索引等其余内容                    | `private, no-store, max-age=0`         |
| `/_optimized-images/*`、`/_astro/*`（内容哈希文件名） | `private, max-age=31536000, immutable` |
| `/images/*`（编辑器和旧链接直接引用的原图）           | `private, max-age=604800`              |

缓存均为 `private`，只保存在已登录用户的浏览器里，不进入 CDN 或共享代理缓存。访问保护仍由 Caddy `forward_auth` 在每个网络请求上执行；退出登录的 `Clear-Site-Data: "cache", "cookies"` 会清除这些私有缓存。

## 实测参考

`computer-networks` 一文有 101 张图片，原图合计约 25 MiB。1440×1000 桌面视口首次打开时，只请求视口附近的 5 张优化图，合计约 0.16 MiB；其余图片在滚动接近时再加载。点击放大时灯箱读取最大优化版本，而不是按栏宽选择的较小版本。
