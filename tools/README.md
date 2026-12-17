# tools 工具目录

这里集中存放开发、资源同步、原生辅助进程编译与发布打包脚本。脚本本身不含业务逻辑；应用运行时代码在 `src/` 与 `native/`。

| 文件 | 用途 | 常用命令 |
| --- | --- | --- |
| `ensure-electron.mjs` | 使用项目内缓存安装 Electron 二进制，失败时尝试 npmmirror | `npm run ensure-electron` |
| `dev.mjs` | 并行启动 Vite 开发服务器、主进程 TypeScript 监听和 Electron 窗口 | `npm run dev` |
| `sync-assets.mjs` | 把 `assets/logo/` 同步到 `build/` 固定路径；`--check` 只校验不写入 | `npm run assets:sync` / `npm run assets:check` |
| `build-icons.py` | 把 `assets/logo/icon.png` 打包成 ICO、ICNS 和 Linux 多尺寸图标 | `python3 tools/build-icons.py` |
| `build-macos-shield.mjs` | 编译并 ad-hoc 签名 macOS `ByteBreezeShield.app` | `npm run build:shield:mac` |
| `build-dotnet-shield.mjs` | 使用 .NET 发布单文件 Windows/Linux 原生辅助进程 | `npm run build:shield:win` / `npm run build:shield:linux` |
| `after-pack.cjs` | electron-builder 打包后给 macOS 嵌套辅助进程与外层应用签名的 hook | 由 `npm run dist:mac` 自动调用 |

图标修改流程见 [`assets/README.md`](../assets/README.md)。所有脚本不写代码注释，机制说明统一放在本文件、README 或 AGENTS.md。
