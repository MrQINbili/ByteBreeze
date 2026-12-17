# assets/font

当前 ByteBreeze 不随包分发字体文件，界面使用系统字体栈（`App/Windows-Mac-Linux/renderer/styles/tokens.css` 中的 `--font-sans` 与 `--font-number`）：

- 中文与正文：`PingFang SC`、`Microsoft YaHei`、`Noto Sans CJK SC` 等系统字体。
- 拉丁与数字：`Avenir Next`、`SF Pro Display`、`Segoe UI`、`SF Mono` 等系统字体。

这样做可以让安装包保持较小体积，并避免额外字体授权问题。如果以后需要统一跨平台字形，在引入前应确认授权允许随应用分发和嵌入，并按字族在此建立母版目录，例如 `assets/font/<字族>/ttf/` 与 `woff2/`。

新增字体后需要：

1. 记录来源、许可证和是否允许商用；本项目当前采用 CC BY-NC-ND 4.0，不得引入与本许可冲突的素材。
2. 提供可用的源文件与网页/桌面用子集，不要直接放入构建缓存或指纹化产物。
3. 使用可 import 的路径引用母版；若某端路径写死，更新 `tools/sync-assets.mjs` 并加入 `--check` 校验。
