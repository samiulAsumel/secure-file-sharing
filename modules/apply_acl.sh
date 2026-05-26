#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# apply_acl.sh — Apply setfacl rules + default ACLs  v1.0.0
#
# Key setfacl flags used here:
#   -m  u:<user>:<perms>   →  Modify/add a named user ACL entry
#   -m  g:<group>:<perms>  →  Modify/add a named group ACL entry
#   -m  o::<perms>         →  Modify the "other" ACL entry
#   -d  (combined with -m) →  Set a DEFAULT ACL — inherited by new files
#   -R                     →  Apply recursively to existing files
#   -x  u:<user>           →  Remove a specific ACL entry
#   -b  <path>             →  Remove ALL ACLs from a path
#
# Default ACLs (-d flag):
#   When set on a directory, any new file or subdirectory created inside
#   automatically receives a copy of the default ACL as its access ACL.
#   This is the key mechanism for "self-maintaining" group permissions —
#   no need to run setfacl again when new files are added.
#
# ACL mask:
#   The effective mask (mask::rwx) is automatically recalculated by setfacl.
#   It acts as an upper bound on permissions for named users, groups, and
#   the owning group. Do NOT manually restrict it unless you need to.
#
# Requires: acl package (dnf install acl)
# ═══════════════════════════════════════════════════════════════════════════
set -euo pipefail

# Helper: apply one setfacl rule and log result
_acl() {
    local path="$1"; shift
    local desc="$1"; shift
    # remaining args are passed to setfacl
    dry setfacl "$@" "$path"
    $VERBOSE && log OK "ACL" "  setfacl $* ${path}  → ${desc}"
}

