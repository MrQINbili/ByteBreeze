# ByteBreeze

**ByteBreeze — 给电脑扬声器做一次 15 秒的日常低频清洁护理。** 清洁期间自动关闭显示器、屏蔽键盘、隐藏鼠标；结束或长按退出后自动恢复。

技术栈：Electron + React + TypeScript + Vite；原生辅助进程使用 Swift（macOS）与 C# / .NET 10（Windows、Linux）；electron-builder 生成三平台安装包。

## 仓库结构

```text
ByteBreeze/
├── assets/                 # 公共资源母版，各端从这取（logo / font / icon / image）
│   ├── README.md           # 资产清单（含体积）、取用方式与换图流程
│   ├── logo/               # logo.svg 母版 + icon.png/.ico/.icns + icons/ 多尺寸
│   ├── font/               # 字体母版目录；当前使用系统字体栈
│   ├── icon/               # 公共图标母版说明；当前用项目内 React SVG 图标
│   └── image/              # 公共插画/背景目录；当前插图在组件内用 SVG
├── src/                    # 应用源码
│   ├── main/               # Electron 主进程、会话状态机、设置、IPC、覆盖层窗口
│   ├── preload/            # contextIsolation + sandbox 下的白名单桥接 API
│   ├── renderer/           # React 主界面、设置/静音弹窗、锁定覆盖层、本地 Web Audio、样式 token
│   └── shared/             # 常量、设置校验、快捷键白名单、协议事件解析、音频配方
├── native/                 # 原生辅助进程源码
│   ├── macos/              # Swift：CGEventTap 键盘屏蔽、鼠标隐藏、显示器与 CoreAudio 控制
│   └── dotnet/KeyboardShield/ # C#：Windows 低层键盘钩子 + NAudio；Linux X11 键盘/指针抓取 + 音量/熄屏工具
├── tools/                  # 开发、资源同步、原生编译、打包与签名 hook（原 scripts/ 已迁移至此）
├── tests/                  # Vitest 单元测试、静默 Electron 端到端测试、模拟辅助进程
├── docs/                   # 完整需求文档集（入口见 docs/README.md）
├── plan/                   # M1–M4 里程碑与验收点
├── build/                  # 由 assets/logo 通过 tools/sync-assets.mjs 同步的图标副本
├── .github/workflows/      # 三平台原生 runner 构建与产物上传
├── .gitignore              # 忽略缓存、生成物、依赖、安装包与本地密钥
├── package.json            # 脚本、依赖、electron-builder 打包配置
├── package-lock.json       # npm 依赖锁定
├── tsconfig.node.json      # 主进程、preload、共享代码 TypeScript 配置
├── tsconfig.renderer.json  # 渲染进程 TypeScript 配置
├── vite.config.mts         # Vite 渲染构建配置
├── vitest.config.mts       # Vitest 单元测试配置
├── AGENTS.md               # 协作红线、目录约定与验证门禁
├── LICENSE                 # CC BY-NC-ND 4.0：禁止盈利/商业使用与修改
└── README.md               # 本文件；详细文档见 docs/README.md
```

后续如果要加字体、公共位图或桌面更新器，先在 `assets/` 对应分类补母版和说明，再在 `src/`、`native/` 或 `tools/` 增加实现；不要绕过资源母版直接改 `build/` 副本。

## 目录与产物规矩

- **纳入 git**：`src/`、`native/`、`tools/`、`tests/`、`docs/`、`plan/`、`assets/` 母版、`build/` 中由同步脚本生成的图标副本、根目录配置与文档。
- **不进 git、随时可以删除**：`node_modules/`、`.cache/`、`.tmp/`、`dist/`、`test-results/`、`resources/`、`release/` 以及 `native/**/bin/`、`native/**/obj/`；这些路径已写入 `.gitignore`。
- **安装包与验收产物**：`npm run dist:*` 输出到 `release/`，`npm run test:e2e` 截图输出到 `test-results/`；对外交付或验收完成后应清理本地生成物，不把安装包和截图提交进仓库。
- **敏感内容**：密钥、证书、`.env`、真实用户 `settings.json` 永不进入仓库；示例只写键名和假值。
- **当前工作区**：已清理全部生成物、依赖与缓存，只保留受版本控制的源码、母版资源与文档；重新开发前按下一节安装依赖即可。

