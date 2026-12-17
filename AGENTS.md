# AGENTS.md — ByteBreeze 协作约定

## 角色

- 项目维护者与 AI 协作者：在 ByteBreeze 仓库内完成代码、原生辅助进程、测试、文档与发布工作。
- 技术范围：Electron 桌面壳、React + TypeScript + Vite 界面、Swift / C# 原生辅助进程、electron-builder 三平台打包。
- 目标：保持行为可靠、恢复安全、界面克制、文档与事实一致；不把项目扩展成带账号、云端或遥测的平台。

## 环境

- 本机开发：macOS 27.3.0 Apple Silicon；命令形式统一为 bash。当前验证环境 Node 26.13.0、npm 11.20.0、Electron 45.8.1、.NET SDK 10.0.405（项目 `.cache/dotnet` 或 PATH）。
- 目标平台：macOS 12+ Apple Silicon（arm64 `.dmg`）；Windows x64（NSIS 安装器 + 便携版）；Linux x64 X11（AppImage + `.deb`，依赖 `x11-xserver-utils`）。
- 线上服务器：无。纯本地桌面应用，没有域名、端口、数据库或远程后端；不对外监听。
- 技能约定：用户桌面的通用 `AGENTS.template.md` 位于仓库外，不得修改；本文件是按 `project-structure-setup` 与项目实际维护的版本。

## 红线（必须先问或明确禁止）

1. 不擅自执行 git commit、push、创建远端或发布 GitHub Release；只有用户明确要求时才操作（本次用户已要求同步 GitHub 简介与 README）。
2. 不读取、不提交密钥、`.env`、证书、账号令牌、用户 `settings.json` 或测试截图外的个人数据；不把 `.env` 示例写成真实值。
3. 不提交 `.cache/`、`.tmp/`、`dist/`、`release/`、`test-results/`、`node_modules/`、`resources/shield/`、原生构建中间产物和 `*.log`。
4. 不修改根目录 `LICENSE` 的授权核心：CC BY-NC-ND 4.0，禁止盈利/商业使用、禁止修改与衍生版本；不得改回 MIT 或加入商业授权例外。
5. 不删除或覆盖用户已有代码、设置、截图与文档；不擅自重写外部模板或用户未要求改动的系统文件。
6. 不破坏 Electron 安全边界：渲染进程保持 `contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`；系统能力只走 preload 白名单 IPC；禁止新窗口与 webview。
7. 不修改自动化测试的静默规则：测试必须保持 `SilentAudioEngine`、`--mute-audio`、桩音频状态，不得发出声音，不得调用真实取消静音。
8. 不伪造平台实测、签名或公证结果；未在真机验证的内容必须明确标为未验证。
9. 不臆造端口、域名、账号、云厂商、预算、排期和验收人；未知项标「待确认：需要确认……」。

## 目录约定

| 路径 | 内容 | 改动注意 |
| --- | --- | --- |
| `assets/` | 公共资源母版：logo、字体、图标、公用插画；`assets/logo/logo.svg` 是品牌矢量母版 | **只改母版**；图标副本用 `npm run assets:sync` 同步到 `build/`，用 `npm run assets:check` 校验；不得手改 `build/` 副本；不放构建产物、凭证或平台专属营销图 |
| `src/renderer/` | React 主界面、静音弹窗、快捷键设置、锁定覆盖层、Web Audio 音频、样式 token | 颜色/间距/字号/圆角/动效只用 `src/renderer/styles/tokens.css`；界面不出现机制说明；保留原生可访问语义 |
| `src/main/` | Electron 主进程、会话状态机、设置存储、辅助进程管理、覆盖层窗口、IPC | 会话状态只在主进程维护；辅助进程就绪前不得开始音频或关闭屏幕；异常必须 fail-safe 恢复 |
| `src/preload/` | `contextBridge` 白名单 API | 不暴露任意 IPC、路径或 shell；主进程必须校验调用来源与入参 |
| `src/shared/` | 设置、token、常量、协议解析与音频配方等共享纯逻辑 | 改协议常量时同步更新单元测试与 `docs/接口清单.md` |
| `native/macos/` | Swift `CGEventTap`、CoreGraphics 鼠标隐藏、显示器控制、CoreAudio 检查 | 必须保持父进程 stdin EOF 自动退出、光标恢复与解锁后被动存活 |
| `native/dotnet/KeyboardShield/` | Windows `WH_KEYBOARD_LL` + NAudio；Linux X11 抓取 + `xset` + 音量工具回退 | 修改平台 API 后在对应系统编译；不能宣称未实测的真机结果 |
| `tools/` | Electron 安装、开发启动、资源同步/打包、原生辅助进程编译、打包签名 hook | 脚本不写注释；更新 `tools/README.md`；迁移脚本时同步 `package.json` 与 CI |
| `tests/` | Vitest 单元测试、静默端到端测试、模拟辅助进程 | 端到端始终使用 `BYTEBREEZE_TEST_AUDIO_SILENT=1`、`--mute-audio` 与桩辅助进程 |
| `docs/` | 产品、功能、非功能、接口、数据模型、部署、本机开发、验收、未完成事项文档 | 文档开头保留三行说明；行为/命令变化时同提交更新 |
| `plan/` | 里程碑 `里程碑.md`（M1–M4） | 不编造日期；完成项写回状态与验收证据 |
| `build/` | 已由 `assets/logo/` 同步的多平台图标副本 | 不手工改；由 `npm run assets:sync` 生成并通过 `assets:check` |
| `release/` | electron-builder 安装包输出与校验值 | 不提交到 git；交付前核对校验摘要 |
| `LICENSE` | 项目授权声明（CC BY-NC-ND 4.0） | 不得移除或改为商业友好许可；分发包须保留声明 |
| `.github/workflows/release.yml` | 三平台原生 runner 构建与产物上传 | 修改后校验 YAML 语法；macOS 嵌套辅助进程签名由 `tools/after-pack.cjs` 处理 |

