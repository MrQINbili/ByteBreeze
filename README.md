# ByteBreeze

**ByteBreeze — 桌面清洁护理工具：键盘清洁、屏幕清洁、键盘 + 屏幕组合清洁，以及独立的声音（扬声器）清洁。** 声音清洁绝不与键盘或屏幕清洁组合；键盘清洁在应用内进行，不黑屏。

技术栈：Electron + React + TypeScript + Vite；原生辅助进程使用 Swift（macOS）与 C# / .NET 10（Windows、Linux）；electron-builder 生成三平台安装包。

## 仓库结构

```text
ByteBreeze/
├── App/                         # 所有应用项目文件
│   ├── Windows-Mac-Linux/       # 三平台通用的 React/Electron 项目（只放这一份）
│   │   ├── package.json         # 该 Node/Electron 项目的依赖、脚本与 electron-builder 配置
│   │   ├── package-lock.json    # npm 依赖锁定（属于这个通用项目）
│   │   ├── node_modules/        # npm 安装的依赖组件（本机生成，不进 git）
│   │   ├── main/                # Electron 主进程、会话状态机、设置、IPC、覆盖层窗口
│   │   ├── preload/             # contextIsolation + sandbox 下的白名单桥接 API
│   │   ├── renderer/            # React 主界面、设置/静音弹窗、锁定覆盖层、本地 Web Audio、样式 token
│   │   ├── shared/              # 常量、设置校验、快捷键白名单、协议事件解析、音频配方
│   │   ├── tsconfig.node.json   # 主进程、preload、共享代码 TypeScript 配置
│   │   ├── tsconfig.renderer.json # 渲染进程 TypeScript 配置
│   │   ├── vite.config.mts      # Vite 渲染构建配置
│   │   ├── vitest.config.mts    # Vitest 单元测试配置
│   │   ├── build/               # 由 assets/logo 同步的 electron-builder 图标副本
│   │   ├── after-pack.cjs       # 调用 App/Mac/after-pack.cjs 的项目内 hook 入口
│   │   └── dist/                # 本机生成（不进 git）：通用应用编译输出
│   ├── Mac/                     # macOS 专属项目文件
│   │   ├── KeyboardShield.swift # Swift：CGEventTap 键盘屏蔽、鼠标隐藏、显示器与 CoreAudio
│   │   ├── build.mjs            # 编译辅助进程到 Build/Mac/shield/darwin/
│   │   └── after-pack.cjs       # electron-builder 打包后 ad-hoc 签名 hook
│   ├── Windows/                 # Windows 专属项目文件
│   │   ├── KeyboardShield/      # C# 项目：WH_KEYBOARD_LL + NAudio
│   │   └── build.mjs            # 编译辅助进程到 Build/Windows/shield/win32/
│   └── Linux/                   # Linux 专属项目文件
│       ├── KeyboardShield/      # C# 项目：X11 抓取 + xset + PulseAudio/WirePlumber/ALSA 回退
│       └── build.mjs            # 编译辅助进程到 Build/Linux/shield/linux/
├── Build/                       # 本机构建产物根目录
│   ├── README.md                # 输出目录约定与生成方式
│   ├── Mac/                     # Mac 构建好的 ByteBreeze.app/ByteBreezeShield.app + .dmg 安装包
│   ├── Windows/                 # Windows 构建好的 win-unpacked/ByteBreezeShield.exe + 单一 Setup .exe
│   └── Linux/                   # Linux 构建好的 linux-unpacked/ByteBreezeShield + 单一 AppImage
├── assets/                      # 公共资源母版，各端从这取（logo / font / icon / image）
│   ├── README.md                # 资产清单（含体积）、取用方式与换图流程
│   ├── logo/                    # logo.svg 母版 + icon.png/.ico/.icns + icons/ 多尺寸
│   ├── font/                    # 字体母版目录；当前使用系统字体栈
│   ├── icon/                    # 公共图标母版说明；当前用项目内 React SVG 图标
│   └── image/                   # 公共插画/背景目录；当前插图在组件内用 SVG
├── docs/                        # 完整需求文档集（入口见 docs/README.md）
├── plan/                        # M1–M4 里程碑与验收点
├── tests/                       # Vitest 单元测试、静默 Electron 端到端测试、模拟辅助进程
├── tools/                       # 通用仓库工具：Electron 安装、开发启动、资源同步、图标打包
├── .github/workflows/           # 三平台原生 runner 构建与产物上传
├── .gitignore                   # 忽略依赖、缓存、App 编译输出、Build/Mac|Windows|Linux 与测试截图
├── package.json                 # 仓库级命令入口（只转发到 App/Windows-Mac-Linux 的项目脚本）
├── AGENTS.md                    # 协作红线、目录约定与验证门禁
├── LICENSE                      # CC BY-NC-ND 4.0：禁止盈利/商业使用与修改
└── README.md                    # 本文件；详细文档见 docs/README.md
```

规则：**通用项目只在 `App/Windows-Mac-Linux/` 维护一份**；平台专属源码分别放 `App/Mac/`、`App/Windows/`、`App/Linux/`；平台构建好的项目和安装包统一放 `Build/Mac/`、`Build/Windows/`、`Build/Linux/`，不散落在根目录。

