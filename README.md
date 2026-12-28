# dsh-tex-edit（Latex）

面向 TeX 论文的 DSH PDF 批注工作台：**左边与 AI 对话，中间改 LaTeX 源码，右边看 PDF**。在 PDF 上圈出想改的地方，让 AI 直接定位到对应源码。

## 功能

- **三栏工作台**：预览区左侧为 LaTeX 源码、右侧为 PDF。拖动分隔条（或用左右方向键）调宽度；“互换”交换左右位置，“源码”收起或展开代码。
- **源码与 PDF 双向定位**：基于 SyncTeX。**Alt+点击**源码行，PDF 跳到对应位置并闪烁；**Alt+点击** PDF 文字，切到对应源码标签并高亮行。普通点击不会跳转。
- **源码编辑与编译**：支持多文件标签、行号、`Ctrl+S` 保存；点“编译”用 `latexmk + XeLaTeX + SyncTeX` 生成 PDF 并自动刷新预览。
- **源码设置**：工具栏左侧的齿轮统一管理背景、字号（9–24px）、英文字体、中文字体、代码/文本显示风格、自动换行和 Vim。代码风格带 LaTeX 语法着色与行号，文本风格为纯文本；背景可选 DSH 默认、暖白浅色、Solarized 浅/深、Monokai、Tomorrow Night；英文字体可选 Consolas、Cascadia Mono/Code、Courier New、Lucida Console、DejaVu Sans Mono，中文字体可选微软雅黑、等线、黑体、宋体、楷体、仿宋、Noto Sans/Serif SC；Vim 默认关闭，开启后进入 Vim 模式（Normal/Insert/Visual），支持 `hjkl`、`dd/yy/p`、`u/Ctrl+r`、`:w` 等快捷键。设置自动记住。
- **选择与批注**：工具栏“选择”控制批注模式。启用后拖选 PDF 文字，自动定位源码并弹出批注草稿；支持保存、修改、删除、撤销，自动保存在本机。点击 PDF 上的批注编号会打开批注侧栏，滚动并聚焦到对应卡片。
- **批注高亮**：工具栏“批注高亮”控制 PDF 上的高亮、编号显示；批注数量在鼠标悬停“批注”按钮时出现。
- **交给 AI 修改**：点“填入对话框”，只生成 **目标 PDF + LaTeX 源码位置（文件与行号）+ 修改要求**，不再复制整段原文。只填入不自动发送；若输入框已有草稿，会改为复制指令以保护草稿。
- **阅读**：目录、页码、内部链接、`Ctrl+滚轮` 缩放；文字可正常选择和复制。批注不会写入或改动原 PDF。

## 快速开始

```sh
npm install
npm run build
```

在 DSH 中用“打开方式 → **Latex**”打开带同名 `.tex` 的项目 PDF，例如 `examples/latex-demo/main.pdf`。编译需要本机有 TeX Live 的 `latexmk`、`xelatex`、`synctex`。

## 说明

- “目录”读的是 PDF 内嵌书签（Outline）。`\tableofcontents` 只排版纸面目录；在导言区加 `\usepackage{hyperref}` 或 `\usepackage{bookmark}` 再编译，才有侧栏章节树。
- SyncTeX 是近似映射，宏包等不排版内容可能定位不准。编译目前固定为 XeLaTeX + latexmk。源码编辑器保持轻量，没有语法着色、自动补全等完整 IDE 功能。
- 批注只保存在当前浏览器的 localStorage；PDF 未改动。
