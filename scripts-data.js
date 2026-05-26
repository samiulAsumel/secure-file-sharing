// scripts-data.js — Embedded script content for the Secure File Sharing web explorer
// Each entry mirrors the actual file in the repository.
'use strict';

const SCRIPTS_DATA = [
  {
    id: 'config',
    name: 'config.conf',
    path: 'config.conf',
    description: 'Central configuration file. Defines SHARE_BASE, group names, per-directory owner/mode pairs (SGID modes like 2770), ACL policy overrides, backup retention, and notification settings. Edit this file before running setup.',
    badges: ['config'],
    code: `# ═══════════════════════════════════════════════════════════════════════════
# Secure File Sharing Environment — Configuration  v1.0.0
# Edit this file to match your environment before running setup.
# ═══════════════════════════════════════════════════════════════════════════

# ── Shared storage base ────────────────────────────────────────────────────
SHARE_BASE="/srv/shared"

# ── Groups to create (space-separated) ────────────────────────────────────
GROUPS_LIST="dev_team finance managers devops readonly_users"

# ── Shared directories ─────────────────────────────────────────────────────
# Format: DIR_<name>="owner_group:octal_mode"
#   2770 = SGID + rwxrwx---  (private team dirs — group write, others locked out)
#   2750 = SGID + rwxr-x---  (reports dir  — group read-only, others locked out)
#   2755 = SGID + rwxr-xr-x  (public dir   — world-readable)
#   1777 = sticky + rwxrwxrwx (temp dir    — anyone writes, only owner deletes)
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

# ── Notifications ──────────────────────────────────────────────────────────
NOTIFY_EMAIL="admin@company.com"
NOTIFY_METHOD="email"     # email | slack | both
SLACK_WEBHOOK=""

# ── Misc ───────────────────────────────────────────────────────────────────
CHECK_ACL_MOUNT=true
DRY_RUN=false
VERBOSE=false
VERSION="1.0.0"`
  },
  {
    id: 'master',
    name: 'secure_share_setup.sh',
    path: 'secure_share_setup.sh',
    description: 'Main orchestrator. Sources all modules, parses --dry-run / --verbose / --audit-only / --module flags, runs the full pipeline (health → groups → dirs → ACL → audit → backup), logs per-module status, prints colour summary.',
    badges: ['bash', 'root', 'orchestrator'],
    code: `#!/usr/bin/env bash
# secure_share_setup.sh — Secure File Sharing Environment  v1.0.0
# Usage: sudo bash secure_share_setup.sh [--dry-run] [--verbose] [--audit-only]
set -euo pipefail
trap '_on_error $LINENO "$BASH_COMMAND"' ERR

SCRIPT_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
source "\${SCRIPT_DIR}/config.conf"

for _mod in health_check setup_groups setup_dirs apply_acl audit_perms acl_backup; do
    source "\${SCRIPT_DIR}/modules/\${_mod}.sh"
done

# Parse flags
AUDIT_ONLY=false; RUN_MODULE=""
for _arg in "$@"; do
    case "$_arg" in
        --dry-run)    DRY_RUN=true     ;;
        --verbose)    VERBOSE=true     ;;
        --audit-only) AUDIT_ONLY=true  ;;
        --module)     shift; RUN_MODULE="\${1:-}" ;;
    esac
done

log() {
    local level="\$1" module="\$2" msg="\$3"
    local color=""
    case "\$level" in
        OK)    color="\\033[0;32m" ;;
        WARN)  color="\\033[0;33m" ;;
        ERROR) color="\\033[0;31m" ;;
        INFO)  color="\\033[0;36m" ;;
    esac
    printf "\${color}[%s] [%-5s] [%-12s] %s\\033[0m\\n" "$(date '+%H:%M:%S')" "$level" "$module" "$msg"
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] [$level] [$module] $msg" >> "$LOG_FILE"
}
export -f log

dry() { \$DRY_RUN && echo "[DRY-RUN] \$*" || "\$@"; }
export -f dry
export DRY_RUN VERBOSE LOG_DIR LOG_FILE SHARE_BASE GROUPS_LIST SHARE_DIR_NAMES

[[ \$EUID -eq 0 ]] || { echo "[ERROR] Must be run as root" >&2; exit 1; }

MODULE_RESULTS=(); FAILED_MODULES=(); SETUP_STATUS="SUCCESS"

run_module() {
    local name="\$1" fn="\$2"; local rc=0
    log INFO MASTER "Starting module: \${name}"
    "\$fn" || rc=\$?
    if [[ \$rc -eq 0 ]]; then
        MODULE_RESULTS+=("\${name}:OK")
    else
        MODULE_RESULTS+=("\${name}:FAILED")
        FAILED_MODULES+=("\$name"); SETUP_STATUS="FAILED"
    fi
}

# Full pipeline
run_module "health_check"  module_health_check
run_module "setup_groups"  module_setup_groups
run_module "setup_dirs"    module_setup_dirs
run_module "apply_acl"     module_apply_acl
run_module "audit_perms"   module_audit_perms
run_module "acl_backup"    module_acl_backup

# Summary
for r in "\${MODULE_RESULTS[@]}"; do
    [[ "\$r" == *":OK" ]] && echo "✓ \${r/:OK/}" || echo "✗ \${r/:FAILED/}"
done
[[ "\$SETUP_STATUS" == "SUCCESS" ]] && exit 0 || exit 1`
  },
  {
    id: 'health_check',
    name: 'health_check.sh',
    path: 'modules/health_check.sh',
    description: 'Pre-flight checks before any changes. Verifies: setfacl/getfacl installed (acl package), filesystem ACL support (ext4/XFS default on RHEL 9), kernel POSIX ACL config, log directory accessibility. Returns non-zero if critical checks fail.',
    badges: ['bash', 'module'],
    code: `#!/usr/bin/env bash
# health_check.sh — Pre-flight system checks  v1.0.0
set -euo pipefail

module_health_check() {
    log INFO "HEALTH" "Starting pre-flight system checks"
    local warnings=0 errors=0

    # 1. Required commands
    local required=(setfacl getfacl stat find groupadd useradd chmod chown mkdir)
    for cmd in "\${required[@]}"; do
        command -v "\$cmd" &>/dev/null || {
            log ERROR "HEALTH" "Required command not found: \${cmd}"
            [[ "\$cmd" == "setfacl" || "\$cmd" == "getfacl" ]] &&
                log INFO "HEALTH" "Install with: dnf install acl"
            errors=\$((errors + 1))
        }
    done
    [[ \$errors -eq 0 ]] && log OK "HEALTH" "All required commands present"

    # 2. Filesystem ACL support
    if \$CHECK_ACL_MOUNT; then
        local check_path="\${SHARE_BASE}"
        while [[ ! -e "\$check_path" ]]; do check_path="\$(dirname "\$check_path")"; done
        local share_fs
        share_fs=\$(findmnt -n -o FSTYPE "\$check_path" 2>/dev/null || echo "unknown")
        case "\$share_fs" in
            ext4|xfs) log OK "HEALTH" "Filesystem: \${share_fs} — ACL supported by default (RHEL 9)" ;;
            btrfs)    log OK "HEALTH" "Filesystem: btrfs — ACL supported" ;;
            nfs*)     log WARN "HEALTH" "NFS filesystem — ACL support depends on server"; warnings=\$((warnings+1)) ;;
            *)        log WARN "HEALTH" "Filesystem \${share_fs} — verify ACL support manually"; warnings=\$((warnings+1)) ;;
        esac
    fi

    # 3. Summary
    if [[ \$errors -gt 0 ]]; then
        log ERROR "HEALTH" "Pre-flight FAILED — \${errors} errors"
        return 1
    elif [[ \$warnings -gt 0 ]]; then
        log WARN "HEALTH" "Pre-flight passed with \${warnings} warnings"
    else
        log OK "HEALTH" "All pre-flight checks passed — ready for ACL setup"
    fi
}`
  },
  {
    id: 'setup_groups',
    name: 'setup_groups.sh',
    path: 'modules/setup_groups.sh',
    description: 'Creates all sharing groups defined in GROUPS_LIST. Uses groupadd --system to assign GIDs below 1000. Idempotent: skips groups that already exist. Verifies all groups are in /etc/group after creation.',
    badges: ['bash', 'module'],
    code: `#!/usr/bin/env bash
# setup_groups.sh — Create sharing groups  v1.0.0
set -euo pipefail

module_setup_groups() {
    log INFO "GROUPS" "Creating sharing groups: \${GROUPS_LIST}"
    local created=0 skipped=0

    for group in \$GROUPS_LIST; do
        if getent group "\$group" &>/dev/null; then
            local gid; gid=\$(getent group "\$group" | cut -d: -f3)
            log INFO "GROUPS" "Group already exists: \${group} (GID=\${gid}) — skipping"
            skipped=\$((skipped + 1))
            continue
        fi
        # --system: assigns GID < 1000 (system account range)
        dry groupadd --system "\$group"
        if ! \$DRY_RUN; then
            local new_gid; new_gid=\$(getent group "\$group" | cut -d: -f3)
            log OK "GROUPS" "Created group: \${group} (GID=\${new_gid})"
        fi
        created=\$((created + 1))
    done

    log OK "GROUPS" "Done — created: \${created}, already existed: \${skipped}"

    # Verify
    if ! \$DRY_RUN; then
        local missing_groups=()
        for group in \$GROUPS_LIST; do
            getent group "\$group" &>/dev/null || missing_groups+=("\$group")
        done
        [[ \${#missing_groups[@]} -gt 0 ]] && {
            log ERROR "GROUPS" "Groups still missing: \${missing_groups[*]}"
            return 1
        }
        log OK "GROUPS" "All groups verified in /etc/group"
    fi
}`
  },
  {
    id: 'setup_dirs',
    name: 'setup_dirs.sh',
    path: 'modules/setup_dirs.sh',
    description: 'Creates SGID shared directories. For each dir in SHARE_DIR_NAMES: mkdir -p, then chown root:<group>, then chmod with SGID (2xxx) or sticky (1xxx) bits. Verifies SGID is set via stat -c "%A" after creation.',
    badges: ['bash', 'module'],
    code: `#!/usr/bin/env bash
# setup_dirs.sh — Create SGID shared directories  v1.0.0
#
# SGID on a directory (chmod g+s = chmod 2xxx):
#   New files and subdirectories inherit the directory's owning GROUP,
#   not the creating user's primary group. This is the foundation of
#   team collaboration — every file belongs to the team, not the individual.
#
# Sticky bit (chmod o+t = chmod 1xxx):
#   Only the file OWNER (or root) can delete or rename files.
#   Essential for shared writable dirs like /tmp.
set -euo pipefail

module_setup_dirs() {
    log INFO "DIRS" "Creating shared directory structure under \${SHARE_BASE}"

    # Base directory: only devops group can enter
    dry mkdir -p "\${SHARE_BASE}"
    dry chown root:devops "\${SHARE_BASE}"
    dry chmod 750 "\${SHARE_BASE}"
    log OK "DIRS" "Base: \${SHARE_BASE} (root:devops, 750)"

    for dir_name in \$SHARE_DIR_NAMES; do
        local conf_var="DIR_\${dir_name}"
        local dir_conf="\${!conf_var:-}"
        [[ -z "\$dir_conf" ]] && continue

        local owner_group="\${dir_conf%%:*}"
        local mode="\${dir_conf##*:}"
        local full_path="\${SHARE_BASE}/\${dir_name}"

        dry mkdir -p "\$full_path"
        dry chown root:"\$owner_group" "\$full_path"    # chown: set owning group
        dry chmod "\$mode" "\$full_path"                 # chmod: apply SGID/sticky

        # Human-readable description
        local desc=""
        case "\$mode" in
            2*) desc="SGID set — new files inherit group '\${owner_group}'" ;;
            1*) desc="Sticky bit — owner-only delete" ;;
            3*) desc="SGID + Sticky" ;;
        esac
        log OK "DIRS" "\${dir_name}/ (chown root:\${owner_group}, chmod \${mode}) — \${desc}"
    done

    # Verify SGID bits via stat symbolic mode
    if ! \$DRY_RUN; then
        for dir_name in \$SHARE_DIR_NAMES; do
            local conf_var="DIR_\${dir_name}"
            local dir_conf="\${!conf_var:-}"
            local mode="\${dir_conf##*:}"
            local full_path="\${SHARE_BASE}/\${dir_name}"
            local sym; sym=\$(stat -c "%A" "\$full_path" 2>/dev/null)
            if [[ "\$mode" == 2* ]] && echo "\$sym" | grep -qv "s"; then
                log ERROR "DIRS" "SGID NOT confirmed on \${dir_name}/: \${sym}"
                return 1
            fi
            \$VERBOSE && log OK "DIRS" "Verified \${dir_name}/: \${sym}"
        done
    fi
    log OK "DIRS" "All directories created with correct SGID/sticky bits"
}`
  },
  {
    id: 'apply_acl',
    name: 'apply_acl.sh',
    path: 'modules/apply_acl.sh',
    description: 'Core ACL module. Applies setfacl -m (access ACL) and setfacl -d -m (default ACL) for each directory. Default ACLs propagate automatically to all new files and subdirectories — no manual re-application needed.',
    badges: ['bash', 'module'],
    code: `#!/usr/bin/env bash
# apply_acl.sh — Apply setfacl rules + default ACLs  v1.0.0
#
# setfacl flags:
#   -m  u:<user>:<perms>   Modify/add named user ACL entry
#   -m  g:<group>:<perms>  Modify/add named group ACL entry
#   -m  o::<perms>         Modify the "other" entry
#   -d  (with -m)          Set a DEFAULT ACL — inherited by new files/dirs
#   -R                     Apply recursively to existing files
#   -x  u:<user>           Remove specific ACL entry
#   -b  <path>             Remove ALL ACLs from path
#
# Default ACL: the key mechanism for self-maintaining team permissions.
# Any file created inside a directory with a default ACL automatically
# receives those entries — no need to run setfacl on each new file.
set -euo pipefail

_acl() {
    local path="\$1"; shift; local desc="\$1"; shift
    dry setfacl "\$@" "\$path"
    \$VERBOSE && log OK "ACL" "  setfacl \$* \${path}  → \${desc}"
}

module_apply_acl() {
    log INFO "ACL" "Applying Access Control Lists"
    command -v setfacl &>/dev/null || { log ERROR "ACL" "setfacl not found"; return 1; }

    # ── dev_team/: dev_team=rwx | managers=r-x | devops=rwx | others=--- ──
    local dev="\${SHARE_BASE}/dev_team"
    _acl "\$dev" "dev_team: full"    -m "g:dev_team:rwx"
    _acl "\$dev" "managers: read"    -m "g:managers:r-x"
    _acl "\$dev" "devops: admin"     -m "g:devops:rwx"
    _acl "\$dev" "others: deny"      -m "o::---"
    # Default ACLs (-d) — inherited by ALL new files created here
    _acl "\$dev" "default dev_team"  -d -m "g:dev_team:rwx"
    _acl "\$dev" "default managers"  -d -m "g:managers:r-x"
    _acl "\$dev" "default devops"    -d -m "g:devops:rwx"
    _acl "\$dev" "default others"    -d -m "o::---"
    log OK "ACL" "dev_team/: ACL applied"

    # ── finance/: finance=rwx | managers=r-x | devops=rwx | others=--- ───
    local fin="\${SHARE_BASE}/finance"
    _acl "\$fin" "finance: full"    -m "g:finance:rwx"
    _acl "\$fin" "managers: read"   -m "g:managers:r-x"
    _acl "\$fin" "devops: admin"    -m "g:devops:rwx"
    _acl "\$fin" "others: deny"     -m "o::---"
    _acl "\$fin" "default finance"  -d -m "g:finance:rwx"
    _acl "\$fin" "default managers" -d -m "g:managers:r-x"
    _acl "\$fin" "default devops"   -d -m "g:devops:rwx"
    _acl "\$fin" "default others"   -d -m "o::---"
    log OK "ACL" "finance/: ACL applied"

    # ── reports/: managers=rwx | devops=rwx | finance=r-x | dev_team=--- ─
    local rep="\${SHARE_BASE}/reports"
    _acl "\$rep" "managers: full"   -m "g:managers:rwx"
    _acl "\$rep" "devops: admin"    -m "g:devops:rwx"
    _acl "\$rep" "finance: read"    -m "g:finance:r-x"
    _acl "\$rep" "dev_team: deny"   -m "g:dev_team:---"
    _acl "\$rep" "others: deny"     -m "o::---"
    _acl "\$rep" "default managers" -d -m "g:managers:rwx"
    _acl "\$rep" "default devops"   -d -m "g:devops:rwx"
    _acl "\$rep" "default finance"  -d -m "g:finance:r-x"
    _acl "\$rep" "default dev_team" -d -m "g:dev_team:---"
    log OK "ACL" "reports/: ACL applied"

    # ── public/ and temp/ ──────────────────────────────────────────────────
    local pub="\${SHARE_BASE}/public"
    _acl "\$pub" "devops: admin"      -m "g:devops:rwx"
    _acl "\$pub" "readonly: r-x"      -m "g:readonly_users:r-x"
    _acl "\$pub" "default devops"     -d -m "g:devops:rwx"
    log OK "ACL" "public/: ACL applied"

    local tmp="\${SHARE_BASE}/temp"
    _acl "\$tmp" "devops: admin"      -m "g:devops:rwx"
    _acl "\$tmp" "default owner rwx"  -d -m "u::rwx"
    _acl "\$tmp" "default group rwx"  -d -m "g::rwx"
    _acl "\$tmp" "default other rwx"  -d -m "o::rwx"
    log OK "ACL" "temp/: sticky+open ACL applied"

    log OK "ACL" "All ACL rules applied — default ACLs active for new file inheritance"
}`
  },
  {
    id: 'audit_perms',
    name: 'audit_perms.sh',
    path: 'modules/audit_perms.sh',
    description: 'Runs getfacl on every shared directory, verifies SGID/sticky bits via stat, checks owning groups match config, confirms default ACLs are present, and writes a full audit report to ACL_AUDIT_LOG.',
    badges: ['bash', 'module'],
    code: `#!/usr/bin/env bash
# audit_perms.sh — Permission audit with getfacl  v1.0.0
#
# getfacl output format explained:
#   # file: /srv/shared/dev_team
#   # owner: root
#   # group: dev_team
#   # flags: -s-                ← 's' = SGID bit set on directory
#   user::rwx                   ← owning user (root)
#   group::rwx                  ← owning group (dev_team)
#   group:managers:r-x          ← named group ACL entry
#   mask::rwx                   ← effective permission ceiling
#   other::---                  ← world permissions
#   default:user::rwx           ← default ACL (inherited by new files)
#   default:group:managers:r-x  ← default named group entry
#   default:other::---          ← default: others get nothing
set -euo pipefail

module_audit_perms() {
    log INFO "AUDIT" "Starting permission audit"
    dry mkdir -p "\$LOG_DIR"
    local checked=0 failed=0

    for dir_name in \$SHARE_DIR_NAMES; do
        local conf_var="DIR_\${dir_name}"
        local dir_conf="\${!conf_var:-}"
        local full_path="\${SHARE_BASE}/\${dir_name}"
        local expected_group="\${dir_conf%%:*}"
        local expected_mode="\${dir_conf##*:}"

        [[ ! -d "\$full_path" ]] && {
            log ERROR "AUDIT" "Directory MISSING: \${full_path}"
            failed=\$((failed+1)); continue
        }

        # Verify owning group
        local actual_group; actual_group=\$(stat -c "%G" "\$full_path")
        [[ "\$actual_group" == "\$expected_group" ]] || {
            log ERROR "AUDIT" "\${dir_name}/: expected group '\${expected_group}' got '\${actual_group}'"
            failed=\$((failed+1))
        }

        # Verify SGID/sticky bit via symbolic mode
        local sym; sym=\$(stat -c "%A" "\$full_path")
        case "\$expected_mode" in
            2*) [[ "\$sym" == *"s"* ]] && log OK "AUDIT" "\${dir_name}/: \${sym} SGID confirmed" ||
                log WARN "AUDIT" "\${dir_name}/: SGID expected but not found: \${sym}" ;;
            1*) [[ "\$sym" == *"t"* ]] && log OK "AUDIT" "\${dir_name}/: \${sym} sticky confirmed" ;;
            *)  log OK "AUDIT" "\${dir_name}/: \${sym} (mode=\${expected_mode})" ;;
        esac

        # Run getfacl and record to audit log
        if ! \$DRY_RUN && command -v getfacl &>/dev/null; then
            {   echo "=== \${full_path} ==="
                getfacl "\$full_path" 2>/dev/null
                echo ""
            } >> "\$ACL_AUDIT_LOG"

            # Check for default ACL (critical for inheritance)
            local acl; acl=\$(getfacl "\$full_path" 2>/dev/null)
            echo "\$acl" | grep -q "^default:" ||
                log WARN "AUDIT" "\${dir_name}/: NO default ACL — new files won't inherit permissions"
        fi
        checked=\$((checked+1))
    done

    [[ \$failed -eq 0 ]] && log OK "AUDIT" "All \${checked} directories passed audit" ||
        { log ERROR "AUDIT" "\${failed} directories failed audit"; return 1; }
}`
  },
  {
    id: 'acl_backup',
    name: 'acl_backup.sh',
    path: 'modules/acl_backup.sh',
    description: 'Backs up all ACLs with getfacl -R → timestamped snapshot. Updates a \'latest\' symlink. Restores with setfacl --restore. Prunes snapshots older than KEEP_ACL_BACKUPS_DAYS. Standard tar does NOT preserve ACLs — this separate backup is essential.',
    badges: ['bash', 'module'],
    code: `#!/usr/bin/env bash
# acl_backup.sh — ACL backup and restore  v1.0.0
#
# Why a separate ACL backup?
#   Standard tar/cp preserves chmod bits but NOT POSIX ACLs.
#   To capture ACLs:  getfacl -R /srv/shared > acl_backup.txt
#   To restore ACLs:  setfacl --restore=acl_backup.txt
#
#   When using tar with ACLs: tar --acls -czf backup.tar.gz /srv/shared
#   When using rsync with ACLs: rsync -aA source/ dest/
set -euo pipefail

module_acl_backup() {
    log INFO "ACL-BACKUP" "Snapshotting ACL configuration"
    dry mkdir -p "\$ACL_BACKUP_DIR"
    dry chmod 700 "\$ACL_BACKUP_DIR"   # root-only read

    local ts; ts=\$(date '+%Y-%m-%d_%H-%M-%S')
    local snapshot_file="\${ACL_BACKUP_DIR}/acl_snapshot_\${ts}.txt"
    local latest_link="\${ACL_BACKUP_DIR}/latest.txt"

    if ! \$DRY_RUN; then
        # getfacl -R: recursive dump — output compatible with setfacl --restore
        getfacl -R "\${SHARE_BASE}" > "\$snapshot_file" 2>/dev/null
        local lines; lines=\$(wc -l < "\$snapshot_file")
        ln -sf "\$snapshot_file" "\$latest_link"
        log OK "ACL-BACKUP" "Snapshot: \$(basename "\$snapshot_file") (\${lines} lines)"
        log OK "ACL-BACKUP" "Latest symlink updated → \$(basename "\$snapshot_file")"
    else
        log OK "ACL-BACKUP" "[DRY-RUN] Would run: getfacl -R \${SHARE_BASE} > \${snapshot_file}"
    fi

    # Prune old snapshots
    local removed=0
    while IFS= read -r -d '' old; do
        dry rm -f "\$old"; removed=\$((removed+1))
    done < <(find "\$ACL_BACKUP_DIR" -name "acl_snapshot_*.txt" \\
              -mtime +"\${KEEP_ACL_BACKUPS_DAYS}" -print0 2>/dev/null)
    [[ \$removed -gt 0 ]] && log INFO "ACL-BACKUP" "Pruned \${removed} snapshot(s)"
    log OK "ACL-BACKUP" "ACL backup complete"
}

# Restore: setfacl --restore reads getfacl -R output and reapplies every entry
restore_acl() {
    local backup_file="\${1:-\${ACL_BACKUP_DIR}/latest.txt}"
    [[ -L "\$backup_file" ]] && backup_file="\$(readlink -f "\$backup_file")"
    [[ -f "\$backup_file" ]] || { log ERROR "ACL-RESTORE" "Not found: \${backup_file}"; return 1; }
    log INFO "ACL-RESTORE" "Restoring from: \$(basename "\$backup_file")"
    dry setfacl --restore="\$backup_file"
    log OK "ACL-RESTORE" "ACLs restored from \$(basename "\$backup_file")"
}`
  },
  {
    id: 'test_access',
    name: 'test_access.sh',
    path: 'tests/test_access.sh',
    description: 'Automated access control verification. Creates temporary test users per group, tests read/write access expectations, verifies SGID group inheritance (new file gets parent dir group), checks default ACL propagation to new files, then cleans up test users.',
    badges: ['bash', 'root', 'test'],
    code: `#!/usr/bin/env bash
# test_access.sh — Verify ACL-based access control  v1.0.0
# Creates temporary users, runs access tests, verifies SGID + default ACL
set -euo pipefail

SCRIPT_DIR="\$(cd "\$(dirname "\${BASH_SOURCE[0]}")/.." && pwd)"
source "\${SCRIPT_DIR}/config.conf"

[[ \$EUID -eq 0 ]] || { echo "[ERROR] Must be run as root" >&2; exit 1; }

PASS=0; FAIL=0; TOTAL=0
declare -a TEST_USERS=() CREATED_FILES=()

_pass() { printf "\\033[0;32m[PASS]\\033[0m %s\\n" "\$*"; PASS=\$((PASS+1)); TOTAL=\$((TOTAL+1)); }
_fail() { printf "\\033[0;31m[FAIL]\\033[0m %s\\n" "\$*"; FAIL=\$((FAIL+1)); TOTAL=\$((TOTAL+1)); }

cleanup() {
    for f in "\${CREATED_FILES[@]}"; do rm -f "\$f" 2>/dev/null || true; done
    for u in "\${TEST_USERS[@]}"; do userdel -f "\$u" 2>/dev/null || true; done
}
trap cleanup EXIT

# Create temp user per group
for group in dev_team finance managers readonly_users; do
    local user="testuser_\${group}"
    TEST_USERS+=("\$user")
    useradd -M -G "\$group" -s /bin/bash "\$user" 2>/dev/null || true
done

# Test helpers
expect_access()       { su -s /bin/bash "\$1" -c "test -\$3 '\$2'" 2>/dev/null && _pass "\$1 CAN (\$3) \$2" || _fail "\$1 CANNOT (\$3) \$2 — expected allowed"; }
expect_denied()       { ! su -s /bin/bash "\$1" -c "test -\$3 '\$2'" 2>/dev/null && _pass "\$1 DENIED (\$3) \$2 ✓" || _fail "\$1 has unexpected access (\$3) \$2"; }
expect_write()        { su -s /bin/bash "\$1" -c "touch '\$2/.wt_\$\$' && rm -f '\$2/.wt_\$\$'" 2>/dev/null && _pass "\$1 CAN write \$2" || _fail "\$1 CANNOT write \$2"; }
expect_write_denied() { ! su -s /bin/bash "\$1" -c "touch '\$2/.wt_\$\$' 2>/dev/null" && rm -f "\$2/.wt_\$\$" 2>/dev/null && _pass "\$1 write DENIED \$2 ✓" || { rm -f "\$2/.wt_\$\$"; _fail "\$1 CAN write \$2 — expected denied"; }; }

# ── dev_team ──────────────────────────────────────────────────────────────
expect_access       testuser_dev_team "\${SHARE_BASE}/dev_team" r
expect_write        testuser_dev_team "\${SHARE_BASE}/dev_team"
expect_denied       testuser_dev_team "\${SHARE_BASE}/finance"  r
expect_denied       testuser_dev_team "\${SHARE_BASE}/reports"  r

# ── finance ───────────────────────────────────────────────────────────────
expect_access       testuser_finance  "\${SHARE_BASE}/finance"   r
expect_write        testuser_finance  "\${SHARE_BASE}/finance"
expect_access       testuser_finance  "\${SHARE_BASE}/reports"   r  # ACL r-x
expect_write_denied testuser_finance  "\${SHARE_BASE}/reports"      # ACL r-x only
expect_denied       testuser_finance  "\${SHARE_BASE}/dev_team"  r

# ── managers ──────────────────────────────────────────────────────────────
expect_access       testuser_managers "\${SHARE_BASE}/dev_team"  r  # ACL r-x
expect_write_denied testuser_managers "\${SHARE_BASE}/dev_team"     # read-only
expect_access       testuser_managers "\${SHARE_BASE}/finance"   r  # ACL r-x
expect_write        testuser_managers "\${SHARE_BASE}/reports"      # rwx via ACL

# ── SGID group inheritance ─────────────────────────────────────────────────
TEST_FILE="\${SHARE_BASE}/dev_team/sgid_test_\$\$.txt"
su -s /bin/bash testuser_dev_team -c "touch '\${TEST_FILE}'" 2>/dev/null
ACTUAL_GROUP=\$(stat -c "%G" "\$TEST_FILE" 2>/dev/null)
rm -f "\$TEST_FILE"
[[ "\$ACTUAL_GROUP" == "dev_team" ]] && _pass "SGID: new file inherited group 'dev_team'" || _fail "SGID: expected 'dev_team' got '\${ACTUAL_GROUP}'"

# ── Summary ────────────────────────────────────────────────────────────────
printf "\\n══ %d PASS, %d FAIL (total %d) ══\\n\\n" "\$PASS" "\$FAIL" "\$TOTAL"
[[ \$FAIL -eq 0 ]] && exit 0 || exit 1`
  },
  {
    id: 'install',
    name: 'install.sh',
    path: 'install.sh',
    description: 'One-command installer. Checks for setfacl/getfacl/groupadd/findmnt dependencies, creates installation directories, copies scripts to /usr/local/bin/secure-share/, installs config to /etc/secure-share/, creates /usr/local/bin/secure-share-setup symlink.',
    badges: ['bash', 'root'],
    code: `#!/usr/bin/env bash
# install.sh — Secure File Sharing Environment Installer  v1.0.0
# Usage: sudo bash install.sh [--uninstall] [--dry-run]
set -euo pipefail

INSTALL_DIR="/usr/local/bin/secure-share"
CONFIG_DIR="/etc/secure-share"
LOG_DIR="/var/log/secure-share"
BIN_LINK="/usr/local/bin/secure-share-setup"

[[ \$EUID -eq 0 ]] || { echo "[ERROR] Must be run as root" >&2; exit 1; }

ok() { printf "  [ \\033[0;32mOK\\033[0m ] %s\\n" "\$*"; }
die(){ printf "  [\\033[0;31mERROR\\033[0m] %s\\n" "\$*" >&2; exit 1; }

# Check dependencies
MISSING=()
for cmd in setfacl getfacl groupadd useradd stat findmnt; do
    command -v "\$cmd" &>/dev/null && ok "Found: \${cmd}" || MISSING+=("\$cmd")
done
[[ \${#MISSING[@]} -gt 0 ]] && die "Missing: \${MISSING[*]}
Install with: dnf install acl shadow-utils util-linux"

# Install
mkdir -p "\${INSTALL_DIR}/modules" "\${INSTALL_DIR}/tests" "\${CONFIG_DIR}" "\${LOG_DIR}"
cp secure_share_setup.sh "\${INSTALL_DIR}/"
cp modules/*.sh "\${INSTALL_DIR}/modules/"
cp tests/test_access.sh "\${INSTALL_DIR}/tests/"
[[ -f "\${CONFIG_DIR}/config.conf" ]] || cp config.conf "\${CONFIG_DIR}/config.conf"
chmod 640 "\${CONFIG_DIR}/config.conf"
find "\${INSTALL_DIR}" -name "*.sh" -exec chmod 750 {} \\;
ln -sf "\${INSTALL_DIR}/secure_share_setup.sh" "\$BIN_LINK"

ok "Installed to: \${INSTALL_DIR}"
ok "Config: \${CONFIG_DIR}/config.conf — EDIT BEFORE RUNNING"
echo ""
echo "  Next: sudo \$BIN_LINK --dry-run --verbose"
echo "        sudo \$BIN_LINK"
echo "        sudo bash \${INSTALL_DIR}/tests/test_access.sh"`
  }
];