## 目录与产物规矩

- **纳入 git**：`App/Windows-Mac-Linux/` 的源码、配置与 `build/` 图标副本；`App/Mac/`、`App/Windows/`、`App/Linux/` 的平台项目与构建脚本；`tools/`、`tests/`、`docs/`、`plan/`、`assets/`；`Build/README.md`；根目录配置与文档。
- **不进 git、随时可以删除**：`node_modules/`（位于 `App/Windows-Mac-Linux/node_modules/`）、`.cache/`、`.tmp/`、`test-results/`、`App/Windows-Mac-Linux/dist/`、`App/Windows-Mac-Linux/release/`、`App/dist/`、`Build/Mac/`、`Build/Windows/`、`Build/Linux/`、`App/Windows/KeyboardShield/bin/`、`App/Windows/KeyboardShield/obj/`、`App/Linux/KeyboardShield/bin/`、`App/Linux/KeyboardShield/obj/` 以及 `*.log`；这些路径已写入 `.gitignore`。
- **构建输出位置**：
  - 通用应用编译输出 → `App/Windows-Mac-Linux/dist/`
  - Mac 平台项目与安装包 → `Build/Mac/`（`shield/darwin/`、`mac-arm64/ByteBreeze.app`、`.dmg`）
  - Windows 平台项目与安装包 → `Build/Windows/`（`shield/win32/`、`win-unpacked/`、单一 `ByteBreeze-Setup-1.0.0-x64.exe`）
  - Linux 平台项目与安装包 → `Build/Linux/`（`shield/linux/`、`linux-unpacked/`、单一 `ByteBreeze-1.0.0-x86_64.AppImage`）
  - 端到端截图 → `test-results/`
- **清理**：验收或交付后删除这些生成物与缓存；当前工作区只保留受版本控制的源码、母版资源与文档。
- **敏感内容**：密钥、证书、`.env`、真实用户 `settings.json` 永不进入仓库；示例只写键名和假值。

## 在线环境

