# Build 目录

这里集中存放本机构建产物。`Build/README.md` 纳入 git；`Build/Mac/`、`Build/Windows/`、`Build/Linux/` 三个输出目录不进入 git，可以随时删除并重新生成。

```text
Build/
├── README.md
├── Mac/      # 构建好的 mac-arm64/ByteBreeze.app、shield/ 与唯一安装包 ByteBreeze-1.0.0-arm64.dmg
├── Windows/  # 构建好的 win-unpacked/、shield/ 与唯一安装包 ByteBreeze-Setup-1.0.0-x64.exe
└── Linux/    # 构建好的 linux-unpacked/、shield/ 与唯一安装包 ByteBreeze-1.0.0-x86_64.AppImage
```

生成方式：

- `npm run dist:mac` → `Build/Mac/`
- `npm run dist:win` → `Build/Windows/`
- `npm run dist:linux` → `Build/Linux/`

每个平台只输出一个安装包文件：macOS 为 DMG，Windows 为 NSIS Setup EXE，Linux 为 AppImage；不生成 Windows 便携版或 Linux `.deb`，打包结束后自动清理 blockmap、`latest*.yml`、`builder-debug.yml` 等辅助文件。

各平台原生辅助进程的构建产物先写入对应平台的 `Build/<平台>/shield/`，再由 electron-builder 复制进应用包。安装包品牌素材位于 `App/Windows-Mac-Linux/build/`（DMG 背景与卷图标、Windows 安装向导侧栏/页眉/中文欢迎与完成文案、Linux 应用图标）。各平台源码分别在 `App/Mac/`、`App/Windows/`、`App/Linux/`；通用 React/Electron 项目（含 `package.json`、`package-lock.json`、`node_modules/` 与 `dist/`）在 `App/Windows-Mac-Linux/`。
