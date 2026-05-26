// scripts-data.js — Embedded script content for the Secure File Sharing web explorer
// Each entry mirrors the actual file in the repository.
'use strict';

const SCRIPTS_DATA = [
  /* ── 1. config.conf ───────────────────────────────────────────────────── */
  {
    id: 'config',
    name: 'config.conf',
    path: 'config.conf',
    description: 'Central configuration. Defines SHARE_BASE, group names, per-directory owner/mode pairs (SGID 2xxx / sticky 1xxx), cross-team ACL policy, backup retention, log paths, and notification settings. Edit before running setup.',
    badges: ['config'],
    code: `# ═══════════════════════════════════════════════════════════════════════════
# Secure File Sharing Environment — Configuration  v1.0.0
# Edit this file to match your environment before running setup.
# ═══════════════════════════════════════════════════════════════════════════

VERSION="1.0.0"

# ── Shared storage base ────────────────────────────────────────────────────
SHARE_BASE="/srv/shared"

# ── Groups to create (space-separated) ────────────────────────────────────
GROUPS_LIST="dev_team finance managers devops readonly_users"

# ── Shared directories ─────────────────────────────────────────────────────
# Format: DIR_<name>="owner_group:octal_mode"
#   2770 = SGID + rwxrwx---   private team dir  — group write, world locked out
#   2750 = SGID + rwxr-x---   reports dir       — group read-only, world locked out
#   2755 = SGID + rwxr-xr-x   public dir        — world-readable
#   1777 = sticky + rwxrwxrwx  temp dir          — anyone writes, only owner deletes
DIR_dev_team="dev_team:2770"
DIR_finance="finance:2770"
DIR_reports="managers:2750"
DIR_public="devops:2755"
DIR_temp="devops:1777"
SHARE_DIR_NAMES="dev_team finance reports public temp"

# ── Cross-team ACL policy ──────────────────────────────────────────────────
MANAGERS_READ_DIRS="dev_team finance"
DEVOPS_ADMIN_DIRS="dev_team finance reports public temp"
FINANCE_READ_DIRS="reports"
READONLY_USERS_DIRS="public"

# ── ACL backup ─────────────────────────────────────────────────────────────
ACL_BACKUP_DIR="/var/backup/acl-snapshots"
KEEP_ACL_BACKUPS_DAYS=30

# ── Logging & audit ────────────────────────────────────────────────────────
LOG_DIR="/var/log/secure-share"
LOG_FILE="\${LOG_DIR}/setup.log"
ACL_AUDIT_LOG="\${LOG_DIR}/audit.log"

# ── Notifications (optional) ───────────────────────────────────────────────
NOTIFY_EMAIL="admin@company.com"
NOTIFY_METHOD="none"          # email | slack | both | none
SLACK_WEBHOOK=""

# ── Runtime flags — overridden by CLI flags ────────────────────────────────
CHECK_ACL_MOUNT=true
DRY_RUN=false
VERBOSE=false`
  },

  /* ── 2. secure_share_setup.sh (orchestrator) ──────────────────────────── */
  {
    id: 'master',
    name: 'secure_share_setup.sh',
    path: 'secure_share_setup.sh',
    description: 'Main orchestrator. Sources config + all modules, parses --dry-run / --verbose / --audit-only / --module flags with a proper while/shift loop, runs the full 6-stage pipeline, logs per-module status, prints colour summary. Defines _on_error() before the ERR trap.',
    badges: ['bash', 'root', 'orchestrator'],
    code: `#!/usr/bin/env bash
# secure_share_setup.sh — Secure File Sharing Environment  v1.0.0
#
# Usage: sudo bash secure_share_setup.sh [OPTIONS]
#   --dry-run         Preview changes — no filesystem/group/ACL modifications
#   --verbose         Print detailed per-operation output
#   --audit-only      Run permission audit only; no changes applied
#   --module <name>   Run a single module instead of the full pipeline
#   --help            Show this help message
set -euo pipefail

SCRIPT_DIR="\$(cd "\$(dirname "\${BASH_SOURCE[0]}")" && pwd)"

# ── Error handler — MUST be defined before trap is registered ────────────────
_on_error() {
    local lineno="\$1" cmd="\$2"
    printf '\\033[0;31m[ERROR]\\033[0m Fatal error at line %s: %s\\n' \\
        "\$lineno" "\$cmd" >&2
    exit 1
}
trap '_on_error "\$LINENO" "\$BASH_COMMAND"' ERR

# ── Source config ─────────────────────────────────────────────────────────────
_cfg="\${SCRIPT_DIR}/config.conf"
[[ -f "\$_cfg" ]] || { echo "[ERROR] config.conf not found: \${_cfg}" >&2; exit 1; }
# shellcheck source=config.conf
source "\$_cfg"

# ── Source modules ────────────────────────────────────────────────────────────
_MODULES=(health_check setup_groups setup_dirs apply_acl audit_perms acl_backup)
for _m in "\${_MODULES[@]}"; do
    _f="\${SCRIPT_DIR}/modules/\${_m}.sh"
    [[ -f "\$_f" ]] || { echo "[ERROR] Module not found: \${_f}" >&2; exit 1; }
    # shellcheck source=/dev/null
    source "\$_f"
done

# ── Usage ─────────────────────────────────────────────────────────────────────
_usage() {
    cat <<'USAGE'
Usage: sudo bash secure_share_setup.sh [OPTIONS]

OPTIONS
  --dry-run             Preview all changes — no files/groups/ACLs modified
  --verbose             Print detailed output for each operation
  --audit-only          Run permission audit only — no changes applied
  --module <name>       Run a single module instead of the full pipeline:
                          health_check | setup_groups | setup_dirs
                          apply_acl    | audit_perms  | acl_backup
  --help, -h            Show this help message

EXAMPLES
  sudo bash secure_share_setup.sh --dry-run --verbose
  sudo bash secure_share_setup.sh
  sudo bash secure_share_setup.sh --audit-only
  sudo bash secure_share_setup.sh --module apply_acl --verbose
USAGE
    exit 0
}

# ── Parse arguments — while/shift so --module <name> works correctly ──────────
AUDIT_ONLY=false
RUN_MODULE=""
while [[ $# -gt 0 ]]; do
    case "\$1" in
        --dry-run)    DRY_RUN=true    ;;
        --verbose)    VERBOSE=true    ;;
        --audit-only) AUDIT_ONLY=true ;;
        --module)
            [[ $# -ge 2 ]] || { echo "[ERROR] --module requires a module name" >&2; exit 1; }
            RUN_MODULE="\$2"; shift
            ;;
        --help|-h)    _usage ;;
        *) echo "[WARN] Unknown option: \$1" >&2 ;;
    esac
    shift
done

# ── Root check ────────────────────────────────────────────────────────────────
[[ \$EUID -eq 0 ]] || { echo "[ERROR] Must be run as root (use: sudo)" >&2; exit 1; }

# ── Log directory — must exist before first log() call ───────────────────────
mkdir -p "\$LOG_DIR" || { echo "[ERROR] Cannot create log dir: \${LOG_DIR}" >&2; exit 1; }

# ── Logging ───────────────────────────────────────────────────────────────────
log() {
    local level="\$1" module="\$2" msg="\$3"
    local ts; ts="\$(date '+%H:%M:%S')"
    local color='' reset='\\033[0m'
    case "\$level" in
        OK)    color='\\033[0;32m' ;;
        WARN)  color='\\033[0;33m' ;;
        ERROR) color='\\033[0;31m' ;;
        INFO)  color='\\033[0;36m' ;;
    esac
    printf "\${color}[%s] [%-5s] [%-12s]\${reset} %s\\n" \\
        "\$ts" "\$level" "\$module" "\$msg"
    printf '[%s] [%-5s] [%-12s] %s\\n' \\
        "\$(date '+%Y-%m-%d %H:%M:%S')" "\$level" "\$module" "\$msg" >> "\$LOG_FILE"
}
export -f log

# ── dry() — skip real commands when DRY_RUN=true ─────────────────────────────
dry() {
    if \$DRY_RUN; then
        log INFO "DRY-RUN" "\$*"
    else
        "\$@"
    fi
}
export -f dry

# Export all config vars so sourced module functions can access them
export DRY_RUN VERBOSE CHECK_ACL_MOUNT VERSION
export SHARE_BASE GROUPS_LIST SHARE_DIR_NAMES
export LOG_DIR LOG_FILE ACL_AUDIT_LOG
export ACL_BACKUP_DIR KEEP_ACL_BACKUPS_DAYS
for _dname in $SHARE_DIR_NAMES; do
    export "DIR_\${_dname}"
done

# ── Pipeline runner ───────────────────────────────────────────────────────────
MODULE_RESULTS=()
FAILED_MODULES=()
PIPELINE_STATUS="SUCCESS"

log INFO "MASTER" "=== Secure File Sharing Setup v\${VERSION} ==="
\$DRY_RUN && log INFO "MASTER" "DRY-RUN mode — zero changes will be made"

run_module() {
    local name="\$1" fn="\$2"
    local rc=0
    log INFO "MASTER" "━━━ Module: \${name} ━━━"
    "\$fn" || rc=\$?
    if [[ \$rc -eq 0 ]]; then
        MODULE_RESULTS+=("\${name}:OK")
        log OK  "MASTER" "\${name}: OK"
    else
        MODULE_RESULTS+=("\${name}:FAILED")
        FAILED_MODULES+=("\$name")
        PIPELINE_STATUS="FAILED"
        log ERROR "MASTER" "\${name}: FAILED (exit=\${rc})"
    fi
}

# Route: single module / audit-only / full pipeline
if [[ -n "\$RUN_MODULE" ]]; then
    fn_name="module_\${RUN_MODULE}"
    declare -f "\$fn_name" &>/dev/null || {
        log ERROR "MASTER" "Unknown module: \${RUN_MODULE}"
        log INFO  "MASTER" "Available: \${_MODULES[*]}"
        exit 1
    }
    run_module "\$RUN_MODULE" "\$fn_name"
elif \$AUDIT_ONLY; then
    run_module "audit_perms" module_audit_perms
else
    run_module "health_check"  module_health_check
    run_module "setup_groups"  module_setup_groups
    run_module "setup_dirs"    module_setup_dirs
    run_module "apply_acl"     module_apply_acl
    run_module "audit_perms"   module_audit_perms
    run_module "acl_backup"    module_acl_backup
fi

# ── Summary ───────────────────────────────────────────────────────────────────
printf '\\n\\033[0;36m══ Result ════════════════════════════════════════════\\033[0m\\n'
for r in "\${MODULE_RESULTS[@]}"; do
    mod="\${r%%:*}"; st="\${r##*:}"
    [[ "\$st" == "OK" ]] \\
        && printf '  \\033[0;32m✓\\033[0m %-20s OK\\n'     "\$mod" \\
        || printf '  \\033[0;31m✗\\033[0m %-20s FAILED\\n'  "\$mod"
done
[[ \${#FAILED_MODULES[@]} -gt 0 ]] && \\
    printf '\\n  Failed modules: %s\\n' "\${FAILED_MODULES[*]}"
printf '\\033[0;36m═════════════════════════════════════════════════════\\033[0m\\n\\n'
log "\$PIPELINE_STATUS" "MASTER" "Pipeline \${PIPELINE_STATUS} — log: \${LOG_FILE}"
[[ "\$PIPELINE_STATUS" == "SUCCESS" ]] && exit 0 || exit 1`
  },

  /* ── 3. health_check.sh ───────────────────────────────────────────────── */
  {
    id: 'health_check',
    name: 'health_check.sh',
    path: 'modules/health_check.sh',
    description: 'Pre-flight checks before any changes. Verifies: required commands (setfacl/getfacl/groupadd/findmnt), filesystem ACL support via findmnt FSTYPE, log directory writable, and runs a live non-destructive setfacl/getfacl functional test on a tmpdir.',
    badges: ['bash', 'module'],
    code: `#!/usr/bin/env bash
# health_check.sh — Pre-flight system checks  v1.0.0
# Verifies commands, filesystem ACL support, log dir, and functional ACL test.
set -euo pipefail

module_health_check() {
    log INFO "HEALTH" "Pre-flight system checks"
    local errors=0 warnings=0

    # 1. Root check
    if [[ \$EUID -ne 0 ]]; then
        log ERROR "HEALTH" "Must be run as root"; errors=\$((errors+1))
    fi

    # 2. Required commands
    local required=(setfacl getfacl stat findmnt groupadd useradd chmod chown mkdir id)
    for cmd in "\${required[@]}"; do
        if command -v "\$cmd" &>/dev/null; then
            \$VERBOSE && log OK "HEALTH" "Command: \${cmd} (\$(command -v "\$cmd"))"
        else
            log ERROR "HEALTH" "Command not found: \${cmd}"
            case "\$cmd" in
                setfacl|getfacl)
                    log INFO "HEALTH" "  Install: dnf install acl          (RHEL / Rocky / CentOS)"
                    log INFO "HEALTH" "  Install: apt install acl          (Ubuntu / Debian)" ;;
                groupadd|useradd)
                    log INFO "HEALTH" "  Install: dnf install shadow-utils" ;;
                findmnt)
                    log INFO "HEALTH" "  Install: dnf install util-linux" ;;
            esac
            errors=\$((errors+1))
        fi
    done
    [[ \$errors -eq 0 ]] && log OK "HEALTH" "All required commands present"

    # 3. Filesystem ACL support (walk up to the first existing parent)
    if \${CHECK_ACL_MOUNT:-true}; then
        local check_path="\$SHARE_BASE"
        while [[ ! -e "\$check_path" ]] && [[ "\$check_path" != "/" ]]; do
            check_path="\$(dirname "\$check_path")"
        done
        local fs_type
        fs_type="\$(findmnt -n -o FSTYPE "\$check_path" 2>/dev/null || echo 'unknown')"
        case "\$fs_type" in
            ext4|xfs|btrfs)
                log OK   "HEALTH" "Filesystem: \${fs_type} on \${check_path} — POSIX ACL supported natively" ;;
            ext2|ext3)
                log WARN "HEALTH" "\${fs_type}: may require 'acl' mount option in /etc/fstab"
                warnings=\$((warnings+1)) ;;
            nfs|nfs4)
                log WARN "HEALTH" "NFS: ACL support depends on server config (NFSv4 ACLs differ from POSIX)"
                warnings=\$((warnings+1)) ;;
            tmpfs)
                log WARN "HEALTH" "tmpfs: POSIX ACLs supported but NOT persistent across reboots"
                warnings=\$((warnings+1)) ;;
            unknown)
                log WARN "HEALTH" "Could not detect filesystem type for \${check_path}"
                warnings=\$((warnings+1)) ;;
            *)
                log WARN "HEALTH" "Filesystem '\${fs_type}': verify POSIX ACL support manually"
                warnings=\$((warnings+1)) ;;
        esac
    fi

    # 4. Log directory writable
    if [[ -d "\$LOG_DIR" ]]; then
        if [[ -w "\$LOG_DIR" ]]; then
            \$VERBOSE && log OK "HEALTH" "Log directory writable: \${LOG_DIR}"
        else
            log ERROR "HEALTH" "Log directory not writable: \${LOG_DIR}"
            errors=\$((errors+1))
        fi
    else
        if mkdir -p "\$LOG_DIR" 2>/dev/null; then
            log OK "HEALTH" "Log directory created: \${LOG_DIR}"
        else
            log ERROR "HEALTH" "Cannot create log directory: \${LOG_DIR}"
            errors=\$((errors+1))
        fi
    fi

    # 5. Live functional ACL test (non-destructive — uses /tmp)
    if command -v setfacl &>/dev/null && [[ \$errors -eq 0 ]]; then
        local _td
        _td="\$(mktemp -d /tmp/acl_preflight.XXXXXX)"
        if setfacl -m "u:root:rwx" "\$_td" 2>/dev/null &&
           getfacl "\$_td" 2>/dev/null | grep -q "user:root:rwx"; then
            log OK "HEALTH" "setfacl/getfacl functional test: PASS"
        else
            log WARN "HEALTH" "setfacl functional test FAILED — filesystem may not support ACLs"
            warnings=\$((warnings+1))
        fi
        setfacl -b "\$_td" 2>/dev/null || true
        rmdir "\$_td"  2>/dev/null || true
    fi

    # 6. Summary
    if [[ \$errors -gt 0 ]]; then
        log ERROR "HEALTH" "Pre-flight FAILED — \${errors} error(s) must be resolved before setup"
        return 1
    elif [[ \$warnings -gt 0 ]]; then
        log WARN  "HEALTH" "Pre-flight passed with \${warnings} warning(s) — review messages above"
    else
        log OK    "HEALTH" "All pre-flight checks passed — system ready for ACL setup"
    fi
}`
  },

  /* ── 4. setup_groups.sh ───────────────────────────────────────────────── */
  {
    id: 'setup_groups',
    name: 'setup_groups.sh',
    path: 'modules/setup_groups.sh',
    description: 'Creates all sharing groups defined in GROUPS_LIST. Uses groupadd --system (GID < 1000). Fully idempotent: existing groups are reported with their GID and skipped. Post-creation verification confirms all groups appear in /etc/group.',
    badges: ['bash', 'module'],
    code: `#!/usr/bin/env bash
# setup_groups.sh — Create sharing groups  v1.0.0
# Idempotent: existing groups are reported and skipped, not overwritten.
set -euo pipefail

module_setup_groups() {
    log INFO "GROUPS" "Creating sharing groups: \${GROUPS_LIST}"
    local created=0 skipped=0 errors=0

    for group in $GROUPS_LIST; do
        if getent group "\$group" &>/dev/null; then
            local gid
            gid="\$(getent group "\$group" | cut -d: -f3)"
            log INFO "GROUPS" "Already exists: \${group} (GID=\${gid}) — skipping"
            skipped=\$((skipped+1))
        else
            dry groupadd --system "\$group"
            if \$DRY_RUN; then
                created=\$((created+1))
            else
                if getent group "\$group" &>/dev/null; then
                    local new_gid
                    new_gid="\$(getent group "\$group" | cut -d: -f3)"
                    log OK "GROUPS" "Created: \${group} (GID=\${new_gid})"
                    created=\$((created+1))
                else
                    log ERROR "GROUPS" "groupadd exited 0 but group not found: \${group}"
                    errors=\$((errors+1))
                fi
            fi
        fi
    done

    [[ \$errors -gt 0 ]] && {
        log ERROR "GROUPS" "\${errors} group(s) failed to create"
        return 1
    }
    log OK "GROUPS" "Done — created: \${created}, already existed: \${skipped}"

    # Final verification — all groups must be present in /etc/group
    if ! \$DRY_RUN; then
        local missing=()
        for group in $GROUPS_LIST; do
            getent group "\$group" &>/dev/null || missing+=("\$group")
        done
        if [[ \${#missing[@]} -gt 0 ]]; then
            log ERROR "GROUPS" "Verification failed — groups still missing: \${missing[*]}"
            return 1
        fi
        log OK "GROUPS" "All groups verified in /etc/group"
    fi
}`
  },

  /* ── 5. setup_dirs.sh ─────────────────────────────────────────────────── */
  {
    id: 'setup_dirs',
    name: 'setup_dirs.sh',
    path: 'modules/setup_dirs.sh',
    description: 'Creates SGID and sticky-bit directories under SHARE_BASE. For each: mkdir -p, chown root:<group>, chmod <mode>. Post-creation stat verification checks the symbolic mode string for \'s\' (SGID) or \'t\' (sticky) rather than using fragile grep -v patterns.',
    badges: ['bash', 'module'],
    code: `#!/usr/bin/env bash
# setup_dirs.sh — Create SGID/sticky shared directories  v1.0.0
#
# SGID on a directory (chmod g+s / chmod 2xxx):
#   New files and subdirectories inherit the directory's owning GROUP,
#   not the creating user's primary group.  Every file created inside
#   /srv/shared/dev_team automatically belongs to dev_team — enabling
#   multi-user collaboration without per-file setfacl calls.
#
# Sticky bit (chmod o+t / chmod 1xxx):
#   Only the file OWNER (or root) may delete or rename files.
#   Essential for shared world-writable directories like /tmp or temp/.
set -euo pipefail

module_setup_dirs() {
    log INFO "DIRS" "Creating shared directory structure under \${SHARE_BASE}"
    local errors=0

    # ── Base directory ────────────────────────────────────────────────────────
    dry mkdir -p "\$SHARE_BASE"
    dry chown root:devops "\$SHARE_BASE"
    dry chmod 750 "\$SHARE_BASE"
    log OK "DIRS" "Base: \${SHARE_BASE}  root:devops 750 (devops group entry point)"

    # ── Per-directory setup ───────────────────────────────────────────────────
    for dir_name in $SHARE_DIR_NAMES; do
        local conf_var="DIR_\${dir_name}"
        local dir_conf="\${!conf_var:-}"
        if [[ -z "\$dir_conf" ]]; then
            log WARN "DIRS" "No config for DIR_\${dir_name} — skipping"
            continue
        fi

        local owner_group="\${dir_conf%%:*}"
        local mode="\${dir_conf##*:}"
        local full_path="\${SHARE_BASE}/\${dir_name}"

        # Guard: owning group must exist before chown
        if ! getent group "\$owner_group" &>/dev/null; then
            log ERROR "DIRS" "Group '\${owner_group}' not found — run setup_groups first"
            errors=\$((errors+1))
            continue
        fi

        dry mkdir -p  "\$full_path"
        dry chown root:"\$owner_group" "\$full_path"
        dry chmod "\$mode" "\$full_path"

        local note=""
        case "\$mode" in
            2770) note="SGID rwxrwx--- — private, group write, world locked out" ;;
            2750) note="SGID rwxr-x--- — private, group read-only, world locked out" ;;
            2755) note="SGID rwxr-xr-x — world-readable" ;;
            1777) note="sticky rwxrwxrwx — world-writable, owner-only delete" ;;
            2*)   note="SGID (mode \${mode})" ;;
            1*)   note="sticky bit (mode \${mode})" ;;
            *)    note="mode \${mode}" ;;
        esac
        log OK "DIRS" "\${dir_name}/  root:\${owner_group} \${mode}  (\${note})"
    done

    [[ \$errors -gt 0 ]] && {
        log ERROR "DIRS" "\${errors} director(y/ies) failed — resolve group issues first"
        return 1
    }

    # ── Verify SGID / sticky bits via stat symbolic mode ─────────────────────
    if ! \$DRY_RUN; then
        local verify_errors=0
        for dir_name in $SHARE_DIR_NAMES; do
            local conf_var="DIR_\${dir_name}"
            local dir_conf="\${!conf_var:-}"
            [[ -z "\$dir_conf" ]] && continue
            local mode="\${dir_conf##*:}"
            local full_path="\${SHARE_BASE}/\${dir_name}"

            if [[ ! -d "\$full_path" ]]; then
                log ERROR "DIRS" "Directory missing after creation: \${full_path}"
                verify_errors=\$((verify_errors+1))
                continue
            fi

            local sym
            sym="\$(stat -c '%A' "\$full_path")"

            case "\$mode" in
                2*)  # SGID: expect 's' in group-execute position (e.g. drwxrws---)
                    if [[ "\$sym" == *s* ]]; then
                        \$VERBOSE && log OK "DIRS" "\${dir_name}/: SGID confirmed — \${sym}"
                    else
                        log ERROR "DIRS" "\${dir_name}/: SGID NOT set — got: \${sym}"
                        verify_errors=\$((verify_errors+1))
                    fi ;;
                1*)  # Sticky: expect 't' in other-execute position (e.g. drwxrwxrwt)
                    if [[ "\$sym" == *t* ]]; then
                        \$VERBOSE && log OK "DIRS" "\${dir_name}/: sticky bit confirmed — \${sym}"
                    else
                        log ERROR "DIRS" "\${dir_name}/: sticky bit NOT set — got: \${sym}"
                        verify_errors=\$((verify_errors+1))
                    fi ;;
            esac
        done
        [[ \$verify_errors -gt 0 ]] && return 1
        log OK "DIRS" "All directories verified — SGID/sticky bits confirmed"
    fi
}`
  },

  /* ── 6. apply_acl.sh ──────────────────────────────────────────────────── */
  {
    id: 'apply_acl',
    name: 'apply_acl.sh',
    path: 'modules/apply_acl.sh',
    description: 'Applies setfacl access and default ACLs on all 5 directories. Default ACLs (-d -m) propagate automatically to every new file and subdirectory. Verifies critical entries with getfacl after applying. Fails fast if a directory is missing.',
    badges: ['bash', 'module'],
    code: `#!/usr/bin/env bash
# apply_acl.sh — Apply POSIX ACLs with setfacl  v1.0.0
#
# setfacl flag reference:
#   -m  g:<group>:<perms>   Add/modify named group ACL entry
#   -m  u:<user>:<perms>    Add/modify named user ACL entry
#   -m  o::<perms>          Modify the "other" (world) entry
#   -d  (with -m)           Set a DEFAULT ACL — automatically inherited by
#                           ALL new files and subdirectories created inside
#   -R                      Apply to existing files recursively
#   -x  g:<group>           Remove a specific named entry
#   -b  <path>              Strip ALL ACLs from a path
#
# Default ACL — self-maintaining permissions:
#   A directory with default ACLs passes those entries to every new file
#   created inside it.  No per-file setfacl required after initial setup.
set -euo pipefail

# _acl path desc [setfacl-flags...]
# Wraps one setfacl call with dry-run support and verbose logging.
_acl() {
    local path="\$1"; shift
    local desc="\$1"; shift
    dry setfacl "\$@" "\$path"
    \$VERBOSE && log INFO "ACL" "  setfacl \$* \${path}  ← \${desc}"
}

# _acl_verify path grep-pattern
# Confirms an ACL entry exists after applying (skipped in dry-run).
_acl_verify() {
    local path="\$1" pattern="\$2"
    \$DRY_RUN && return 0
    if getfacl "\$path" 2>/dev/null | grep -q "\$pattern"; then
        \$VERBOSE && log OK "ACL" "  Verified: '\${pattern}' in \$(basename "\$path")"
        return 0
    fi
    log WARN "ACL" "Verification failed — '\${pattern}' not found in getfacl \${path}"
    return 1
}

module_apply_acl() {
    log INFO "ACL" "Applying POSIX Access Control Lists"
    command -v setfacl &>/dev/null || {
        log ERROR "ACL" "setfacl not found — install 'acl' package first"
        return 1
    }
    local errors=0

    # ── /srv/shared/dev_team — private dev team dir ───────────────────────────
    # dev_team=rwx  managers=r-x(read-only)  devops=rwx(admin)  other=---
    local dev="\${SHARE_BASE}/dev_team"
    if [[ -d "\$dev" ]] || \$DRY_RUN; then
        _acl "\$dev" "dev_team: full access"  -m "g:dev_team:rwx"
        _acl "\$dev" "managers: read-only"    -m "g:managers:r-x"
        _acl "\$dev" "devops: admin"          -m "g:devops:rwx"
        _acl "\$dev" "world: no access"       -m "o::---"
        _acl "\$dev" "default dev_team: rwx"  -d -m "g:dev_team:rwx"
        _acl "\$dev" "default managers: r-x"  -d -m "g:managers:r-x"
        _acl "\$dev" "default devops: rwx"    -d -m "g:devops:rwx"
        _acl "\$dev" "default other: ---"     -d -m "o::---"
        _acl_verify "\$dev" "group:managers:r-x" || errors=\$((errors+1))
        log OK "ACL" "dev_team/: access + default ACLs applied"
    else
        log ERROR "ACL" "dev_team/ not found — run setup_dirs first"
        errors=\$((errors+1))
    fi

    # ── /srv/shared/finance — private finance dir ─────────────────────────────
    # finance=rwx  managers=r-x  devops=rwx  other=---
    local fin="\${SHARE_BASE}/finance"
    if [[ -d "\$fin" ]] || \$DRY_RUN; then
        _acl "\$fin" "finance: full access"   -m "g:finance:rwx"
        _acl "\$fin" "managers: read-only"    -m "g:managers:r-x"
        _acl "\$fin" "devops: admin"          -m "g:devops:rwx"
        _acl "\$fin" "world: no access"       -m "o::---"
        _acl "\$fin" "default finance: rwx"   -d -m "g:finance:rwx"
        _acl "\$fin" "default managers: r-x"  -d -m "g:managers:r-x"
        _acl "\$fin" "default devops: rwx"    -d -m "g:devops:rwx"
        _acl "\$fin" "default other: ---"     -d -m "o::---"
        _acl_verify "\$fin" "group:managers:r-x" || errors=\$((errors+1))
        log OK "ACL" "finance/: access + default ACLs applied"
    else
        log ERROR "ACL" "finance/ not found — run setup_dirs first"
        errors=\$((errors+1))
    fi

    # ── /srv/shared/reports — managers own; finance reads; dev_team denied ────
    local rep="\${SHARE_BASE}/reports"
    if [[ -d "\$rep" ]] || \$DRY_RUN; then
        _acl "\$rep" "managers: full access"  -m "g:managers:rwx"
        _acl "\$rep" "devops: admin"          -m "g:devops:rwx"
        _acl "\$rep" "finance: read-only"     -m "g:finance:r-x"
        _acl "\$rep" "dev_team: deny"         -m "g:dev_team:---"
        _acl "\$rep" "world: no access"       -m "o::---"
        _acl "\$rep" "default managers: rwx"  -d -m "g:managers:rwx"
        _acl "\$rep" "default devops: rwx"    -d -m "g:devops:rwx"
        _acl "\$rep" "default finance: r-x"   -d -m "g:finance:r-x"
        _acl "\$rep" "default dev_team: ---"  -d -m "g:dev_team:---"
        _acl_verify "\$rep" "group:dev_team:---" || errors=\$((errors+1))
        log OK "ACL" "reports/: access + default ACLs applied (dev_team explicit deny)"
    else
        log ERROR "ACL" "reports/ not found — run setup_dirs first"
        errors=\$((errors+1))
    fi

    # ── /srv/shared/public — world-readable (chmod 2755), devops admin ────────
    local pub="\${SHARE_BASE}/public"
    if [[ -d "\$pub" ]] || \$DRY_RUN; then
        _acl "\$pub" "devops: admin"          -m "g:devops:rwx"
        _acl "\$pub" "readonly_users: r-x"   -m "g:readonly_users:r-x"
        _acl "\$pub" "default devops: rwx"   -d -m "g:devops:rwx"
        _acl "\$pub" "default readonly: r-x" -d -m "g:readonly_users:r-x"
        log OK "ACL" "public/: ACLs applied (world-readable via chmod 2755)"
    else
        log ERROR "ACL" "public/ not found — run setup_dirs first"
        errors=\$((errors+1))
    fi

    # ── /srv/shared/temp — sticky 1777, open-access, devops admin ────────────
    local tmp="\${SHARE_BASE}/temp"
    if [[ -d "\$tmp" ]] || \$DRY_RUN; then
        _acl "\$tmp" "devops: admin"          -m "g:devops:rwx"
        _acl "\$tmp" "default user: rwx"      -d -m "u::rwx"
        _acl "\$tmp" "default group: rwx"     -d -m "g::rwx"
        _acl "\$tmp" "default other: rwx"     -d -m "o::rwx"
        log OK "ACL" "temp/: sticky+open ACLs applied (1777 — everyone writes, owner-only delete)"
    else
        log ERROR "ACL" "temp/ not found — run setup_dirs first"
        errors=\$((errors+1))
    fi

    [[ \$errors -gt 0 ]] && {
        log ERROR "ACL" "\${errors} ACL operation(s) failed"
        return 1
    }
    log OK "ACL" "All ACL rules applied — default ACLs active for automatic inheritance"
}`
  },

  /* ── 7. audit_perms.sh ────────────────────────────────────────────────── */
  {
    id: 'audit_perms',
    name: 'audit_perms.sh',
    path: 'modules/audit_perms.sh',
    description: 'Runs getfacl on every directory, verifies: owning group matches config, SGID/sticky bit present via stat, default ACL entries exist (critical for inheritance), and private dirs have other::--- (world locked out). Writes full output to ACL_AUDIT_LOG.',
    badges: ['bash', 'module'],
    code: `#!/usr/bin/env bash
# audit_perms.sh — Permission audit with getfacl  v1.0.0
#
# getfacl output reference:
#   # file: /srv/shared/dev_team    path
#   # owner: root                   owning user
#   # group: dev_team               owning group
#   # flags: -s-                    s=SGID  t=sticky  (each position: suid/sgid/sticky)
#   user::rwx                       owning user permissions
#   group::rwx                      owning group permissions
#   group:managers:r-x              named group ACL entry (added by setfacl -m)
#   mask::rwx                       effective ceiling for ALL named entries
#   other::---                      world permissions
#   default:user::rwx               default ACL inherited by new files/dirs
#   default:group:managers:r-x      default named group ACL
#   default:other::---              default other — new files: world gets nothing
set -euo pipefail

module_audit_perms() {
    log INFO "AUDIT" "Starting permission audit"
    dry mkdir -p "\$LOG_DIR"
    if ! \$DRY_RUN; then
        {   echo "=== ACL Audit ==="
            echo "=== Host: \$(hostname)  Date: \$(date '+%Y-%m-%d %H:%M:%S') ==="
            echo ""
        } >> "\$ACL_AUDIT_LOG"
    fi

    local checked=0 warnings=0 errors=0

    for dir_name in $SHARE_DIR_NAMES; do
        local conf_var="DIR_\${dir_name}"
        local dir_conf="\${!conf_var:-}"
        [[ -z "\$dir_conf" ]] && continue

        local full_path="\${SHARE_BASE}/\${dir_name}"
        local expected_group="\${dir_conf%%:*}"
        local expected_mode="\${dir_conf##*:}"

        # ── Directory existence ────────────────────────────────────────────────
        if [[ ! -d "\$full_path" ]]; then
            log ERROR "AUDIT" "MISSING: \${full_path}"
            errors=\$((errors+1))
            continue
        fi

        # ── Owning group ───────────────────────────────────────────────────────
        local actual_group
        actual_group="\$(stat -c '%G' "\$full_path")"
        if [[ "\$actual_group" == "\$expected_group" ]]; then
            \$VERBOSE && log OK "AUDIT" "\${dir_name}/: group '\${actual_group}' ✓"
        else
            log ERROR "AUDIT" "\${dir_name}/: group mismatch — expected '\${expected_group}', got '\${actual_group}'"
            errors=\$((errors+1))
        fi

        # ── SGID / sticky bit ──────────────────────────────────────────────────
        local sym
        sym="\$(stat -c '%A' "\$full_path")"
        case "\$expected_mode" in
            2*)
                if [[ "\$sym" == *s* ]]; then
                    log OK "AUDIT" "\${dir_name}/: \${sym}  SGID ✓"
                else
                    log ERROR "AUDIT" "\${dir_name}/: SGID expected but NOT set — \${sym}"
                    errors=\$((errors+1))
                fi ;;
            1*)
                if [[ "\$sym" == *t* ]]; then
                    log OK "AUDIT" "\${dir_name}/: \${sym}  sticky ✓"
                else
                    log ERROR "AUDIT" "\${dir_name}/: sticky bit expected but NOT set — \${sym}"
                    errors=\$((errors+1))
                fi ;;
            *)  log OK "AUDIT" "\${dir_name}/: \${sym}  mode=\${expected_mode}" ;;
        esac

        # ── getfacl checks ─────────────────────────────────────────────────────
        if ! \$DRY_RUN && command -v getfacl &>/dev/null; then
            local acl_out
            acl_out="\$(getfacl "\$full_path" 2>/dev/null)"
            {   printf '%s\\n' "\$acl_out"
                echo ""
            } >> "\$ACL_AUDIT_LOG"

            # Default ACL must be present for inheritance to work
            if echo "\$acl_out" | grep -q "^default:"; then
                \$VERBOSE && log OK "AUDIT" "\${dir_name}/: default ACL present ✓"
            else
                case "\$expected_mode" in
                    2770|2750)
                        log WARN "AUDIT" "\${dir_name}/: NO default ACL — new files will NOT inherit team permissions"
                        warnings=\$((warnings+1)) ;;
                esac
            fi

            # Private dirs (2770, 2750) must have other::--- (world locked out)
            case "\$expected_mode" in
                2770|2750)
                    if echo "\$acl_out" | grep -q "^other::---"; then
                        \$VERBOSE && log OK "AUDIT" "\${dir_name}/: other::--- confirmed ✓"
                    else
                        log ERROR "AUDIT" "\${dir_name}/: other:: is NOT '---' — world may have unintended access"
                        errors=\$((errors+1))
                    fi ;;
            esac
        fi
        checked=\$((checked+1))
    done

    if [[ \$errors -gt 0 ]]; then
        log ERROR "AUDIT" "Audit FAILED — \${errors} error(s) across \${checked} directories checked"
        return 1
    elif [[ \$warnings -gt 0 ]]; then
        log WARN  "AUDIT" "Audit passed with \${warnings} warning(s) — \${checked} directories checked"
    else
        log OK    "AUDIT" "Audit PASSED — all \${checked} directories verified ✓"
    fi
    ! \$DRY_RUN && log INFO "AUDIT" "Full getfacl output written to: \${ACL_AUDIT_LOG}"
    return 0
}`
  },

  /* ── 8. acl_backup.sh ─────────────────────────────────────────────────── */
  {
    id: 'acl_backup',
    name: 'acl_backup.sh',
    path: 'modules/acl_backup.sh',
    description: 'Snapshots all ACLs with getfacl -R → timestamped .txt file (chmod 600). Updates a \'latest.txt\' symlink. Validates snapshot is non-empty. Prunes files older than KEEP_ACL_BACKUPS_DAYS. restore_acl() replays any snapshot with setfacl --restore.',
    badges: ['bash', 'module'],
    code: `#!/usr/bin/env bash
# acl_backup.sh — ACL snapshot and restore  v1.0.0
#
# Why a separate ACL backup?
#   Standard tar/cp preserves chmod bits but NOT POSIX named ACL entries.
#   getfacl -R produces a plain-text manifest that setfacl --restore
#   can replay exactly — restoring every named group entry.
#
#   To preserve ACLs with tar:    tar --acls  -czf backup.tar.gz /srv/shared
#   To preserve ACLs with rsync:  rsync -aAX  source/ dest/
#   This module is for targeted ACL-only snapshots (fast, small, auditable).
set -euo pipefail

module_acl_backup() {
    log INFO "ACL-BACKUP" "Snapshotting ACL configuration"
    dry mkdir -p  "\$ACL_BACKUP_DIR"
    dry chmod 700 "\$ACL_BACKUP_DIR"      # root-only read

    local ts
    ts="\$(date '+%Y-%m-%d_%H-%M-%S')"
    local snapshot="\${ACL_BACKUP_DIR}/acl_snapshot_\${ts}.txt"
    local latest="\${ACL_BACKUP_DIR}/latest.txt"

    if ! \$DRY_RUN; then
        # getfacl -R: recursive dump compatible with setfacl --restore
        getfacl -R "\$SHARE_BASE" > "\$snapshot" 2>/dev/null

        # Guard: snapshot must be non-empty
        local lines
        lines="\$(wc -l < "\$snapshot")"
        if [[ \$lines -lt 2 ]]; then
            log ERROR "ACL-BACKUP" "Snapshot is empty (\${lines} lines) — is \${SHARE_BASE} accessible?"
            rm -f "\$snapshot"
            return 1
        fi

        chmod 600 "\$snapshot"
        ln -sf "\$snapshot" "\$latest"
        log OK "ACL-BACKUP" "Snapshot: \$(basename "\$snapshot") (\${lines} lines)"
        log OK "ACL-BACKUP" "Symlink:  \${latest} → \$(basename "\$snapshot")"
    else
        log INFO "ACL-BACKUP" "[DRY-RUN] getfacl -R \${SHARE_BASE} > \${snapshot}"
    fi

    # Prune snapshots older than KEEP_ACL_BACKUPS_DAYS days
    local removed=0
    while IFS= read -r -d '' old; do
        dry rm -f "\$old"
        removed=\$((removed+1))
    done < <(find "\$ACL_BACKUP_DIR" \\
                  -maxdepth 1 \\
                  -name "acl_snapshot_*.txt" \\
                  -not -newer "\${ACL_BACKUP_DIR}/latest.txt" \\
                  -mtime +"\${KEEP_ACL_BACKUPS_DAYS}" \\
                  -print0 2>/dev/null)
    [[ \$removed -gt 0 ]] && log INFO "ACL-BACKUP" "Pruned \${removed} old snapshot(s) (> \${KEEP_ACL_BACKUPS_DAYS} days)"
    log OK "ACL-BACKUP" "ACL backup complete"
}

# restore_acl [path-to-snapshot]
# Replays a getfacl snapshot with setfacl --restore.
# Defaults to the 'latest.txt' symlink if no argument is given.
restore_acl() {
    local backup_file="\${1:-\${ACL_BACKUP_DIR}/latest.txt}"
    # Resolve symlink to real file
    [[ -L "\$backup_file" ]] && backup_file="\$(readlink -f "\$backup_file")"
    if [[ ! -f "\$backup_file" ]]; then
        log ERROR "ACL-RESTORE" "Snapshot not found: \${backup_file}"
        log INFO  "ACL-RESTORE" "Available snapshots in \${ACL_BACKUP_DIR}:"
        ls -lh "\${ACL_BACKUP_DIR}/acl_snapshot_"*.txt 2>/dev/null || true
        return 1
    fi
    local lines
    lines="\$(wc -l < "\$backup_file")"
    log INFO "ACL-RESTORE" "Restoring: \$(basename "\$backup_file") (\${lines} lines)"
    dry setfacl --restore="\$backup_file"
    log OK   "ACL-RESTORE" "ACLs restored from \$(basename "\$backup_file")"
}`
  },

  /* ── 9. test_access.sh ────────────────────────────────────────────────── */
  {
    id: 'test_access',
    name: 'test_access.sh',
    path: 'tests/test_access.sh',
    description: 'Automated access-control verification. Creates temporary test users per group (no local at script scope — uses plain assignment), tests read/write access expectations for each team, verifies SGID group inheritance, checks default ACL propagation to new files, then cleans up all test artifacts.',
    badges: ['bash', 'root', 'test'],
    code: `#!/usr/bin/env bash
# test_access.sh — Automated ACL access verification  v1.0.0
# Creates temporary test users, runs access tests, verifies SGID + default ACL.
set -euo pipefail

SCRIPT_DIR="\$(cd "\$(dirname "\${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=../config.conf
source "\${SCRIPT_DIR}/config.conf"

[[ \$EUID -eq 0 ]] || { echo "[ERROR] Must be run as root" >&2; exit 1; }

PASS=0; FAIL=0; TOTAL=0
# NOTE: 'local' is only valid inside a function.
# Top-level variables use plain assignment (no 'local').
TEST_USERS=()
CREATED_FILES=()

_pass() { printf '\\033[0;32m[PASS]\\033[0m %s\\n' "\$*"; PASS=\$((PASS+1)); TOTAL=\$((TOTAL+1)); }
_fail() { printf '\\033[0;31m[FAIL]\\033[0m %s\\n' "\$*"; FAIL=\$((FAIL+1)); TOTAL=\$((TOTAL+1)); }
_info() { printf '\\033[0;36m[TEST]\\033[0m %s\\n' "\$*"; }

cleanup() {
    for f in "\${CREATED_FILES[@]+""\${CREATED_FILES[@]}""}"; do rm -f "\$f" 2>/dev/null || true; done
    for u in "\${TEST_USERS[@]+""\${TEST_USERS[@]}""}"; do userdel -rf "\$u" 2>/dev/null || true; done
}
trap cleanup EXIT INT TERM

# Create one temporary test user per group (plain assignment — not local)
for group in dev_team finance managers readonly_users; do
    user="testuser_\${group}"
    TEST_USERS+=("\$user")
    userdel -rf "\$user" 2>/dev/null || true
    useradd -M -G "\$group" -s /bin/bash -c "ACL test user" "\$user"
done

# ── Test helpers ──────────────────────────────────────────────────────────────

# expect_read <user> <path> — user should be able to read/enter the path
expect_read() {
    local user="\$1" path="\$2"
    if su -s /bin/bash "\$user" -c "test -r '\${path}'" 2>/dev/null; then
        _pass "\${user} CAN read: \${path}"
    else
        _fail "\${user} CANNOT read: \${path}  (expected: allowed)"
    fi
}

# expect_read_denied <user> <path> — user must NOT be able to read/enter
expect_read_denied() {
    local user="\$1" path="\$2"
    if ! su -s /bin/bash "\$user" -c "test -r '\${path}'" 2>/dev/null; then
        _pass "\${user} read DENIED: \${path} ✓"
    else
        _fail "\${user} CAN read: \${path}  (expected: denied)"
    fi
}

# expect_write <user> <path> — user should be able to create a file
expect_write() {
    local user="\$1" path="\$2"
    local tf="\${path}/.wtest_\$\$"
    if su -s /bin/bash "\$user" -c "touch '\${tf}' && rm -f '\${tf}'" 2>/dev/null; then
        _pass "\${user} CAN write: \${path}"
    else
        rm -f "\$tf" 2>/dev/null || true
        _fail "\${user} CANNOT write: \${path}  (expected: allowed)"
    fi
}

# expect_write_denied <user> <path> — user must NOT be able to create a file
expect_write_denied() {
    local user="\$1" path="\$2"
    local tf="\${path}/.wtest_\$\$"
    if su -s /bin/bash "\$user" -c "touch '\${tf}'" 2>/dev/null; then
        rm -f "\$tf" 2>/dev/null || true
        _fail "\${user} CAN write: \${path}  (expected: denied)"
    else
        rm -f "\$tf" 2>/dev/null || true
        _pass "\${user} write DENIED: \${path} ✓"
    fi
}

# ── Access tests ──────────────────────────────────────────────────────────────

_info "── dev_team/ (2770 SGID — dev_team=rwx managers=r-x devops=rwx other=---)"
expect_read        testuser_dev_team "\${SHARE_BASE}/dev_team"
expect_write       testuser_dev_team "\${SHARE_BASE}/dev_team"
expect_read_denied testuser_dev_team "\${SHARE_BASE}/finance"
expect_read_denied testuser_dev_team "\${SHARE_BASE}/reports"

_info "── finance/ (2770 SGID — finance=rwx managers=r-x devops=rwx other=---)"
expect_read         testuser_finance "\${SHARE_BASE}/finance"
expect_write        testuser_finance "\${SHARE_BASE}/finance"
expect_read         testuser_finance "\${SHARE_BASE}/reports"    # ACL: finance r-x
expect_write_denied testuser_finance "\${SHARE_BASE}/reports"    # ACL: r-x only
expect_read_denied  testuser_finance "\${SHARE_BASE}/dev_team"

_info "── managers/ (managers=rwx on reports; r-x on dev_team,finance via ACL)"
expect_read         testuser_managers "\${SHARE_BASE}/dev_team"  # ACL: managers r-x
expect_write_denied testuser_managers "\${SHARE_BASE}/dev_team"  # read-only via ACL
expect_read         testuser_managers "\${SHARE_BASE}/finance"   # ACL: managers r-x
expect_write_denied testuser_managers "\${SHARE_BASE}/finance"   # read-only via ACL
expect_read         testuser_managers "\${SHARE_BASE}/reports"   # managers own this
expect_write        testuser_managers "\${SHARE_BASE}/reports"   # managers=rwx

_info "── readonly_users/ (public r-x only)"
expect_read         testuser_readonly_users "\${SHARE_BASE}/public"
expect_write_denied testuser_readonly_users "\${SHARE_BASE}/public"
expect_read_denied  testuser_readonly_users "\${SHARE_BASE}/dev_team"
expect_read_denied  testuser_readonly_users "\${SHARE_BASE}/finance"

# ── SGID: new file must inherit directory's owning group ──────────────────────
_info "── SGID group inheritance (dev_team/)"
sgid_test_file="\${SHARE_BASE}/dev_team/.sgid_test_\$\$"
CREATED_FILES+=("\$sgid_test_file")
su -s /bin/bash testuser_dev_team -c "touch '\${sgid_test_file}'" 2>/dev/null
actual_group="\$(stat -c '%G' "\$sgid_test_file" 2>/dev/null)"
if [[ "\$actual_group" == "dev_team" ]]; then
    _pass "SGID: new file group = '\${actual_group}' (inherited from directory ✓)"
else
    _fail "SGID: expected group 'dev_team', got '\${actual_group}'"
fi

# ── Default ACL: new file must inherit named ACL entries ─────────────────────
_info "── Default ACL propagation (dev_team/)"
acl_test_file="\${SHARE_BASE}/dev_team/.acltest_\$\$"
CREATED_FILES+=("\$acl_test_file")
su -s /bin/bash testuser_dev_team -c "touch '\${acl_test_file}'" 2>/dev/null
if command -v getfacl &>/dev/null; then
    if getfacl "\$acl_test_file" 2>/dev/null | grep -q "group:managers"; then
        _pass "Default ACL: managers entry inherited by new file ✓"
    else
        _fail "Default ACL: managers entry NOT found on new file — check setfacl -d -m"
    fi
fi

# ── Summary ───────────────────────────────────────────────────────────────────
printf '\\n\\033[0;36m══ Test Results ══════════════════════════════════════════\\033[0m\\n'
printf '   \\033[0;32m%d PASS\\033[0m  \\033[0;31m%d FAIL\\033[0m  %d TOTAL\\n\\n' \\
    "\$PASS" "\$FAIL" "\$TOTAL"
[[ \$FAIL -eq 0 ]] && exit 0 || exit 1`
  },

  /* ── 10. install.sh ───────────────────────────────────────────────────── */
  {
    id: 'install',
    name: 'install.sh',
    path: 'install.sh',
    description: 'One-command installer and uninstaller. Checks dependencies (setfacl, getfacl, groupadd, findmnt), verifies all source files exist, copies scripts to /usr/local/bin/secure-share/, installs config to /etc/secure-share/ (preserving existing edits), creates the secure-share-setup symlink. Supports --dry-run and --uninstall.',
    badges: ['bash', 'root'],
    code: `#!/usr/bin/env bash
# install.sh — Secure File Sharing Environment Installer  v1.0.0
# Usage: sudo bash install.sh [--dry-run] [--uninstall]
set -euo pipefail

INSTALL_DIR="/usr/local/bin/secure-share"
CONFIG_DIR="/etc/secure-share"
LOG_DIR="/var/log/secure-share"
BIN_LINK="/usr/local/bin/secure-share-setup"
SCRIPT_DIR="\$(cd "\$(dirname "\${BASH_SOURCE[0]}")" && pwd)"

[[ \$EUID -eq 0 ]] || { echo "[ERROR] Must be run as root (use: sudo)" >&2; exit 1; }

DRY=false
UNINSTALL=false

for arg in "\$@"; do
    case "\$arg" in
        --dry-run)   DRY=true       ;;
        --uninstall) UNINSTALL=true ;;
        --help|-h)
            printf 'Usage: sudo bash install.sh [--dry-run] [--uninstall]\\n'
            exit 0 ;;
    esac
done

ok()  { printf '  [\\033[0;32m OK \\033[0m] %s\\n' "\$*"; }
info(){ printf '  [\\033[0;36mINFO\\033[0m] %s\\n' "\$*"; }
err() { printf '  [\\033[0;31mERR \\033[0m] %s\\n' "\$*" >&2; }
run() { \$DRY && info "[DRY-RUN] \$*" || "\$@"; }

# ── Uninstall ─────────────────────────────────────────────────────────────────
if \$UNINSTALL; then
    info "Uninstalling Secure File Sharing Environment..."
    if [[ -L "\$BIN_LINK" ]] || \$DRY; then
        run rm -f "\$BIN_LINK"
        ok "Removed symlink: \${BIN_LINK}"
    fi
    if [[ -d "\$INSTALL_DIR" ]] || \$DRY; then
        run rm -rf "\$INSTALL_DIR"
        ok "Removed install dir: \${INSTALL_DIR}"
    fi
    info "Config preserved at \${CONFIG_DIR} — remove manually if desired:"
    info "  sudo rm -rf \${CONFIG_DIR}"
    info "Logs preserved at \${LOG_DIR} — remove manually if desired:"
    info "  sudo rm -rf \${LOG_DIR}"
    ok "Uninstall complete"
    exit 0
fi

# ── Dependency check ──────────────────────────────────────────────────────────
info "Checking system dependencies..."
MISSING=()
for cmd in setfacl getfacl groupadd useradd stat findmnt; do
    if command -v "\$cmd" &>/dev/null; then
        ok "Found: \${cmd}"
    else
        MISSING+=("\$cmd")
    fi
done
if [[ \${#MISSING[@]} -gt 0 ]]; then
    err "Missing commands: \${MISSING[*]}"
    err "Fix: dnf install acl shadow-utils util-linux   (RHEL / Rocky / CentOS)"
    err "Fix: apt install acl passwd util-linux          (Ubuntu / Debian)"
    exit 1
fi

# ── Source file check ─────────────────────────────────────────────────────────
info "Verifying source files..."
SOURCE_FILES=(
    secure_share_setup.sh
    config.conf
    modules/health_check.sh
    modules/setup_groups.sh
    modules/setup_dirs.sh
    modules/apply_acl.sh
    modules/audit_perms.sh
    modules/acl_backup.sh
    tests/test_access.sh
)
for f in "\${SOURCE_FILES[@]}"; do
    if [[ -f "\${SCRIPT_DIR}/\${f}" ]]; then
        ok "Found: \${f}"
    else
        err "Missing: \${SCRIPT_DIR}/\${f}"
        exit 1
    fi
done

# ── Install ───────────────────────────────────────────────────────────────────
info "Installing to \${INSTALL_DIR}..."
run mkdir -p "\${INSTALL_DIR}/modules" "\${INSTALL_DIR}/tests" "\${CONFIG_DIR}" "\${LOG_DIR}"

run cp "\${SCRIPT_DIR}/secure_share_setup.sh"  "\${INSTALL_DIR}/"
run cp "\${SCRIPT_DIR}/modules/"*.sh            "\${INSTALL_DIR}/modules/"
run cp "\${SCRIPT_DIR}/tests/test_access.sh"    "\${INSTALL_DIR}/tests/"

# Config: preserve existing admin edits — only install if not already present
if [[ ! -f "\${CONFIG_DIR}/config.conf" ]]; then
    run cp    "\${SCRIPT_DIR}/config.conf" "\${CONFIG_DIR}/config.conf"
    run chmod 640 "\${CONFIG_DIR}/config.conf"
    ok "Config installed: \${CONFIG_DIR}/config.conf"
else
    ok "Config already exists — preserved: \${CONFIG_DIR}/config.conf"
fi

run find "\${INSTALL_DIR}" -name "*.sh" -exec chmod 750 {} \\;
run chmod 750 "\${INSTALL_DIR}"
run chmod 700 "\${LOG_DIR}"
run ln -sf "\${INSTALL_DIR}/secure_share_setup.sh" "\$BIN_LINK"
ok "Installed:   \${INSTALL_DIR}"
ok "Config:      \${CONFIG_DIR}/config.conf — \\033[0;33mEDIT BEFORE RUNNING\\033[0m"
ok "Logs:        \${LOG_DIR}"
ok "Binary:      \${BIN_LINK}"

# ── Next steps ────────────────────────────────────────────────────────────────
printf '\\n  \\033[0;32mInstallation complete.\\033[0m Next steps:\\n'
printf '    1. Edit config:  sudo nano %s\\n'     "\${CONFIG_DIR}/config.conf"
printf '    2. Dry run:      sudo %s --dry-run --verbose\\n' "\$BIN_LINK"
printf '    3. Run setup:    sudo %s\\n'           "\$BIN_LINK"
printf '    4. Run tests:    sudo bash %s/tests/test_access.sh\\n\\n' "\$INSTALL_DIR"`
  }
];