| 用途 | 地址 | 部署位置 |
| --- | --- | --- |
| 在线服务 / 应用后端 | 未上线（纯本地桌面应用，无服务器、域名、端口或数据库） | 不适用 |
| 源码仓库 | [github.com/MrQINbili/ByteBreeze](https://github.com/MrQINbili/ByteBreeze) | GitHub |
| 开发者本机预览 | `http://127.0.0.1:5173`（仅 `npm run dev` 的 Vite 本地开发服务） | 开发机本机回环地址 |
| 安装包 | 运行 `npm run dist:mac` / `dist:win` / `dist:linux` 后分别输出到 `Build/Mac/`、`Build/Windows/`、`Build/Linux/`；每平台只有一个安装包文件（`.dmg` / Setup `.exe` / `.AppImage`），并自动清理 blockmap、更新 yml 等非安装包文件；当前未建立自动 GitHub Release | `Build/<平台>/` |

## 本机开发

环境要求：Node.js 24+（当前验证 Node 26）、npm；macOS 编译原生辅助进程需要 Xcode Command Line Tools；Windows/Linux 原生辅助进程需要 .NET 10 SDK（脚本优先使用项目 `.cache/dotnet`）；只有重新生成图标时才需要 Python 3 + Pillow。

```bash
npm run setup
npm run ensure-electron
npm run dev
```

根目录 `package.json` 只是命令入口；`npm run setup` 会在 `App/Windows-Mac-Linux/` 中执行 npm 安装，把 `node_modules/`、`package-lock.json` 和 Electron 缓存都留在该 Node/React 项目目录内。`ensure-electron` 将 Electron 二进制下载到 `App/Windows-Mac-Linux/.cache/electron`，先尝试官方源，失败后尝试 npmmirror。`npm run dev` 会启动本地 Vite、主进程监听和 Electron 窗口。

常用命令：

```bash
npm run assets:check        # 校验 assets/logo 与 App/Windows-Mac-Linux/build 副本无漂移
npm run assets:sync         # 从 assets/logo 同步图标到 App/Windows-Mac-Linux/build/
npm run verify              # assets:check + 类型检查 + 单元测试 + 构建
npm run test:e2e            # 静默端到端测试；截图输出到 test-results/
npm run build:shield:mac    # 编译 macOS 辅助进程 → Build/Mac/shield/darwin/
npm run build:shield:win    # 编译 Windows 辅助进程 → Build/Windows/shield/win32/
npm run build:shield:linux  # 编译 Linux 辅助进程 → Build/Linux/shield/linux/
```

详细环境、常见报错与打包前置条件见 [docs/本机开发.md](docs/本机开发.md)。**自动化测试全程静默**：`BYTEBREEZE_TEST_AUDIO_SILENT=1`、`--mute-audio` 和桩音频状态共同保证不发声；不要移除这些保护去“测试声音”。

## 核心功能与平台边界

- **键盘清洁**：进入应用内的键盘清洁模式，屏幕保持点亮，不黑屏；键盘输入被全局屏蔽，长按退出快捷键 **2 秒**退出（按住时在应用内显示倒计时）。
- **屏幕清洁**：显示纯黑全屏覆盖层，不锁定键盘；按任意键或点击鼠标即可退出。
- **键盘 + 屏幕清洁**：两种方式可同时选择，开始后屏幕变黑并锁定键盘；界面只显示一行灰色纯文字退出提示，完整按住快捷键后在同一中心位置平滑切换为紧凑秒数与进度环，松开任意键平滑退场并恢复提示。
- **声音清洁**：只能单独选择，绝对不能与键盘清洁或屏幕清洁同时选择。选择声音清洁会自动清空其他模式；选择键盘或屏幕会清掉声音模式。声音清洁在应用内播放 15 秒低频声波并自动停止，不锁定键盘、不黑屏，可在播放中手动停止。
- 选择 1 / 2 / 3 个扬声器（仅声音清洁使用，默认推荐 2 个）；选择 3 个时必须勾选确认音量叠加警示才能开始。
- 退出快捷键默认同时按住左 Shift + 右 Shift **2 秒**；在设置中可录制 1–3 个新按键；只用于键盘清洁与键盘 + 屏幕组合模式。
- 开始声音清洁前检查默认输出设备静音状态；静音或无可用设备时弹窗询问，确认后开启静音开关并重新读取状态作为静默检测，**不播放测试声**。
- 声音清洁的清洁声波使用 Web Audio 本地实时合成（约 60–180 Hz 脉冲/扫频，带增益包络与压缩器），不加载外链音频，离线可用。

| 平台 | 支持与限制 | 权限 / 依赖 |
| --- | --- | --- |
| macOS 12+ Apple Silicon | 当前产物 arm64 `.dmg`；应用为 ad-hoc 签名、未公证，Gatekeeper 提示时右键「打开」或到隐私与安全性中允许 | 首次使用需在「系统设置 → 隐私与安全性 → 辅助功能」给 `ByteBreezeShield` 授权；静音检测走 CoreAudio |
| Windows x64 | 无法拦截 `Ctrl+Alt+Del` 等系统安全序列；安装包当前未配置代码签名证书，可能触发 SmartScreen 提示 | 静音检测与开启使用 NAudio / CoreAudio；辅助进程为自包含单文件，无需安装 .NET |
| Linux x64 | 仅支持 X11；Wayland 或缺少 `xset` 时明确提示并禁用开始。使用单一 AppImage 安装包，如遇 FUSE 问题可安装 `libfuse2` 或使用 `--appimage-extract-and-run` | 需要 `x11-xserver-utils` 提供 `xset`；静音检测按 `pactl` → `wpctl` → `amixer` 回退，不可用时跳过检测不阻塞 |

当前验证状态：macOS 本机完成类型检查、11 项单元测试、11 个静默端到端场景（覆盖模式互斥、键盘应用内模式、屏幕单击退出、键盘 + 屏幕组合、声音独立播放/停止/15 秒自动停止与异常恢复）；Windows 与 Linux 已构建辅助进程与安装包但**未在对应系统真机运行验收**。真实系统级键盘屏蔽、熄屏与系统静音开关操作需要授予权限后在主屏幕手动验收，详见 [docs/验收标准.md](docs/验收标准.md) 与 [docs/未完成事项.md](docs/未完成事项.md)。

## 发版

```bash
npm run assets:sync
npm run verify
npm run test:e2e
npm run dist:mac   # Build/Mac/ByteBreeze-1.0.0-arm64.dmg + 构建好的 ByteBreeze.app
npm run dist:win   # Build/Windows/ByteBreeze-Setup-1.0.0-x64.exe（唯一安装包）+ win-unpacked
npm run dist:linux # Build/Linux/ByteBreeze-1.0.0-x86_64.AppImage（唯一安装包）+ linux-unpacked
```

`dist:*` 会自动同步图标、安装 Electron、把通用应用构建到 `App/Windows-Mac-Linux/dist/`、把对应平台辅助进程构建到 `Build/<平台>/shield/`，再由 electron-builder 把打包好的应用与**每平台唯一的安装包**输出到 `Build/<平台>/`：macOS 单个 `.dmg`（带品牌背景、Retina 背景、卷图标与底部“系统辅助文件”隐藏文件专用区）、Windows 单个 NSIS Setup `.exe`（中文欢迎/完成页、品牌侧栏/页眉与程序图标）、Linux 单个 `.AppImage`（内嵌应用图标与桌面项）。`tools/clean-build-output.mjs` 会在打包后移除 blockmap、latest yml 与旧格式安装包，并在 macOS 上通过 `tools/set-file-icon.swift` 给三个安装包文件本身附加新 Logo Finder 图标（Windows 程序图标同时内嵌在 EXE 资源中）；macOS 由 `App/Mac/after-pack.cjs` 给嵌套的 `ByteBreezeShield.app` 与外层应用做 ad-hoc 签名。安装包视觉资源位于 `App/Windows-Mac-Linux/build/`，由 `tools/build-installer-assets.py` 从品牌 logo 生成。完整步骤、回滚与签名说明见 [docs/部署方案.md](docs/部署方案.md)。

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
