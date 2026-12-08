#!/usr/bin/env bash
# MacGaming game engine installer.
# Downloads the Wine engines, graphics backends and store tools MacGaming needs
# into ~/Library/Application Support/MacGaming. About 3 GB; run it once.
# Every file comes from its project's official GitHub release page.
echo "MacGaming: installing game engines (about 3 GB). This can take a while."
set -euo pipefail

SUPPORT_DIR="${HOME}/Library/Application Support/MacGaming"
ENGINES_DIR="${SUPPORT_DIR}/Engines"
BACKENDS_DIR="${SUPPORT_DIR}/Backends"
TOOLS_DIR="${SUPPORT_DIR}/Tools"
CACHE_DIR="${HOME}/Library/Caches/MacGaming/downloads"

mkdir -p "${ENGINES_DIR}" "${BACKENDS_DIR}" "${TOOLS_DIR}" "${CACHE_DIR}"

download() {
  local url="$1"
  local dest="$2"
  if [[ -f "${dest}" && -s "${dest}" ]]; then
    echo "[cached] ${dest}"
    return 0
  fi
  echo "[downloading] ${url}"
  curl -fL -C - --retry 10 --retry-delay 3 --retry-all-errors -o "${dest}.part" "${url}"
  mv "${dest}.part" "${dest}"
}

extract_tar_clean() {
  local archive="$1"
  local target_dir="$2"
  local tmp_dir="${target_dir}.tmp"
  rm -rf "${tmp_dir}"
  mkdir -p "${tmp_dir}"
  tar -xf "${archive}" -C "${tmp_dir}"
  rm -rf "${target_dir}"
  mv "${tmp_dir}" "${target_dir}"
  xattr -dr com.apple.quarantine "${target_dir}" 2>/dev/null || true
}

# 1. Wine Staging 11.21 (x86_64 WoW64, runs via Rosetta 2 without restricted entitlements)
WINE_STAGING_URL="https://github.com/Gcenx/macOS_Wine_builds/releases/download/11.21/wine-staging-11.21-macos-x64.tar.xz"
WINE_STAGING_ARCHIVE="${CACHE_DIR}/wine-staging-11.21-macos-x64.tar.xz"
WINE_STAGING_DEST="${ENGINES_DIR}/Wine-Staging-11.21"
if [[ ! -d "${WINE_STAGING_DEST}/Wine Staging.app" ]]; then
  download "${WINE_STAGING_URL}" "${WINE_STAGING_ARCHIVE}"
  extract_tar_clean "${WINE_STAGING_ARCHIVE}" "${WINE_STAGING_DEST}"
fi

# 2. Apple Game Porting Toolkit 3.0-3 (includes D3DMetal + GStreamer)
GPTK_URL="https://github.com/Gcenx/game-porting-toolkit/releases/download/Game-Porting-Toolkit-3.0-3/game-porting-toolkit-3.0-3.tar.xz"
GPTK_ARCHIVE="${CACHE_DIR}/game-porting-toolkit-3.0-3.tar.xz"
GPTK_DEST="${ENGINES_DIR}/GPTK-3.0"
if [[ ! -d "${GPTK_DEST}/Game Porting Toolkit.app" ]]; then
  download "${GPTK_URL}" "${GPTK_ARCHIVE}"
  extract_tar_clean "${GPTK_ARCHIVE}" "${GPTK_DEST}"
fi

# 3. DXMT v0.80 (Direct3D 10/11 -> Metal)
DXMT_URL="https://github.com/3Shain/dxmt/releases/download/v0.80/dxmt-v0.80-builtin.tar.gz"
DXMT_ARCHIVE="${CACHE_DIR}/dxmt-v0.80-builtin.tar.gz"
DXMT_DEST="${BACKENDS_DIR}/DXMT-v0.80"
if [[ ! -d "${DXMT_DEST}" ]]; then
  download "${DXMT_URL}" "${DXMT_ARCHIVE}"
  extract_tar_clean "${DXMT_ARCHIVE}" "${DXMT_DEST}"
fi

# 4. DXVK-macOS v1.10.3 Async (Direct3D 9/10/11 -> Vulkan 1.1 / MoltenVK)
DXVK_URL="https://github.com/Gcenx/DXVK-macOS/releases/download/v1.10.3-20230507/dxvk-macOS-async-v1.10.3-20230507.tar.gz"
DXVK_ARCHIVE="${CACHE_DIR}/dxvk-macOS-async-v1.10.3-20230507.tar.gz"
DXVK_DEST="${BACKENDS_DIR}/DXVK-macOS-v1.10.3"
rm -rf "${BACKENDS_DIR}/DXVK-v3.2"
if [[ ! -d "${DXVK_DEST}" ]]; then
  download "${DXVK_URL}" "${DXVK_ARCHIVE}"
  extract_tar_clean "${DXVK_ARCHIVE}" "${DXVK_DEST}"
fi

# 5. FEX-darwin v0.1.1 (x86/x64 JIT modules for native ARM64 Wine 11.23+)
FEX_URL="https://github.com/dbc-hbin/FEX-darwin/releases/download/v0.1.1/FEX-darwin-v0.1.1-wine-arm64.zip"
FEX_ARCHIVE="${CACHE_DIR}/FEX-darwin-v0.1.1-wine-arm64.zip"
FEX_DEST="${BACKENDS_DIR}/FEX-darwin-v0.1.1"
if [[ ! -d "${FEX_DEST}" ]]; then
  download "${FEX_URL}" "${FEX_ARCHIVE}"
  rm -rf "${FEX_DEST}.tmp"
  mkdir -p "${FEX_DEST}.tmp"
  unzip -q -o "${FEX_ARCHIVE}" -d "${FEX_DEST}.tmp"
  rm -rf "${FEX_DEST}"
  mv "${FEX_DEST}.tmp" "${FEX_DEST}"
fi

# 6. Native Apple Silicon Store CLIs
if [[ ! -x "${TOOLS_DIR}/legendary" ]]; then
  download "https://github.com/derrod/legendary/releases/download/0.21.1/legendary_macOS_arm64" "${TOOLS_DIR}/legendary"
  chmod +x "${TOOLS_DIR}/legendary"
  xattr -dr com.apple.quarantine "${TOOLS_DIR}/legendary" 2>/dev/null || true
fi

if [[ ! -x "${TOOLS_DIR}/gogdl" ]]; then
  download "https://github.com/Heroic-Games-Launcher/heroic-gogdl/releases/download/v1.4.1/gogdl_macos_arm64" "${TOOLS_DIR}/gogdl"
  chmod +x "${TOOLS_DIR}/gogdl"
  xattr -dr com.apple.quarantine "${TOOLS_DIR}/gogdl" 2>/dev/null || true
fi

if [[ ! -x "${TOOLS_DIR}/DepotDownloader" ]]; then
  DD_ZIP="${CACHE_DIR}/DepotDownloader-macos-arm64.zip"
  download "https://github.com/SteamRE/DepotDownloader/releases/download/DepotDownloader_3.4.0/DepotDownloader-macos-arm64.zip" "${DD_ZIP}"
  unzip -q -o "${DD_ZIP}" -d "${TOOLS_DIR}"
  chmod +x "${TOOLS_DIR}/DepotDownloader"
  xattr -dr com.apple.quarantine "${TOOLS_DIR}/DepotDownloader" 2>/dev/null || true
fi

echo ""; echo "Done. Open MacGaming and pick a game."
