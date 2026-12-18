# AGENTS.md — ByteBreeze 协作约定

## 角色

- 项目维护者与 AI 协作者：在 ByteBreeze 仓库内完成通用桌面应用、三平台原生辅助进程、测试、文档与发布工作。
- 技术范围：`App/Windows-Mac-Linux/` 中的 Electron 主进程 + React/TypeScript/Vite 通用应用；`App/Mac/` 中的 Swift 辅助进程；`App/Windows/`、`App/Linux/` 中的 C# / .NET 10 辅助进程；electron-builder 三平台打包。
- 目标：保持行为可靠、恢复安全、界面克制、文档与事实一致；不把项目扩展成带账号、云端或遥测的平台。

## 环境

- 本机开发：macOS 27.3.0 Apple Silicon；命令形式统一为 bash。当前验证环境 Node 26.13.0、npm 11.20.0、Electron 45.8.1、.NET SDK 10.0.405（项目 `.cache/dotnet` 或 PATH）。
- 目标平台：macOS 12+ Apple Silicon（单个 arm64 `.dmg`）；Windows x64（单个 NSIS Setup `.exe`）；Linux x64 X11（单个 `.AppImage`，依赖 `x11-xserver-utils`）。
- 线上服务器：无。纯本地桌面应用，没有域名、端口、数据库或远程后端；不对外监听。
- 技能约定：用户桌面的通用 `AGENTS.template.md` 位于仓库外，不得修改；本文件按 `project-structure-setup` 与项目实际维护。

## 红线（必须先问或明确禁止）

1. 不擅自执行 git commit、push、创建远端或发布 GitHub Release；只有用户明确要求时才操作。
2. 不读取、不提交密钥、`.env`、证书、账号令牌、用户 `settings.json` 或非项目数据；示例只写键名和假值。
3. 不提交生成物和本机依赖：`App/Windows-Mac-Linux/node_modules/`、`App/Windows-Mac-Linux/.cache/`、根目录 `.cache/`、`.tmp/`、`test-results/`、`App/Windows-Mac-Linux/dist/`、`App/Windows-Mac-Linux/release/`、`App/dist/`、`Build/Mac/`、`Build/Windows/`、`Build/Linux/`、`**/bin/`、`**/obj/`、`*.log`；这些均已列入 `.gitignore`。
4. 不修改根目录 `LICENSE` 的授权核心：CC BY-NC-ND 4.0，禁止盈利/商业使用、禁止修改与衍生版本；不得改回 MIT 或加入商业授权例外。
5. 不删除或覆盖用户已有源码、设置、文档；不擅自重写外部模板或用户未要求改动的系统文件。
6. 不破坏 Electron 安全边界：渲染进程保持 `contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`；系统能力只走 preload 白名单 IPC；禁止新窗口与 webview。
7. 不修改自动化测试的静默规则：测试必须保持 `SilentAudioEngine`、`--mute-audio`、桩音频状态，不得发出声音，不得调用真实取消静音。
8. 不伪造平台实测、签名或公证结果；未在真机验证的内容必须明确标为未验证。
9. 不臆造端口、域名、账号、云厂商、预算、排期和验收人；未知项标「待确认：需要确认……」。
10. 不把平台专属项目放回仓库根目录或通用项目目录：平台项目统一放 `App/Mac/`、`App/Windows/`、`App/Linux/`；通用项目只放 `App/Windows-Mac-Linux/`；所有构建好的项目和安装包统一放 `Build/<平台>/`。每个平台只生成一个可安装的安装包文件：macOS 单个 `.dmg`、Windows 单个 NSIS Setup `.exe`、Linux 单个 `.AppImage`；不生成 Windows 便携版、Linux `.deb` 或多份重复安装包。

## 目录约定