## 在线环境

| 用途 | 地址 | 部署位置 |
| --- | --- | --- |
| 在线服务 / 应用后端 | 未上线（纯本地桌面应用，无服务器、域名、端口或数据库） | 不适用 |
| 源码仓库 | [github.com/MrQINbili/ByteBreeze](https://github.com/MrQINbili/ByteBreeze) | GitHub |
| 开发者本机预览 | `http://127.0.0.1:5173`（仅 `npm run dev` 的 Vite 本地开发服务） | 开发机本机回环地址 |
| 安装包 | 运行 `npm run dist:mac` / `dist:win` / `dist:linux` 后输出到 `release/`；当前未建立自动 GitHub Release | 本地 `release/` |

## 本机开发

环境要求：Node.js 24+（当前验证 Node 26）、npm；macOS 编译原生辅助进程需要 Xcode Command Line Tools；Windows/Linux 原生辅助进程需要 .NET 10 SDK；只有重新生成图标时才需要 Python 3 + Pillow。

```bash
npm install --cache .cache/npm
npm run ensure-electron
npm run dev
```

`ensure-electron` 将 Electron 二进制下载到项目内 `.cache/electron`，先尝试官方源，失败后尝试 npmmirror。`npm run dev` 会启动本地 Vite、主进程监听和 Electron 窗口。

常用命令：

```bash
npm run assets:check      # 校验 assets/logo 与 build 副本无漂移
npm run assets:sync       # 从 assets/logo 同步图标到 build/
npm run verify            # assets:check + 类型检查 + 单元测试 + 构建
npm run test:e2e          # 静默端到端测试；截图输出到 test-results/
npm run build:shield:mac  # 编译 macOS 原生辅助进程
npm run build:shield:win  # 编译 Windows 原生辅助进程
npm run build:shield:linux # 编译 Linux 原生辅助进程
```

详细环境、常见报错与打包前置条件见 [docs/本机开发.md](docs/本机开发.md)。**自动化测试全程静默**：`BYTEBREEZE_TEST_AUDIO_SILENT=1`、`--mute-audio` 和桩音频状态共同保证不发声；不要移除这些保护去“测试声音”。

## 核心功能与平台边界

- 选择 1 / 2 / 3 个扬声器（默认推荐 2 个）；选择 3 个时必须勾选确认音量叠加警示才能开始。
- 清洁时长 15 秒，由主进程计时器自动停止；停止顺序为音频 → 唤醒屏幕 → 解除键盘锁定 → 恢复鼠标与主窗口。
- 退出快捷键默认同时按住左 Shift + 右 Shift **2 秒**；在设置中可录制 1–3 个新按键，提前松开则倒计时重置并重新熄屏。
- 锁定界面为纯黑全屏：平时只显示一行无边框、无底色、无胶囊的中灰色纯文字提示；按下退出键后隐藏提示，只显示紧凑的秒数与进度环；鼠标指针由原生辅助进程与 CSS 双层隐藏。
- 开始前检查默认输出设备静音状态；静音或无可用设备时弹窗询问，确认后开启静音开关并重新读取状态作为静默检测，**不播放测试声**；暂不开启则禁用开始按钮。
- 清洁声波使用 Web Audio 本地实时合成（约 60–180 Hz 脉冲/扫频，带增益包络与压缩器），不加载外链音频，离线可用。

| 平台 | 支持与限制 | 权限 / 依赖 |
| --- | --- | --- |
| macOS 12+ Apple Silicon | 当前产物 arm64 `.dmg`；应用为 ad-hoc 签名、未公证，Gatekeeper 提示时右键「打开」或到隐私与安全性中允许 | 首次使用需在「系统设置 → 隐私与安全性 → 辅助功能」给 `ByteBreezeShield` 授权；静音检测走 CoreAudio |
| Windows x64 | 无法拦截 `Ctrl+Alt+Del` 等系统安全序列；安装包当前未配置代码签名证书，可能触发 SmartScreen 提示 | 静音检测与开启使用 NAudio / CoreAudio；辅助进程为自包含单文件，无需安装 .NET |
| Linux x64 | 仅支持 X11；Wayland 或缺少 `xset` 时明确提示并禁用开始。AppImage 如遇 FUSE 问题可安装 `libfuse2` 或使用 `--appimage-extract-and-run`；`.deb` 可 `sudo apt install ./ByteBreeze-1.0.0-amd64.deb` | 需要 `x11-xserver-utils` 提供 `xset`；静音检测按 `pactl` → `wpctl` → `amixer` 回退，不可用时跳过检测不阻塞 |

当前验证状态：macOS 本机完成类型检查、10 项单元测试、8 个静默端到端场景、打包应用启动冒烟、DMG 校验与签名校验；Windows 与 Linux 已实际构建安装包但**未在对应系统真机运行验收**。真实系统级键盘屏蔽、熄屏与系统静音开关操作需要授予权限后在主屏幕手动验收，详见 [docs/验收标准.md](docs/验收标准.md) 与 [docs/未完成事项.md](docs/未完成事项.md)。

## 发版

```bash
npm run assets:sync
npm run verify
npm run test:e2e
npm run dist:mac   # release/ByteBreeze-1.0.0-arm64.dmg
npm run dist:win   # release/ByteBreeze-Setup-1.0.0-x64.exe + ByteBreeze-Portable-1.0.0-x64.exe
npm run dist:linux # release/ByteBreeze-1.0.0-x86_64.AppImage + ByteBreeze-1.0.0-amd64.deb
```

`dist:*` 会自动同步 `assets/logo` 到 `build/`、安装 Electron、构建应用与对应原生辅助进程，然后调用 electron-builder；macOS 由 `tools/after-pack.cjs` 给嵌套的 `ByteBreezeShield.app` 与外层应用做 ad-hoc 签名。发布前核对 `release/SHA256SUMS.txt`（如已生成）；完整步骤、回滚与签名说明见 [docs/部署方案.md](docs/部署方案.md)。

## 文档

所有需求、接口、数据、部署、开发与验收说明从 [docs/README.md](docs/README.md) 进入。重点入口：

- [产品概述](docs/需求-产品概述.md) · [功能清单](docs/需求-功能清单.md) · [非功能需求](docs/需求-非功能需求.md)
- [接口清单](docs/接口清单.md) · [数据模型](docs/数据模型.md) · [部署方案](docs/部署方案.md)
- [本机开发](docs/本机开发.md) · [验收标准](docs/验收标准.md) · [未完成事项](docs/未完成事项.md)
- [里程碑](plan/里程碑.md) · [公共资源说明](assets/README.md) · [协作约定](AGENTS.md)

## 授权声明

项目采用 **CC BY-NC-ND 4.0（署名—非商业性使用—禁止演绎 4.0 国际）**，完整文本见 [LICENSE](LICENSE)。

- **不允许盈利或商业使用**：不得出售、付费分发、付费安装、广告或订阅变现或捆绑商业服务；即使公开源码也不能商用。
- **不允许修改代码**：不得修改、改编、翻译源代码或发布衍生版本。
- 允许非商业目的的原样使用与分享，但必须保留署名、版权声明和许可声明，不得附加额外限制。
- 该许可不是 OSI 认可的开源许可证；Electron、React、NAudio 等第三方组件继续适用各自许可证。
