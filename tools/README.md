# tools 工具目录

这里只放跨平台的仓库工具。通用应用源码在 `App/Windows-Mac-Linux/`，平台源码与构建脚本分别在 `App/Mac/`、`App/Windows/`、`App/Linux/`。

| 文件 | 用途 | 常用命令 |
| --- | --- | --- |
| `ensure-electron.mjs` | 使用项目内缓存安装 Electron 二进制，失败时尝试 npmmirror | `npm run ensure-electron` |
| `dev.mjs` | 并行启动 Vite、`App/Windows-Mac-Linux/tsconfig.node.json` 监听器和 Electron 窗口 | `npm run dev` |
| `sync-assets.mjs` | 把 `assets/logo/` 同步到 `App/Windows-Mac-Linux/build/` 固定路径；`--check` 只校验不写入 | `npm run assets:sync` / `npm run assets:check` |
| `build-icons.py` | 把 `assets/logo/icon.png` 打包成 ICO、ICNS 和 Linux 多尺寸图标 | `python3 tools/build-icons.py` |

平台专属命令：

- macOS：`App/Mac/build.mjs` 编译 `App/Mac/KeyboardShield.swift` 到 `Build/Mac/shield/darwin/ByteBreezeShield.app`；`App/Mac/after-pack.cjs` 负责打包后的 ad-hoc 签名。
- Windows：`App/Windows/build.mjs` 发布 `App/Windows/KeyboardShield/KeyboardShield.csproj` 到 `Build/Windows/shield/win32/ByteBreezeShield.exe`。
- Linux：`App/Linux/build.mjs` 发布 `App/Linux/KeyboardShield/KeyboardShield.csproj` 到 `Build/Linux/shield/linux/ByteBreezeShield`。
- `npm run dist:*` 将构建好的项目与安装包输出到 `Build/Mac/`、`Build/Windows/`、`Build/Linux/`。

图标修改流程见 [`assets/README.md`](../assets/README.md)。所有脚本不写代码注释，机制说明统一放在本文件、README 或 AGENTS.md。