| 路径 | 内容 | 改动注意 |
| --- | --- | --- |
| `App/Windows-Mac-Linux/` | 三平台通用的 React/Electron 项目源码、`tsconfig.*.json`、`vite.config.mts`、`vitest.config.mts` | 通用代码只维护这一份；构建输出到 `App/Windows-Mac-Linux/dist/`（不进 git） |
| `App/Windows-Mac-Linux/package.json`、`package-lock.json`、`node_modules/` | Node/Electron 项目清单、依赖锁定与本机安装的依赖组件 | `npm run setup` 在该目录安装依赖；`node_modules/` 不进 git；根目录 `package.json` 只做命令转发 |
| `App/Windows-Mac-Linux/main/`、`preload/`、`renderer/`、`shared/` | 主进程与会话状态机、preload 白名单、React 界面与覆盖层、共享契约 | 会话状态只在主进程维护；界面颜色/间距/字号/圆角/动效只用 `App/Windows-Mac-Linux/renderer/styles/tokens.css`；不破坏 sandbox 与 contextIsolation |
| `App/Windows-Mac-Linux/build/` | 由 `assets/logo/` 同步的图标副本，以及安装包品牌资源：`background*.png`、`installerSidebar.bmp`、`installerHeader.bmp`、`installer.nsh` | 图标副本由 `npm run assets:sync` 生成并校验；安装包资源由 `tools/build-installer-assets.py` 从母版 logo 生成，保持与品牌色一致 |
| `App/Mac/` | `KeyboardShield.swift`、`build.mjs`、`after-pack.cjs` | 输出 `Build/Mac/shield/darwin/ByteBreezeShield.app`；保持 stdin EOF 退出与光标恢复 |
| `App/Windows/` | `KeyboardShield/` C# 项目（低层键盘钩子 + NAudio）与 `build.mjs` | 输出 `Build/Windows/shield/win32/ByteBreezeShield.exe`；修改后编译并如实标注真机验收状态 |
| `App/Linux/` | `KeyboardShield/` C# 项目（X11 抓取 + `xset` + 音量工具回退）与 `build.mjs` | 输出 `Build/Linux/shield/linux/ByteBreezeShield`；仅支持 X11，Wayland 明确失败 |
| `Build/` | 根目录构建产物文件夹；`Build/README.md` 说明输出约定，`Build/Mac/`、`Build/Windows/`、`Build/Linux/` 为平台输出 | 平台输出目录不提交 git、验收后可删除；`Build/README.md` 纳入 git；各目录分开放对应平台构建好的项目和安装包 |
| `assets/` | 公共资源母版：logo、字体、图标、公用插画；`assets/logo/logo.svg` 是品牌矢量母版 | **只改母版**；用 `npm run assets:sync` 同步到 `App/Windows-Mac-Linux/build/`，用 `npm run assets:check` 校验；不放构建产物、凭证 |
| `tools/` | 通用仓库工具：Electron 安装、开发启动、资源同步、图标打包、安装包美术资源生成、DMG 隐藏文件定位包装、macOS Finder 文件图标设置、打包输出清理 | 脚本不写注释；平台专属构建脚本放 `App/Mac/`、`App/Windows/`、`App/Linux/`；`clean-build-output.mjs` 保证每个平台只留下一个安装包文件 |
| `tests/` | Vitest 单元测试、静默 Electron 端到端测试、模拟辅助进程 | 端到端始终使用 `BYTEBREEZE_TEST_AUDIO_SILENT=1`、`--mute-audio` 与桩辅助进程，截图输出 `test-results/` |
| `docs/` | 产品、功能、非功能、接口、数据模型、部署、本机开发、验收、未完成事项文档 | 文档开头保留三行说明；行为/命令变化时同提交更新 |
| `plan/` | 里程碑 `里程碑.md`（M1–M4） | 不编造日期；完成项写回状态与验收证据 |
| `.github/workflows/release.yml` | 三平台原生 runner 构建与产物上传 | 修改后校验 YAML 语法；上传路径为 `Build/<平台>/` |
| `LICENSE`、`README.md`、`package.json` | 授权、仓库首页、根目录命令转发入口 | 根目录 `package.json` 只转发到 `App/Windows-Mac-Linux/`；不把平台专属工程放回根目录 |

## 提交约定

- 使用 Conventional Commits + 中文描述，例如 `feat: 优化锁定界面倒计时过渡`、`refactor: 按平台整合 App 与 Build 目录`、`docs: 同步目录结构与行为说明`。
- 一次提交只做一件事；提交前检查 `git status --ignored` 与 `git diff`，确认没有生成物、缓存、测试截图、密钥或本机绝对路径。
- 不重写已有提交历史；不擅自推送分支或发布 Release，除非用户明确要求。

## 验证要求

交付前至少运行并通过：

```bash
npm run assets:check
npm run verify
```

