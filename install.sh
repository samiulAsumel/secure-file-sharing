#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# install.sh — Secure File Sharing Environment Installer  v1.0.0
#
# Usage:
#   sudo bash install.sh             # Install
#   sudo bash install.sh --uninstall # Remove scripts (shared dirs preserved)
#   sudo bash install.sh --dry-run   # Preview without changes
# ═══════════════════════════════════════════════════════════════════════════
set -euo pipefail

INSTALL_DIR="/usr/local/bin/secure-share"
CONFIG_DIR="/etc/secure-share"
LOG_DIR="/var/log/secure-share"
BIN_LINK="/usr/local/bin/secure-share-setup"

[[ $EUID -eq 0 ]] || { echo "[ERROR] Must be run as root: sudo bash install.sh" >&2; exit 1; }

ok()   { printf "  [ \033[0;32mOK\033[0m ] %s\n" "$*"; }
info() { printf "  [INFO] %s\n" "$*"; }
warn() { printf "  [\033[0;33mWARN\033[0m] %s\n" "$*"; }
die()  { printf "  [\033[0;31mERROR\033[0m] %s\n" "$*" >&2; exit 1; }

DRY_RUN=false
for arg in "$@"; do
    case "$arg" in
        --dry-run) DRY_RUN=true ;;
    esac
done

dry() { $DRY_RUN && echo "  [DRY-RUN] $*" || "$@"; }

# ── Uninstall ──────────────────────────────────────────────────────────────
if [[ "${1:-}" == "--uninstall" ]]; then
    info "Uninstalling Secure File Sharing Environment"
    dry rm -rf "$INSTALL_DIR"
    dry rm -rf "$CONFIG_DIR"
    dry rm -f  "$BIN_LINK"
    warn "Shared directories preserved — remove manually if desired:"
    # Read SHARE_BASE from old config if it exists
    local_share_base=$(grep "^SHARE_BASE=" "${CONFIG_DIR}/config.conf" 2>/dev/null | cut -d= -f2 | tr -d '"' || echo "/srv/shared")
    echo "    rm -rf ${local_share_base}"
    warn "ACL backups preserved at: /var/backup/acl-snapshots"
    ok "Uninstall complete"
    exit 0
fi

printf "\n\033[1m╔════════════════════════════════════════════════════╗\033[0m\n"
printf   "\033[1m║  Secure File Sharing Environment — Installer       ║\033[0m\n"
printf   "\033[1m╚════════════════════════════════════════════════════╝\033[0m\n\n"

$DRY_RUN && warn "DRY-RUN mode — no files will be written"

# ── Check dependencies ─────────────────────────────────────────────────────
info "Checking dependencies"
MISSING=()
for cmd in setfacl getfacl groupadd useradd stat findmnt find chmod chown; do
    if command -v "$cmd" &>/dev/null; then
        ok "Found: ${cmd}"
    else
        MISSING+=("$cmd")
    fi
done

if [[ ${#MISSING[@]} -gt 0 ]]; then
    die "Missing commands: ${MISSING[*]}
       Install with:
         RHEL/Rocky: sudo dnf install acl shadow-utils util-linux
         Ubuntu/Deb: sudo apt install acl passwd util-linux"
fi

# ── Create directories ─────────────────────────────────────────────────────
info "Creating installation directories"
dry mkdir -p "${INSTALL_DIR}/modules" "${INSTALL_DIR}/tests"
dry mkdir -p "${CONFIG_DIR}"
dry mkdir -p "${LOG_DIR}"
ok "Directories ready"

# ── Copy scripts ───────────────────────────────────────────────────────────
info "Installing scripts"
dry cp secure_share_setup.sh "${INSTALL_DIR}/secure_share_setup.sh"
dry cp modules/health_check.sh  "${INSTALL_DIR}/modules/"
dry cp modules/setup_groups.sh  "${INSTALL_DIR}/modules/"
dry cp modules/setup_dirs.sh    "${INSTALL_DIR}/modules/"
dry cp modules/apply_acl.sh     "${INSTALL_DIR}/modules/"
dry cp modules/audit_perms.sh   "${INSTALL_DIR}/modules/"
dry cp modules/acl_backup.sh    "${INSTALL_DIR}/modules/"
dry cp tests/test_access.sh     "${INSTALL_DIR}/tests/"
ok "Scripts copied to ${INSTALL_DIR}"

# ── Install config (only if not already present) ──────────────────────────
if [[ -f "${CONFIG_DIR}/config.conf" ]]; then
    warn "Config already exists: ${CONFIG_DIR}/config.conf — not overwriting"
    info "To reset: sudo cp ${INSTALL_DIR}/../config.conf ${CONFIG_DIR}/config.conf"
else
    dry cp config.conf "${CONFIG_DIR}/config.conf"
    dry chmod 640 "${CONFIG_DIR}/config.conf"
    ok "Config installed: ${CONFIG_DIR}/config.conf"
fi

# ── Set permissions ────────────────────────────────────────────────────────
info "Setting script permissions"
dry find "${INSTALL_DIR}" -name "*.sh" -exec chmod 750 {} \;
dry chmod 750 "${INSTALL_DIR}"
ok "Permissions set (750)"

# ── Symlink ────────────────────────────────────────────────────────────────
dry ln -sf "${INSTALL_DIR}/secure_share_setup.sh" "$BIN_LINK"
ok "Symlink: ${BIN_LINK} → secure_share_setup.sh"

# ── Done ───────────────────────────────────────────────────────────────────
printf "\n\033[1m════════════════════════════════════════════════════\033[0m\n"
printf "\033[0;32m  Installation complete!\033[0m\n"
printf "\033[1m════════════════════════════════════════════════════\033[0m\n"
printf "\n  Next steps:\n"
printf "  1. Edit config:   sudo nano %s\n" "${CONFIG_DIR}/config.conf"
printf "  2. Dry-run:       sudo %s --dry-run --verbose\n" "$BIN_LINK"
printf "  3. Full setup:    sudo %s\n" "$BIN_LINK"
printf "  4. Verify:        sudo bash %s/tests/test_access.sh\n" "$INSTALL_DIR"
printf "  5. Audit:         sudo %s --audit-only\n\n" "$BIN_LINK"
