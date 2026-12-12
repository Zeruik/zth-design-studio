#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$(readlink -f -- "$0")")" && pwd)
os=Linux
if [ -r /etc/os-release ]; then
  os=$(sed -n 's/^PRETTY_NAME=//p' /etc/os-release | tr -d '"')
fi
arch=$(uname -m)
libc=$(getconf GNU_LIBC_VERSION 2>/dev/null || printf 'unknown 0')
check() {
  case "$1:$2" in
    x64:x86_64|arm64:aarch64|arm64:arm64) ;;
    *) echo "CPU 架构不匹配，应用 $1，系统 $2" >&2; return 1 ;;
  esac
  if ! dpkg --compare-versions "$4" ge "$3" 2>/dev/null; then
    first=$(printf '%s\n' "$3" "$4" | sort -V | head -n1)
    [ "$first" = "$3" ] || { echo "需要 glibc $3 或更高版本，检测到 $4" >&2; return 1; }
  fi
}
check @ARCH@ "$arch" @GLIBC@ "${libc##* }"
if [ "${1:-}" = --check ]; then
  printf '%s / %s / %s\n' "$os" "$arch" "$libc"
  libs=$(ldd "$root/zth-design-studio")
  if printf '%s\n' "$libs" | grep 'not found'; then echo '缺少所列运行库' >&2; exit 1; fi
  echo '处理器、glibc 版本和主程序动态依赖检查通过。请在桌面环境启动验证。'
  exit 0
fi
exec "$root/zth-design-studio" "$@"