- 界面、状态机、快捷键、辅助进程或测试改动另跑 `npm run test:e2e`；测试全程静默，验收后清理截图。
- macOS 平台改动后运行 `npm run build:shield:mac`，验证 `Build/Mac/shield/darwin/ByteBreezeShield.app` 签名与启动/退出清理。
- Windows/Linux 平台改动后运行 `npm run build:shield:win` / `npm run build:shield:linux`；当前只承诺交叉编译，未在对应真机验收时如实标注。
- 打包改动后运行对应 `npm run dist:mac` / `dist:win` / `dist:linux`，产物分别输出到 `Build/Mac/`、`Build/Windows/`、`Build/Linux/`，同时包含构建好的项目与**每平台唯一的安装包文件**；核对安装包数量、品牌图标/背景、辅助进程资源、ASAR 入口与签名。
- 资源或图标改动后运行 `npm run assets:sync && npm run assets:check`，不得绕过漂移校验。

## 产品行为契约

1. 清洁会话是单一真相源，只在主进程维护状态机：`idle → preparing → active → finishing → idle`；渲染进程只展示主进程状态。
2. 清洁方式分为四种：声音清洁（仅单独）、键盘清洁（仅键盘，应用内模式，不黑屏）、屏幕清洁（仅屏幕，纯黑覆盖层，不锁键盘，任意键或点击退出）、键盘 + 屏幕组合（黑屏并锁定键盘）。**声音清洁绝对不能与键盘清洁或屏幕清洁组合，也不能与其中任意一个组合**；选择面板必须强制声音模式与其他模式互斥，主进程也必须校验请求模式。
3. 键盘清洁与键盘 + 屏幕组合默认同时按住左 Shift + 右 Shift 持续 2000 毫秒退出，自定义快捷键支持 1–3 个不重复白名单 token；提前松开任意键重置倒计时并重新熄屏（组合模式）。
4. 键盘清洁模式在主窗口内显示，屏幕保持点亮，绝不创建黑屏覆盖层；主窗口展示键盘清洁模式描述、快捷键和按住倒计时。
5. 屏幕清洁单独选择时只显示纯黑覆盖层与一行灰色退出说明，不启动键盘屏蔽、不发送熄屏命令；按任意键或点击鼠标退出。
6. 覆盖层（屏幕 / 键盘 + 屏幕组合）：组合模式纯黑全屏覆盖所有显示器，未按快捷键时只在中心显示一行灰色纯文字提示，禁止白字、胶囊容器、边框、底色、按键帽或图标；完整快捷键所有按键同时按住后在同一位置以连续细腻动效切换为紧凑秒数与进度环；部分按键保持提示，松开任意键平滑退场恢复提示；屏幕单独模式只显示纯黑与退出说明。
7. 声音清洁独立在应用窗口播放 15 秒低频清洁声波后由主进程自动停止，也可手动点击停止；不锁定键盘、不黑屏、不启动原生辅助进程；开始前检查默认输出设备静音状态，确认后只开启静音开关并重新读取作为静默检测，不得播放任何测试声。
8. 三扬声器设置仅用于声音清洁；选择三扬声器必须确认音量叠加警示后才可开始；默认推荐双扬声器。
9. 键盘清洁或组合模式异常退出、父进程管道关闭、显示控制失败或应用退出时必须立即结束会话并恢复，不得留下拦截键盘的孤儿进程；声音/屏幕单独模式也必须正确清理定时器、覆盖层与音频。
10. 仅键盘清洁或组合模式需要键盘辅助进程权限：macOS 首次使用给 `ByteBreezeShield` 开启辅助功能权限；Windows 不绕过 Ctrl+Alt+Del；Linux 只支持 X11 且缺少 `xset` 时键盘/组合模式明确失败。
11. 清洁声波在渲染进程用 Web Audio 本地合成，不加载在线音源；音频作为日常护理辅助，不宣称修复硬件或分别驱动三个独立物理单元。
12. 根目录 `LICENSE` 为全项目统一授权声明，采用 CC BY-NC-ND 4.0，禁止盈利、商业使用、修改与衍生分发。

## 沟通

- 使用简体中文回复；先给结论和可执行步骤，再给必要依据。
- 需求不清或会影响平台边界、数据、权限时先说明影响并一次问清；能从仓库确认的事实不重复追问。
- 不确定或未验证的信息写「待确认：需要确认……」；不要用猜测替代真机结果。
- 交付前报告实际执行的命令、通过结果、产物路径与平台未验证项；不夸大完成度。
