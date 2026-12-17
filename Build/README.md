# Build 目录

这里集中存放本机构建产物。`Build/README.md` 纳入 git；`Build/Mac/`、`Build/Windows/`、`Build/Linux/` 三个输出目录不进入 git，可以随时删除并重新生成。

```text
Build/
├── README.md
├── Mac/      # 构建好的 ByteBreeze.app、ByteBreezeShield.app、DMG 与校验文件
├── Windows/  # 构建好的 win-unpacked、ByteBreezeShield.exe、NSIS 安装器与便携版
└── Linux/    # 构建好的 linux-unpacked、ByteBreezeShield、AppImage 与 deb
```

生成方式：

- `npm run dist:mac` → `Build/Mac/`
- `npm run dist:win` → `Build/Windows/`
- `npm run dist:linux` → `Build/Linux/`

各平台原生辅助进程的构建产物先写入对应平台的 `Build/<平台>/shield/`，再由 electron-builder 复制进应用包。各平台源码分别在 `App/Mac/`、`App/Windows/`、`App/Linux/`；通用 React/Electron 项目（含 `package.json`、`package-lock.json`、`node_modules/` 与 `dist/`）在 `App/Windows-Mac-Linux/`。
