# ByteBreeze

**ByteBreeze 是一款纯本地的桌面清洁护理工具**：支持键盘清洁、屏幕清洁、键盘 + 屏幕组合清洁，以及独立的声音（扬声器）清洁。

它面向日常清洁电脑的短时场景：减少误触、保护隐私、提供清晰的退出方式，不依赖账号、云端或网络。

## 下载安装

最新安装包发布在 GitHub Release：[ByteBreeze 1.0.0](https://github.com/MrQINbili/ByteBreeze/releases/tag/v1.0.0)。

| 平台 | 安装包 | 说明 |
| --- | --- | --- |
| macOS 12+ Apple Silicon | [`ByteBreeze-1.0.0-arm64.dmg`](https://github.com/MrQINbili/ByteBreeze/releases/download/v1.0.0/ByteBreeze-1.0.0-arm64.dmg) | 打开 DMG，将 ByteBreeze 拖入 Applications；ad-hoc 签名，未公证 |
| Windows x64 | [`ByteBreeze-Setup-1.0.0-x64.exe`](https://github.com/MrQINbili/ByteBreeze/releases/download/v1.0.0/ByteBreeze-Setup-1.0.0-x64.exe) | NSIS 安装包；未配置代码签名证书 |
| Linux x64（X11） | [`ByteBreeze-1.0.0-x86_64.AppImage`](https://github.com/MrQINbili/ByteBreeze/releases/download/v1.0.0/ByteBreeze-1.0.0-x86_64.AppImage) | 赋予可执行权限后运行；需要 `xset`（`x11-xserver-utils`） |

> 安装包体积超过 GitHub 普通 Git 单文件限制，因此不随源码仓库提交，统一通过 Release 附件分发。

## 核心功能

### 四种清洁方式

| 模式 | 行为 | 退出方式 |
| --- | --- | --- |
| 键盘清洁 | 在应用内屏蔽键盘输入，屏幕保持点亮，不黑屏；可与屏幕清洁一起选择 | 同时按住退出快捷键 2 秒（按住时显示倒计时） |
| 屏幕清洁 | 纯黑全屏覆盖层，不锁定键盘；可与键盘清洁一起选择 | 按任意键或点击鼠标 |
| 键盘 + 屏幕清洁 | 覆盖所有显示器并锁定键盘，初始只显示一行灰色纯文字提示 | 完整按住快捷键后平滑显示紧凑倒计时，2 秒后退出；松开任意键恢复提示并重新熄屏 |
| 声音清洁 | **仅可单独选择**，绝不与键盘或屏幕清洁组合；在应用内播放 15 秒低频清洁声波并自动停止 | 自动停止，或点击「停止声音清洁」 |

- **模式互斥**：选择声音清洁会清空键盘和屏幕；选择键盘或屏幕会清掉声音；界面与主进程双重校验。
- **自定义退出快捷键**：默认左 Shift + 右 Shift 长按 2 秒；可录制 1–3 个白名单按键，仅用于键盘清洁与键盘 + 屏幕组合模式。
- **扬声器数量**：声音清洁支持 1 / 2 / 3 个扬声器，默认推荐 2 个；选择 3 个必须确认音量叠加警示后才能开始。
- **静音检测**：开始声音清洁前检查默认输出设备；静音或无可用设备时弹窗询问，确认后开启静音开关并重新读取状态作为静默检测，不播放测试声。
- **本地声波合成**：声音清洁使用 Web Audio 实时合成低频脉冲/扫频，带增益包络与压缩器，不加载外链音频。
- **界面与动效**：模式选择区随内容自适应高度，已选卡片悬停保持选中描边；提示条与下方面板展开/收起使用平滑过渡，并遵循 `prefers-reduced-motion`。
- **无账号、无遥测、无服务器**：所有设置和清洁会话都在本机完成。

## 使用流程

1. 选择清洁方式：键盘、屏幕可单独或组合选择；声音清洁单独选择。
2. 按需选择扬声器数量（仅声音清洁），并完成静音检测或权限提示。
3. 点击「开始清洁」，按界面提示退出；键盘清洁与组合模式需要先授予辅助功能/辅助进程权限。

## 平台支持与权限

| 平台 | 支持范围 | 权限与依赖 |
| --- | --- | --- |
| macOS 12+ Apple Silicon | arm64 `.dmg`；当前应用为 ad-hoc 签名、未公证 | 首次使用键盘清洁需在「系统设置 → 隐私与安全性 → 辅助功能」为 `ByteBreezeShield` 授权；音频检测走 CoreAudio |
| Windows x64 | 无法拦截 `Ctrl+Alt+Del` 等系统安全序列 | 使用 NAudio / CoreAudio 检测与开启静音；辅助进程为自包含单文件，无需安装 .NET |
| Linux x64（X11） | 仅支持 X11；Wayland 或缺少 `xset` 时明确提示并禁用开始 | 需要 `x11-xserver-utils`；音频检测按 `pactl` → `wpctl` → `amixer` 回退 |

当前验证状态：macOS 本机已通过类型检查、11 项单元测试与 11 个静默端到端场景；Windows 与 Linux 安装包已构建并核验产物结构，但**未在对应系统真机运行验收**。真实系统级键盘屏蔽、熄屏与系统静音操作需要授权后手动验收，详见 [验收标准](docs/验收标准.md) 与 [未完成事项](docs/未完成事项.md)。

## 安全与隐私

- 纯本地桌面应用，不对外监听、无远程后端，不收集账号或使用数据。
- Electron 渲染进程保持 `contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`；系统能力仅通过 preload 白名单 IPC 暴露。
- 设置仅保存在本机用户数据目录的 `settings.json`，包含扬声器数量与快捷键。
- 声音清洁通过静音检测确认后才开始，播放过程中不会弹出额外声音测试。

## 技术栈

- 桌面端：Electron + React + TypeScript + Vite。
- 原生辅助进程：macOS 使用 Swift，Windows / Linux 使用 C# / .NET 10。
- 打包：electron-builder 生成单一 macOS `.dmg`、Windows NSIS Setup `.exe`、Linux `.AppImage`。
- 测试：Vitest 单元测试与静默 Electron 端到端测试。

## 本机开发

环境要求：Node.js 24+（当前验证 Node 26）、npm；macOS 编译原生辅助进程需要 Xcode Command Line Tools；Windows / Linux 辅助进程需要 .NET 10 SDK（优先使用项目 `.cache/dotnet`）；重新生成图标时才需要 Python 3 + Pillow。

```bash
npm run setup
npm run ensure-electron
npm run dev
```

`npm run setup` 在 `App/Windows-Mac-Linux/` 内安装依赖；`ensure-electron` 将 Electron 缓存到该项目目录；`npm run dev` 启动 Vite、主进程监听与 Electron 窗口。

常用命令：

```bash
npm run assets:check        # 校验品牌资源母版与构建副本无漂移
npm run assets:sync         # 同步 assets/logo 到 App/Windows-Mac-Linux/build/
npm run verify              # assets:check + 类型检查 + 单元测试 + 生产构建
npm run test:e2e            # 静默端到端测试；截图输出到 test-results/
npm run build:shield:mac    # 编译 macOS 辅助进程
npm run build:shield:win    # 编译 Windows 辅助进程
npm run build:shield:linux  # 编译 Linux 辅助进程
```

详细环境、常见报错与打包前置条件见 [本机开发](docs/本机开发.md)。**自动化测试全程静默**：`BYTEBREEZE_TEST_AUDIO_SILENT=1`、`--mute-audio` 和桩音频状态共同保证不发声，请勿移除这些保护去测试声音。

## 发版

```bash
npm run assets:sync
npm run verify
npm run test:e2e
npm run dist:mac   # Build/Mac/ByteBreeze-1.0.0-arm64.dmg + 构建好的 ByteBreeze.app
npm run dist:win   # Build/Windows/ByteBreeze-Setup-1.0.0-x64.exe（唯一安装包）
npm run dist:linux # Build/Linux/ByteBreeze-1.0.0-x86_64.AppImage（唯一安装包）
```

`dist:*` 会同步图标、安装 Electron、编译通用应用与对应平台辅助进程，再由 electron-builder 输出应用目录与**每平台唯一的安装包**。打包后 `tools/clean-build-output.mjs` 清理 blockmap、latest yml 与旧格式安装包，并在 macOS 上通过 `tools/set-file-icon.swift` 为三个交付文件附加新 Logo 的 Finder 图标；macOS 应用由 `App/Mac/after-pack.cjs` 完成 ad-hoc 签名。

GitHub 仓库的 [Build ByteBreeze 工作流](.github/workflows/release.yml) 支持手动运行或在推送 `v*` 标签时构建三平台安装包，并上传为 Actions artifacts；Release 附件用于对外分发安装包。完整发版与回滚说明见 [部署方案](docs/部署方案.md)。

## 项目结构（概览）

```text
ByteBreeze/
├── App/
│   ├── Windows-Mac-Linux/   # 三平台通用 Electron + React 工程（只维护这一份）
│   ├── Mac/                 # macOS 原生辅助进程（Swift）
│   ├── Windows/             # Windows 原生辅助进程（C#）
│   └── Linux/               # Linux 原生辅助进程（C#）
├── assets/                  # 品牌资源母版：logo、图标与资源说明
├── docs/                    # 产品、功能、接口、数据、部署、开发与验收文档
├── plan/                    # M1–M4 里程碑
├── tests/                   # 单元测试与静默端到端测试
├── tools/                   # 构建、资源同步、安装包与发布辅助脚本
├── .github/workflows/       # 三平台 CI 构建
└── Build/<平台>/            # 本地生成的构建产物与安装包（不进 git，通过 Release 分发）
```

- 通用工程只在 `App/Windows-Mac-Linux/` 维护一份；平台专属源码在 `App/Mac/`、`App/Windows/`、`App/Linux/`。
- `node_modules/`、`.cache/`、`.tmp/`、`test-results/`、`App/Windows-Mac-Linux/dist/`、`Build/Mac/`、`Build/Windows/`、`Build/Linux/` 等生成物不进入 git。
- 密钥、证书、`.env` 与真实用户 `settings.json` 永不进入仓库。
- 更详细的目录与构建说明见 [部署方案](docs/部署方案.md)、[本机开发](docs/本机开发.md) 与 [公共资源说明](assets/README.md)。

## 文档

文档总索引见 [docs/README.md](docs/README.md)。

- [产品概述](docs/需求-产品概述.md) · [功能清单](docs/需求-功能清单.md) · [非功能需求](docs/需求-非功能需求.md)
- [接口清单](docs/接口清单.md) · [数据模型](docs/数据模型.md) · [部署方案](docs/部署方案.md)
- [本机开发](docs/本机开发.md) · [验收标准](docs/验收标准.md) · [未完成事项](docs/未完成事项.md)
- [里程碑](plan/里程碑.md) · [公共资源说明](assets/README.md)

## 授权声明

项目采用 **CC BY-NC-ND 4.0（署名—非商业性使用—禁止演绎 4.0 国际）**，完整文本见 [LICENSE](LICENSE)。

- **不允许盈利或商业使用**：不得出售、付费分发、付费安装、广告或订阅变现或捆绑商业服务；即使公开源码也不能商用。
- **不允许修改代码**：不得修改、改编、翻译源代码或发布衍生版本。
- 允许非商业目的的原样使用与分享，但必须保留署名、版权声明和许可声明，不得附加额外限制。
- 该许可不是 OSI 认可的开源许可证；Electron、React、NAudio 等第三方组件继续适用各自许可证。
