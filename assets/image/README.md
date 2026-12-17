# assets/image

当前 ByteBreeze 没有独立位图插画或背景图。扬声器选项插图由 [`App/Windows-Mac-Linux/renderer/components/SpeakerIllustration.tsx`](../../App/Windows-Mac-Linux/renderer/components/SpeakerIllustration.tsx) 用内联 SVG 绘制，品牌标记由 [`App/Windows-Mac-Linux/renderer/components/BrandMark.tsx`](../../App/Windows-Mac-Linux/renderer/components/BrandMark.tsx) 绘制；它们的描边、颜色和线宽跟随界面 token 与选中状态。

公共位图适合放在本目录的情况包括：两款以上界面共用的插画、启动图、背景图或需要反复替换的占位图。某个平台专属的营销截图、应用图标变体和构建产物不放在这里。

新增位图时：

- 保留可编辑矢量源或高分辨率母版，并同时提交实际使用的导出图。
- 在 `assets/README.md` 写明文件名、尺寸、体积、用途、来源和许可证。
- 如果某端必须读取固定路径，更新 `tools/sync-assets.mjs` 并启用 `--check` 防漂移检查。