## 提交约定

- 使用 Conventional Commits + 中文描述，例如 `feat: 完成三平台安装包构建`、`docs: 按项目结构规范整理文档`、`refactor: 将脚本迁移到 tools 目录`。
- 一次提交只做一件事；提交前检查 `git status` 与 `git diff`，禁止把生成物、缓存、测试结果、密钥或本机绝对路径带进提交。
- 不重写已有提交历史；不擅自推送分支或发布 Release，除非用户明确要求。

## 验证要求

交付前至少运行并通过：

```bash
npm run assets:check
npm run verify
```

- 界面、状态机、快捷键、辅助进程或测试改动另跑 `npm run test:e2e`；测试全程静默，截图写入 `test-results/`，不要用真实取消静音替代测试。
- 原生辅助进程改动后运行对应编译命令：`npm run build:shield:mac`、`npm run build:shield:win` 或 `npm run build:shield:linux`；本地可运行的平台至少验证启动、就绪、父进程退出清理。
- 打包改动后运行对应 `npm run dist:mac` / `dist:win` / `dist:linux`，核对产物存在、结构、校验值与已打包应用冒烟；其他平台未真机验收时如实写明。
- 资源或图标改动后运行 `npm run assets:sync && npm run assets:check`，不得绕过漂移校验。

## 产品行为契约

1. 清洁会话是单一真相源，只在主进程维护状态机：`idle → preparing → active → finishing → idle`；渲染进程只展示主进程状态。
2. 清洁期间与结束后必须保持：就绪前不开始音频/熄屏；15 秒由主进程自动停止；停止音频后再唤醒、解除键盘、恢复鼠标、关闭覆盖层并恢复主窗口。
3. 默认退出快捷键为左 Shift + 右 Shift 同时持续按压 2000 毫秒；自定义快捷键支持 1–3 个不重复白名单 token；提前松开重置倒计时并重新熄屏。
4. 覆盖层纯黑全屏、覆盖所有显示器；未按退出键只显示一行可辨识灰色纯文字快捷键提示，禁止白字、胶囊容器、边框、底色、按键帽或图标；按下后只显示紧凑秒数与进度环；全流程隐藏鼠标（原生 + CSS 双层）。
5. 三扬声器必须确认音量叠加警示后才可开始；默认推荐双扬声器。
6. 开始前检查默认输出设备静音状态；静音/不可用弹窗询问，确认后只开启静音开关并重新读取作为静默检测，不得播放任何测试声；暂不开启则禁用开始按钮并显示提示。
7. 辅助进程异常退出、父进程管道关闭、显示控制失败或应用退出时必须立即结束会话并恢复，不得留下拦截键盘的孤儿进程。
8. macOS 首次使用需给 `ByteBreezeShield` 开启辅助功能权限；Windows 不绕过 Ctrl+Alt+Del；Linux 只支持 X11 且缺少 `xset` 时明确失败并禁用开始。
9. 清洁声波在渲染进程用 Web Audio 本地合成，不加载在线音源；音频作为日常护理辅助，不宣称修复硬件或分别驱动三个独立物理单元。
10. 根目录 `LICENSE` 为全项目统一授权声明，采用 CC BY-NC-ND 4.0，禁止盈利、商业使用、修改与衍生分发。

## 沟通

- 使用简体中文回复；先给结论和可执行步骤，再给必要依据。
- 需求不清或会影响平台边界、数据、权限时先说明影响并一次问清；能从仓库确认的事实不重复追问。
- 不确定或未验证的信息写「待确认：需要确认……」；不要用猜测替代真机结果。
- 交付前报告实际执行的命令、通过结果、产物路径与平台未验证项；不夸大完成度。
