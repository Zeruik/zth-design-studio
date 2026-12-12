# ZTH Design Studio 桌面包

## Linux、银河麒麟和统信 UOS

在终端运行 `uname -m`。输出 `x86_64` 时选择 Linux-x64，输出 `aarch64` 或 `arm64` 时选择 Linux-arm64。龙芯 LoongArch、MIPS、申威与 32 位处理器不适用这两种二进制包，可尝试通过现代浏览器使用 Web 版。

1. 在使用 DEB 的桌面系统上，可用系统软件安装器打开对应的 `.deb`。安装后从图形分类打开「ZTH 平面设计器」。包名为 `zth-design-studio`，升级和卸载均可通过系统软件管理器操作。卸载不会主动删除个人作品目录。
2. 也可以将 `.tar.gz` 解压到可写目录，打开 `zth-design-studio` 文件夹，从终端执行 `./AppRun --check`，检查处理器、glibc 和主程序动态依赖。通过后执行 `./AppRun`。便携版仍在个人配置目录保存作品。两种方式切换前，请先导出 `.zthpmsj`。
3. 需要桌面环境和 GTK 3、NSS、GBM 等运行库。最低 glibc 版本来自对应构建的 ELF 符号检测，可在 DEB 依赖、AppRun 和构建日志中确认。若库版本太旧、系统限制应用安装或不允许 Chromium 进程沙箱，请使用 Web 版或联系管理员。请保留系统安全设置。

自动化检查在 Ubuntu 上对 DEB 使用独立目录和空软件包数据库，检验安装、启动及卸载。检查从便携版重新打开测试作品。银河麒麟与统信 UOS 的模拟只覆盖 CPU 和 glibc 的判断逻辑，无法替代具体发行版的安装策略、中文输入法、图形驱动和桌面环境验收。

## macOS

Intel 选择 macOS-x64，Apple 芯片选择 macOS-arm64。解压 ZIP 后将应用移到「应用程序」。本版使用本地临时签名，没有 Apple Developer ID 和公证，系统策略可能限制运行。请遵循所在设备的安全策略，无法运行时可使用 Web 版。macOS 包不能用于 iPhone 或 iPad。

## 构建和验证

在目标架构的原生系统上安装 Node.js 24，执行 `npm ci`、`node scripts/package-unix.cjs`。输出在 `release/unix`。Linux 需安装 binutils、dpkg、tar 等工具，macOS 需要 Xcode 命令行工具。将下载文件与对应的 `.sha256` 放在同一目录，在该目录执行 `shasum -a 256 -c *.sha256`。
