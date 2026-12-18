# assets 公共资源目录

这里保存 ByteBreeze 跨平台共用的品牌与视觉资源母版。`assets/logo/` 是唯一母版，`App/Windows-Mac-Linux/build/` 下的图标副本由 `tools/sync-assets.mjs` 同步生成，不手工修改副本。

## 目录清单

| 路径 | 内容 | 体积（约） |
| --- | --- | --- |
| `assets/logo/logo.svg` | 应用图标矢量母版，1024 × 1024，透明背景；米白圆角底板 + 墨绿双层声波 + 橙点，与界面内 BrandMark 一致 | 1 KB |
| `assets/logo/icon.png` | 1024 × 1024 透明 PNG 导出 | 97 KB |
| `assets/logo/icon.ico` | Windows 多尺寸图标（16–256） | 40 KB |
| `assets/logo/icon.icns` | macOS 应用图标 | 323 KB |
| `assets/logo/icons/` | Linux 图标目录，9 个 PNG（16–1024） | 236 KB |
| `assets/font/` | 字体母版目录；当前使用系统字体栈，无随包字体 | 见目录说明 |
| `assets/icon/` | 可复用图标母版目录；当前图标为项目内 React SVG 组件 | 见目录说明 |
| `assets/image/` | 公共插画/背景目录；当前扬声器插图为代码内 SVG，无独立位图 | 见目录说明 |

## 各端如何取用

| 端 | 取用路径 | 方式 |
| --- | --- | --- |
| macOS | `App/Windows-Mac-Linux/build/icon.icns` | `npm run assets:sync` 从 `assets/logo/icon.icns` 同步 |
| Windows | `App/Windows-Mac-Linux/build/icon.ico` | 从 `assets/logo/icon.ico` 同步 |
| Linux | `App/Windows-Mac-Linux/build/icons/` | 从 `assets/logo/icons/` 同步 |
| Electron 窗口与图标源 | `App/Windows-Mac-Linux/build/icon.png` | 从 `assets/logo/icon.png` 同步 |
| 界面内品牌标记 | `App/Windows-Mac-Linux/renderer/components/BrandMark.tsx` | 直接使用项目内 SVG 组件，与 `logo.svg` 保持同一造型和配色 |
| 界面内功能图标 | `App/Windows-Mac-Linux/renderer/components/Icon.tsx` | 统一的项目自制 SVG 图标集 |
| 扬声器插图 | `App/Windows-Mac-Linux/renderer/components/SpeakerIllustration.tsx` | 统一的项目自制 SVG 插图 |

## 更换 logo 或公共资源

1. 先修改唯一母版：`assets/logo/logo.svg`。不要直接改 `App/Windows-Mac-Linux/build/` 下的副本。
2. 从矢量母版导出 1024 × 1024、透明背景的 PNG，覆盖 `assets/logo/icon.png`。导出前确认圆角矩形主体和声波标记保持完整。
3. 重新打包图标变体：`python3 tools/build-icons.py`。需要 Python 3 与 Pillow；在 macOS 上还会调用 `iconutil` 生成 `icon.icns`。在非 macOS 环境重新生成时，应保留已有的 `icon.icns` 或回到 macOS 生成。
4. 同步到各端固定路径：`npm run assets:sync`，脚本会同步 12 个文件到 `App/Windows-Mac-Linux/build/`。
5. 运行 `npm run assets:check` 检查副本无漂移；`npm run verify` 和所有 `dist:*` 命令会自动执行同步或校验。
6. 如以后新增共用字体、图标字体或位图，分别放到 `assets/font/`、`assets/icon/`、`assets/image/`，并在本文件补充体积、来源、许可证和同步规则。

## 规则

- 只在这里维护一份母版；`App/Windows-Mac-Linux/build/` 下的图标是脚本生成的副本。
- 不放入某个平台专属的商店截图、安装包、缓存、构建产物、凭证或密钥。
- 新增第三方素材必须记录来源、许可证和是否需要署名；图标和插图优先保持项目自制 SVG。
- 修改品牌资源后至少运行一次 `npm run assets:sync && npm run assets:check && npm run verify`。