module_apply_acl() {
    log INFO "ACL" "Applying Access Control Lists to shared directories"

    command -v setfacl &>/dev/null || {
        log ERROR "ACL" "setfacl not found — install with: dnf install acl"
        return 1
    }

    # ── dev_team/ ──────────────────────────────────────────────────────────
    # Policy: dev_team = full RWX | managers = read-only | devops = admin | others = denied
    local dev="${SHARE_BASE}/dev_team"
    log INFO "ACL" "Configuring ${dev}"

    # Access ACLs (applied immediately to the directory itself)
    _acl "$dev" "dev_team: full access"     -m "g:dev_team:rwx"
    _acl "$dev" "managers: read-only"       -m "g:managers:r-x"
    _acl "$dev" "devops: admin"             -m "g:devops:rwx"
    _acl "$dev" "others: no access"         -m "o::---"

    # Default ACLs (-d) — inherited by ALL new files and subdirs created here
    _acl "$dev" "default: dev_team rwx"     -d -m "g:dev_team:rwx"
    _acl "$dev" "default: managers r-x"     -d -m "g:managers:r-x"
    _acl "$dev" "default: devops rwx"       -d -m "g:devops:rwx"
    _acl "$dev" "default: owner rwx"        -d -m "u::rwx"
    _acl "$dev" "default: others ---"       -d -m "o::---"

    log OK "ACL" "dev_team/: dev_team=rwx | managers=r-x | devops=rwx | others=---"

    # ── finance/ ───────────────────────────────────────────────────────────
    # Policy: finance = full RWX | managers = read-only | devops = admin | others = denied
    local fin="${SHARE_BASE}/finance"
    log INFO "ACL" "Configuring ${fin}"

    _acl "$fin" "finance: full access"      -m "g:finance:rwx"
    _acl "$fin" "managers: read-only"       -m "g:managers:r-x"
    _acl "$fin" "devops: admin"             -m "g:devops:rwx"
    _acl "$fin" "others: no access"         -m "o::---"

    _acl "$fin" "default: finance rwx"      -d -m "g:finance:rwx"
    _acl "$fin" "default: managers r-x"     -d -m "g:managers:r-x"
    _acl "$fin" "default: devops rwx"       -d -m "g:devops:rwx"
    _acl "$fin" "default: owner rwx"        -d -m "u::rwx"
    _acl "$fin" "default: others ---"       -d -m "o::---"

    log OK "ACL" "finance/: finance=rwx | managers=r-x | devops=rwx | others=---"

    # ── reports/ ───────────────────────────────────────────────────────────
    # Policy: managers = full RWX | devops = admin | finance = read-only | dev_team = denied
    local rep="${SHARE_BASE}/reports"
    log INFO "ACL" "Configuring ${rep}"

    _acl "$rep" "managers: full access"     -m "g:managers:rwx"
    _acl "$rep" "devops: admin"             -m "g:devops:rwx"
    _acl "$rep" "finance: read-only"        -m "g:finance:r-x"
    _acl "$rep" "dev_team: denied"          -m "g:dev_team:---"
    _acl "$rep" "others: no access"         -m "o::---"

    _acl "$rep" "default: managers rwx"     -d -m "g:managers:rwx"
    _acl "$rep" "default: devops rwx"       -d -m "g:devops:rwx"
    _acl "$rep" "default: finance r-x"      -d -m "g:finance:r-x"
    _acl "$rep" "default: dev_team ---"     -d -m "g:dev_team:---"
    _acl "$rep" "default: owner rwx"        -d -m "u::rwx"
    _acl "$rep" "default: others ---"       -d -m "o::---"

    log OK "ACL" "reports/: managers=rwx | devops=rwx | finance=r-x | dev_team=--- | others=---"

    # ── public/ ────────────────────────────────────────────────────────────
    # Policy: devops = full RWX | all teams = read-only | readonly_users = read-only
    local pub="${SHARE_BASE}/public"
    log INFO "ACL" "Configuring ${pub}"

    _acl "$pub" "devops: admin"              -m "g:devops:rwx"
    _acl "$pub" "dev_team: read-only"        -m "g:dev_team:r-x"
    _acl "$pub" "finance: read-only"         -m "g:finance:r-x"
    _acl "$pub" "managers: read-only"        -m "g:managers:r-x"
    _acl "$pub" "readonly_users: read-only"  -m "g:readonly_users:r-x"
    # public dir keeps 'other' accessible (world-readable)

    _acl "$pub" "default: devops rwx"        -d -m "g:devops:rwx"
    _acl "$pub" "default: all groups r-x"    -d -m "g:dev_team:r-x"
    _acl "$pub" "default: owner rwx"         -d -m "u::rwx"

    log OK "ACL" "public/: devops=rwx | all-teams=r-x | readonly_users=r-x"

    # ── temp/ ──────────────────────────────────────────────────────────────
    # Policy: world-writable + sticky bit already set by setup_dirs
    # Default ACLs ensure new files are accessible by all (open temp space)
    local tmp="${SHARE_BASE}/temp"
    log INFO "ACL" "Configuring ${tmp}"

    _acl "$tmp" "devops: admin"              -m "g:devops:rwx"
    # Default ACLs for temp: everyone can read/write new files
    _acl "$tmp" "default: owner rwx"         -d -m "u::rwx"
    _acl "$tmp" "default: group rwx"         -d -m "g::rwx"
    _acl "$tmp" "default: other rwx"         -d -m "o::rwx"

    log OK "ACL" "temp/: sticky+open-write | devops=rwx | default=rwx all"

    log OK "ACL" "All ACL rules applied — default ACLs active for new file inheritance"

    # ── Print getfacl summary (verbose mode) ──────────────────────────────
    if $VERBOSE && ! $DRY_RUN; then
        echo ""
        echo "── getfacl Summary ──────────────────────────────────────"
        for dir_name in $SHARE_DIR_NAMES; do
            echo ""; echo "--- ${SHARE_BASE}/${dir_name} ---"
            getfacl "${SHARE_BASE}/${dir_name}" 2>/dev/null || true
        done
        echo ""
    fi
}
