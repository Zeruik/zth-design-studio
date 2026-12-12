# ZTH Design Studio 5.1.0

- 跨页查找替换支持选页和效果预览，整组可撤销。PDF 和 PNG 压缩包支持指定页码与输出顺序。
- 增加 macOS 与 Linux 双架构桌面包、项目文件关联和兼容检查。
- Windows 安装器短暂等待正在退出的旧进程，持续占用时保留原文件并提示。

# ZTH Design Studio 5.0.0

- 用四种原创矢量插画、六组主题色和六种尺寸制作系列海报。标题按实际字形排版，每一页均可继续编辑。
- 在多页总览中调整顺序、修改页名、直接演示。允许批量导出多页 PDF 和按页编号的 PNG 压缩包。
- 新增页面可整组撤销和重做。修复部分组合图形保存后无法重新打开的问题。
- 原模板保持只读。升级前建议导出可编辑工程备份。iOS 压缩包仅适用于模拟器。

# ZTH Design Studio 4.0.1

- Isolate offline caches by installation scope.
- Register a checksum-verified source font for repeatable native text geometry regression tests.
- Synchronize package, portable project, Android and iOS candidate versions. Fresh candidate platform checks remain required.

# ZTH Design Studio 3.0.0 · 2026-11-13

从空白草稿开始创作，或使用只读原模板创建可编辑副本。作品可以删除到回收站、撤销删除和恢复；切换设计时可保存、不保存或取消。已有手动保存版本的作品选择不保存时保留最近手动版本。旧的自动保存任务不会重新写回已丢弃的草稿。

新增可搜索的分类矢量箭头、符号及工具图标，支持换色。文字和图形支持描边、阴影、无填充、底色及撤销。新增中文衬线、中文手写和英文等宽离线字体，字体许可证随发行包保留。

## 下载

- `ZTH-Design-Studio-3.0.0-Android.apk`：Android 9+，沿用 2.0 签名身份。
- `ZTH-Design-Studio-3.0.0-Setup.exe`：Windows 10/11 x64，含协议、安装路径、快捷方式与卸载向导。
- `ZTH-Design-Studio-3.0.0-Web.zip`：离线静态网页版。
- `ZTH-Design-Studio-3.0.0-Source.zip`：版本对应源码与许可证。
- `SHA256SUMS.txt`：下载文件校验值。

源码分支 `v3.0`，发行标签 `v3.0.0`。2.0 版本及 `v2.0` 分支保留。安装前建议导出 `.zthpmsj` 作品备份。

验证范围及限制见 [QA-3.0.md](https://github.com/Zeruik/zth-design-studio/blob/v3.0.0/QA-3.0.md)。不将浏览器或模拟器测试描述为实体手机测试。Windows 安装器没有商业代码签名。iOS 工程继续保留，暂无签名真机 IPA。

## English

Blank drafts, recoverable deletion, and explicit save/discard/cancel transitions. Immutable original templates create editable copies. Autosave invalidation prevents discarded drafts from reappearing. New categorized recolorable vectors, outline/shadow/no-fill/background styling, and three licensed bundled fonts. Android retains the 2.0 signing identity. See the QA record for the exact verification scope.
