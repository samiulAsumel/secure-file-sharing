#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# audit_perms.sh — Permission audit with getfacl  v1.0.0
#
# Audits all shared directories:
#   1. Verifies SGID/sticky bits are set (stat)
#   2. Verifies owning group matches config (stat)
#   3. Runs getfacl on each dir and writes to audit log
#   4. Checks that expected ACL entries exist
#
# getfacl output format:
#   # file: /srv/shared/dev_team
#   # owner: root
#   # group: dev_team
#   # flags: -s-               ← 's' = SGID bit set
#   user::rwx                  ← owning user (root)
#   group::rwx                 ← owning group (dev_team)
#   group:managers:r-x         ← named group ACL entry
#   mask::rwx                  ← effective permission ceiling
#   other::---                 ← world permissions
#   default:user::rwx          ← default ACL (inherited by new files)
#   default:group:dev_team:rwx
#   default:other::---
# ═══════════════════════════════════════════════════════════════════════════
set -euo pipefail

module_audit_perms() {
    log INFO "AUDIT" "Starting permission audit"

    dry mkdir -p "$LOG_DIR"
    local audit_ts; audit_ts=$(date '+%Y-%m-%d %H:%M:%S')

    # Write audit report header
    if ! $DRY_RUN; then
        {
            echo "# ═══════════════════════════════════════════════════════"
            echo "# Secure File Sharing — Permission Audit Report"
            echo "# Generated: ${audit_ts}"
            echo "# Host: $(hostname -f 2>/dev/null || hostname)"
            echo "# Base: ${SHARE_BASE}"
            echo "# ═══════════════════════════════════════════════════════"
            echo ""
        } > "$ACL_AUDIT_LOG"
    fi

    local checked=0 failed=0

    for dir_name in $SHARE_DIR_NAMES; do
        local conf_var="DIR_${dir_name}"
        local dir_conf="${!conf_var:-}"
        local full_path="${SHARE_BASE}/${dir_name}"

        # ── Directory existence ──────────────────────────────────────
        if [[ ! -d "$full_path" ]]; then
            log ERROR "AUDIT" "Directory MISSING: ${full_path}"
            failed=$((failed + 1))
            continue
        fi

        # ── Parse expected config ────────────────────────────────────
        local expected_group="${dir_conf%%:*}"
        local expected_mode="${dir_conf##*:}"

        # ── Verify owning group ──────────────────────────────────────
        local actual_group; actual_group=$(stat -c "%G" "$full_path" 2>/dev/null || echo "?")
        if [[ "$actual_group" == "$expected_group" ]]; then
            $VERBOSE && log OK "AUDIT" "${dir_name}/: owning group = ${actual_group} ✓"
        else
            log ERROR "AUDIT" "${dir_name}/: expected group '${expected_group}' but got '${actual_group}'"
            failed=$((failed + 1))
        fi

        # ── Verify mode (numeric) ────────────────────────────────────
        local actual_mode; actual_mode=$(stat -c "%a" "$full_path" 2>/dev/null || echo "?")
        if [[ "$actual_mode" == "$expected_mode" ]]; then
            $VERBOSE && log OK "AUDIT" "${dir_name}/: mode = ${actual_mode} ✓"
        else
            log WARN "AUDIT" "${dir_name}/: expected mode ${expected_mode} but got ${actual_mode}"
        fi

        # ── Verify SGID/sticky bit via symbolic mode ──────────────────
        local sym_mode; sym_mode=$(stat -c "%A" "$full_path" 2>/dev/null || echo "?")
        local sgid_ok=false
        case "$expected_mode" in
            2*) [[ "$sym_mode" == *"s"* ]] && sgid_ok=true ;;    # SGID
            1*) [[ "$sym_mode" == *"t"* ]] && sgid_ok=true ;;    # sticky
            3*) [[ "$sym_mode" == *"s"* && "$sym_mode" == *"t"* ]] && sgid_ok=true ;;
            *)  sgid_ok=true ;;  # no special bit expected
        esac

        if $sgid_ok; then
            log OK "AUDIT" "${dir_name}/: ${sym_mode} (mode=${actual_mode}, group=${actual_group})"
        else
            log WARN "AUDIT" "${dir_name}/: expected SGID/sticky — got ${sym_mode} (mode=${actual_mode})"
        fi

        # ── getfacl — record full ACL ─────────────────────────────────
        if ! $DRY_RUN && command -v getfacl &>/dev/null; then
            {
                echo "══════════════════════════════════════════════════"
                echo "Directory: ${full_path}"
                echo "══════════════════════════════════════════════════"
                getfacl "$full_path" 2>/dev/null
                echo ""
            } >> "$ACL_AUDIT_LOG"

            # ── Spot-check expected ACL entries ───────────────────────
            local acl_out; acl_out=$(getfacl "$full_path" 2>/dev/null)

            # Check that a default ACL exists (critical for new-file inheritance)
            if echo "$acl_out" | grep -q "^default:"; then
                $VERBOSE && log OK "AUDIT" "${dir_name}/: default ACL present (new files will inherit)"
            else
                log WARN "AUDIT" "${dir_name}/: NO default ACL found — new files WON'T inherit permissions"
            fi

            # Check 'other' is denied (except public and temp)
            case "$dir_name" in
                public|temp) ;;  # world access expected
                *)
                    if echo "$acl_out" | grep -q "^other::---"; then
                        $VERBOSE && log OK "AUDIT" "${dir_name}/: other=--- (world access blocked)"
                    else
                        log WARN "AUDIT" "${dir_name}/: 'other' ACL is not '---' — world access may be open"
                    fi
                    ;;
            esac
        fi

        checked=$((checked + 1))
    done

    # ── Recursive getfacl to audit log ───────────────────────────────────
    if ! $DRY_RUN && command -v getfacl &>/dev/null; then
        {
            echo ""
            echo "══════════════════════════════════════════════════"
            echo "Recursive getfacl — full tree"
            echo "══════════════════════════════════════════════════"
            getfacl -R "${SHARE_BASE}" 2>/dev/null || true
        } >> "$ACL_AUDIT_LOG"
    fi

    # ── Summary ─────────────────────────────────────────────────────────
    if [[ $failed -eq 0 ]]; then
        log OK "AUDIT" "All ${checked} directories passed audit"
        ! $DRY_RUN && log OK "AUDIT" "Full audit report: ${ACL_AUDIT_LOG}"
    else
        log ERROR "AUDIT" "${failed} directories failed audit — check ${ACL_AUDIT_LOG}"
        return 1
    fi
}
