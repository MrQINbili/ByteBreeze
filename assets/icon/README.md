# assets/icon

当前 ByteBreeze 的功能图标是项目自制的 React SVG 组件，统一维护在 [`App/Windows-Mac-Linux/renderer/components/Icon.tsx`](../../App/Windows-Mac-Linux/renderer/components/Icon.tsx)，没有独立的图标字体或第三方图标库。

现有图标包括：`wave`、`keyboard`、`clock`、`arrowRight`、`shield`、`check`、`close`、`minimize`、`warning`、`headphones`、`volume`、`lock`、`spinner`。它们采用统一的 24 × 24 视图框、圆头描边和 `currentColor`，颜色由所在区域的语义 token 控制。

如果以后引入公共图标集或图标字体：

- 只在本目录维护一份母版，例如 `assets/icon/<图标集>/`。
- 记录许可证、字形码点清单和来源，确认可随应用分发。
- 不要混用多套未统一风格的图标库；更新后在 `assets/README.md` 登记体积和同步方式。
