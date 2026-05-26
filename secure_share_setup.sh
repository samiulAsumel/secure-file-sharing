#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# secure_share_setup.sh — Secure File Sharing Environment  v1.0.0
# Orchestrates: groups → directories (SGID) → ACLs (setfacl/default ACL)
#               → audit (getfacl) → ACL backup
#
# Usage:
#   sudo bash secure_share_setup.sh                   # Full setup
#   sudo bash secure_share_setup.sh --dry-run          # Preview only
#   sudo bash secure_share_setup.sh --verbose          # Full output
#   sudo bash secure_share_setup.sh --audit-only       # Run audit + health check
#   sudo bash secure_share_setup.sh --module apply_acl # Run one module
# ═══════════════════════════════════════════════════════════════════════════
set -euo pipefail
trap '_on_error $LINENO "$BASH_COMMAND"' ERR

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "${SCRIPT_DIR}/config.conf"

# Source all modules
for _mod in health_check setup_groups setup_dirs apply_acl audit_perms acl_backup; do
    source "${SCRIPT_DIR}/modules/${_mod}.sh"
done

# ── Parse CLI flags ────────────────────────────────────────────────────────
AUDIT_ONLY=false
RUN_MODULE=""
for _arg in "$@"; do
    case "$_arg" in
        --dry-run)    DRY_RUN=true     ;;
        --verbose)    VERBOSE=true     ;;
        --audit-only) AUDIT_ONLY=true  ;;
        --module)     shift; RUN_MODULE="${1:-}" ;;
    esac
done

# ── Colour logging ─────────────────────────────────────────────────────────
_GREEN="\033[0;32m"; _YELLOW="\033[0;33m"; _RED="\033[0;31m"
_CYAN="\033[0;36m"; _BOLD="\033[1m"; _RST="\033[0m"

log() {
    local level="$1" module="$2" msg="$3"
    local color=""
    case "$level" in
        OK)    color="$_GREEN"  ;;
        WARN)  color="$_YELLOW" ;;
        ERROR) color="$_RED"    ;;
        INFO)  color="$_CYAN"   ;;
    esac
    local ts; ts=$(date '+%H:%M:%S')
    printf "${color}[%s] [%-5s] [%-12s] %s${_RST}\n" "$ts" "$level" "$module" "$msg"
    mkdir -p "$LOG_DIR"
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] [$level] [$module] $msg" >> "$LOG_FILE"
}
export -f log

# Dry-run wrapper: echo command if DRY_RUN, execute otherwise
dry() {
    if $DRY_RUN; then
        echo "[DRY-RUN] $*"
    else
        "$@"
    fi
}
export -f dry
export DRY_RUN VERBOSE LOG_DIR LOG_FILE SHARE_BASE GROUPS_LIST
export SHARE_DIR_NAMES ACL_BACKUP_DIR KEEP_ACL_BACKUPS_DAYS ACL_AUDIT_LOG
export CHECK_ACL_MOUNT MANAGERS_READ_DIRS DEVOPS_ADMIN_DIRS FINANCE_READ_DIRS READONLY_USERS_DIRS

# ── Error trap ─────────────────────────────────────────────────────────────
_on_error() {
    log ERROR MASTER "Unexpected error at line ${1}: ${2}"
    exit 1
}

# ── Root check ─────────────────────────────────────────────────────────────
[[ $EUID -eq 0 ]] || {
    echo "[ERROR] Must be run as root: sudo bash secure_share_setup.sh" >&2
    exit 1
}

# ── Module runner ──────────────────────────────────────────────────────────
MODULE_RESULTS=()
FAILED_MODULES=()
SETUP_STATUS="SUCCESS"

run_module() {
    local name="$1" fn="$2"
    local rc=0
    log INFO MASTER "Starting module: ${name}"
    "$fn" || rc=$?
    if [[ $rc -eq 0 ]]; then
        MODULE_RESULTS+=("${name}:OK")
        log OK MASTER "Module ${name} completed"
    else
        MODULE_RESULTS+=("${name}:FAILED")
        FAILED_MODULES+=("$name")
        SETUP_STATUS="FAILED"
        log ERROR MASTER "Module ${name} FAILED (rc=${rc})"
    fi
}

# ── Main pipeline ──────────────────────────────────────────────────────────
$DRY_RUN && log WARN MASTER "DRY-RUN mode — no changes will be made"

printf "\n${_BOLD}╔══════════════════════════════════════════════════════╗${_RST}\n"
printf   "${_BOLD}║  Secure File Sharing Environment Setup  v${VERSION}  ║${_RST}\n"
printf   "${_BOLD}╚══════════════════════════════════════════════════════╝${_RST}\n\n"

if [[ -n "$RUN_MODULE" ]]; then
    # Run single module
    run_module "$RUN_MODULE" "module_${RUN_MODULE}"
elif $AUDIT_ONLY; then
    run_module "health_check" module_health_check
    run_module "audit_perms"  module_audit_perms
else
    # Full pipeline
    run_module "health_check"  module_health_check
    run_module "setup_groups"  module_setup_groups
    run_module "setup_dirs"    module_setup_dirs
    run_module "apply_acl"     module_apply_acl
    run_module "audit_perms"   module_audit_perms
    run_module "acl_backup"    module_acl_backup
fi

# ── Final summary ──────────────────────────────────────────────────────────
printf "\n${_BOLD}══════════════════════════════════════════════════════${_RST}\n"
printf   "${_BOLD}  Secure File Sharing Setup — %s${_RST}\n" "$SETUP_STATUS"
printf   "${_BOLD}══════════════════════════════════════════════════════${_RST}\n"

for r in "${MODULE_RESULTS[@]}"; do
    if [[ "$r" == *":OK" ]]; then
        printf "  ${_GREEN}✓${_RST} %s\n" "${r/:OK/}"
    else
        printf "  ${_RED}✗${_RST} %s [FAILED]\n" "${r/:FAILED/}"
    fi
done

printf "\n"
[[ "$SETUP_STATUS" == "SUCCESS" ]] && exit 0 || exit 1
