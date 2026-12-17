!define MUI_BGCOLOR "F8F5ED"
!define MUI_TEXTCOLOR "1B4D3E"
!define MUI_INSTFILESPAGE_COLORS "1B4D3E F8F5ED"
!define MUI_FINISHPAGE_TITLE "ByteBreeze 安装完成"
!define MUI_FINISHPAGE_TEXT "ByteBreeze 已安装完成。$\r$\n$\r$\n键盘、屏幕与声音清洁，随时开始一次清爽的桌面护理。"
!define MUI_FINISHPAGE_RUN_TEXT "立即运行 ByteBreeze"
!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "欢迎使用 ByteBreeze"
  !define MUI_WELCOMEPAGE_TEXT "桌面清洁护理工具$\r$\n$\r$\n键盘、屏幕与声音清洁，按需选择，清晰分开。$\r$\n$\r$\n点击「下一步」开始安装。"
  !insertmacro MUI_PAGE_WELCOME
!macroend
