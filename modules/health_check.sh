#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# health_check.sh — Pre-flight system checks  v1.0.0
# Verifies: required commands, ACL package, filesystem ACL mount option,
#           kernel support, and write access to LOG_DIR
# ═══════════════════════════════════════════════════════════════════════════
set -euo pipefail

module_health_check() {
    log INFO "HEALTH" "Starting pre-flight system checks"
    local warnings=0 errors=0

    # ── 1. Required commands ──────────────────────────────────────────────
    log INFO "HEALTH" "Checking required commands"
    local required=(setfacl getfacl stat find groupadd useradd chmod chown mkdir)
    local missing=()

    for cmd in "${required[@]}"; do
        if command -v "$cmd" &>/dev/null; then
            $VERBOSE && log OK "HEALTH" "Command present: ${cmd}"
        else
            log ERROR "HEALTH" "Required command not found: ${cmd}"
            missing+=("$cmd")
        fi
    done

    if [[ ${#missing[@]} -gt 0 ]]; then
        log ERROR "HEALTH" "Missing: ${missing[*]}"
        log INFO  "HEALTH" "Install with: dnf install acl shadow-utils coreutils"
        errors=$((errors + 1))
    else
        log OK "HEALTH" "All required commands present"
    fi

    # ── 2. ACL package version ────────────────────────────────────────────
    if command -v setfacl &>/dev/null; then
        local acl_ver; acl_ver=$(setfacl --version 2>&1 | head -1 || echo "unknown")
        $VERBOSE && log INFO "HEALTH" "setfacl version: ${acl_ver}"
    fi

    # ── 3. Filesystem ACL support ─────────────────────────────────────────
    if $CHECK_ACL_MOUNT; then
        log INFO "HEALTH" "Checking ACL filesystem support for: ${SHARE_BASE}"

        # Walk up to find the nearest existing parent
        local check_path="${SHARE_BASE}"
        while [[ ! -e "$check_path" ]] && [[ "$check_path" != "/" ]]; do
            check_path="$(dirname "$check_path")"
        done

        local share_fs share_mount_opts
        if command -v findmnt &>/dev/null; then
            share_fs=$(findmnt -n -o FSTYPE "$check_path" 2>/dev/null || echo "unknown")
            share_mount_opts=$(findmnt -n -o OPTIONS "$check_path" 2>/dev/null || echo "")
        else
            share_fs=$(df -T "$check_path" 2>/dev/null | awk 'NR==2{print $2}' || echo "unknown")
            share_mount_opts=$(mount | awk -v p="$check_path" '$3==p{print $0}' || echo "")
        fi

        case "$share_fs" in
            ext4|xfs)
                # RHEL 9: ext4 and XFS support ACLs by default (enabled in kernel)
                log OK "HEALTH" "Filesystem: ${share_fs} (mounted at ${check_path}) — ACL supported by default on RHEL 9"
                ;;
            btrfs)
                log OK "HEALTH" "Filesystem: btrfs — ACL supported"
                ;;
            nfs|nfs4)
                log WARN "HEALTH" "Filesystem: ${share_fs} — NFS ACL support depends on server config (nfsv4acl)"
                warnings=$((warnings + 1))
                ;;
            tmpfs|ramfs)
                log WARN "HEALTH" "Filesystem: ${share_fs} — ACL support is limited on tmpfs"
                warnings=$((warnings + 1))
                ;;
            "unknown"|"")
                log WARN "HEALTH" "Could not detect filesystem type — ACL support unconfirmed"
                warnings=$((warnings + 1))
                ;;
            *)
                # Check for explicit 'acl' mount option
                if echo "$share_mount_opts" | grep -qw "acl"; then
                    log OK "HEALTH" "Filesystem: ${share_fs} — 'acl' mount option found"
                else
                    log WARN "HEALTH" "Filesystem: ${share_fs} — 'acl' mount option not detected"
                    log INFO "HEALTH" "If needed: add 'acl' to /etc/fstab and remount, or:"
                    log INFO "HEALTH" "  tune2fs -o acl /dev/<device>  (ext2/3/4)"
                    warnings=$((warnings + 1))
                fi
                ;;
        esac
    fi

    # ── 4. Kernel POSIX ACL support ───────────────────────────────────────
    if [[ -r /proc/config.gz ]]; then
        if zcat /proc/config.gz 2>/dev/null | grep -q "CONFIG_EXT4_FS_POSIX_ACL=y\|CONFIG_XFS_POSIX_ACL=y"; then
            log OK "HEALTH" "Kernel: POSIX ACL support compiled in"
        fi
    elif [[ -r /boot/config-$(uname -r) ]]; then
        if grep -q "CONFIG_EXT4_FS_POSIX_ACL=y\|CONFIG_XFS_POSIX_ACL=y" "/boot/config-$(uname -r)" 2>/dev/null; then
            log OK "HEALTH" "Kernel: POSIX ACL support confirmed"
        fi
    else
        $VERBOSE && log INFO "HEALTH" "Kernel config not readable — skipping kernel ACL check"
    fi

    # ── 5. Log directory writable ─────────────────────────────────────────
    if dry mkdir -p "$LOG_DIR" 2>/dev/null; then
        $VERBOSE && log OK "HEALTH" "Log directory accessible: ${LOG_DIR}"
    else
        log WARN "HEALTH" "Cannot create log directory: ${LOG_DIR}"
        warnings=$((warnings + 1))
    fi

    # ── 6. Base directory parent accessible ──────────────────────────────
    local base_parent; base_parent="$(dirname "${SHARE_BASE}")"
    if [[ -d "$base_parent" ]] || [[ "$base_parent" == "/" ]]; then
        $VERBOSE && log OK "HEALTH" "Parent directory accessible: ${base_parent}"
    else
        log WARN "HEALTH" "Parent directory missing: ${base_parent} — will be created by setup_dirs"
        warnings=$((warnings + 1))
    fi

    # ── Summary ───────────────────────────────────────────────────────────
    if [[ $errors -gt 0 ]]; then
        log ERROR "HEALTH" "Pre-flight FAILED — ${errors} errors, ${warnings} warnings"
        return 1
    elif [[ $warnings -gt 0 ]]; then
        log WARN "HEALTH" "Pre-flight passed with ${warnings} warnings — review before proceeding"
    else
        log OK "HEALTH" "All pre-flight checks passed — system ready for ACL setup"
    fi
}
