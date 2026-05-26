#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# setup_dirs.sh — Create SGID shared directories  v1.0.0
#
# For each directory in SHARE_DIR_NAMES:
#   1. mkdir -p                 → create directory
#   2. chown root:<group>       → set owner and owning group
#   3. chmod <mode>             → set permission bits INCLUDING SGID (2xxx)
#
# SGID on a directory (chmod g+s / chmod 2xxx):
#   → New files and subdirectories inherit the directory's GROUP, not the
#     creating user's primary group. Critical for team collaboration.
#
# Sticky bit (chmod o+t / chmod 1xxx):
#   → Only the file owner (or root) can delete/rename files in the dir.
#     Used on /tmp-style shared writable directories.
# ═══════════════════════════════════════════════════════════════════════════
set -euo pipefail

module_setup_dirs() {
    log INFO "DIRS" "Creating shared directory structure under ${SHARE_BASE}"

    # ── Base directory ─────────────────────────────────────────────────
    dry mkdir -p "${SHARE_BASE}"
    # Base dir: root owns, devops group can browse, others cannot enter
    dry chown root:devops "${SHARE_BASE}"
    dry chmod 750 "${SHARE_BASE}"
    log OK "DIRS" "Base directory: ${SHARE_BASE} (root:devops, mode=750)"

    # ── Per-directory setup ────────────────────────────────────────────
    local created=0

    for dir_name in $SHARE_DIR_NAMES; do
        # Resolve config variable: DIR_dev_team, DIR_finance, etc.
        local conf_var="DIR_${dir_name}"
        local dir_conf="${!conf_var:-}"

        if [[ -z "$dir_conf" ]]; then
            log WARN "DIRS" "No config variable ${conf_var} found — skipping ${dir_name}"
            continue
        fi

        local owner_group="${dir_conf%%:*}"
        local mode="${dir_conf##*:}"
        local full_path="${SHARE_BASE}/${dir_name}"

        # Create directory
        dry mkdir -p "$full_path"

        # chown: set owning group so SGID inheritance works correctly
        dry chown root:"$owner_group" "$full_path"

        # chmod: set mode (may include SGID=2xxx or sticky=1xxx or both=3xxx)
        dry chmod "$mode" "$full_path"

        # Log what was done with human-readable explanation
        local flags_desc=""
        case "$mode" in
            2*)
                local perm_bits="${mode:1}"
                flags_desc="SGID set — new files/dirs inherit group '${owner_group}'"
                ;;
            1*)
                flags_desc="Sticky bit set — only file owner can delete own files"
                ;;
            3*)
                flags_desc="SGID + Sticky — group inheritance + owner-only delete"
                ;;
            *)
                flags_desc="Standard permissions"
                ;;
        esac

        log OK "DIRS" "${dir_name}/  (chown root:${owner_group}, chmod ${mode}) — ${flags_desc}"
        created=$((created + 1))
    done

    # ── Verify SGID bits ───────────────────────────────────────────────
    if ! $DRY_RUN; then
        log INFO "DIRS" "Verifying SGID bits"
        for dir_name in $SHARE_DIR_NAMES; do
            local conf_var="DIR_${dir_name}"
            local dir_conf="${!conf_var:-}"
            [[ -z "$dir_conf" ]] && continue

            local mode="${dir_conf##*:}"
            local full_path="${SHARE_BASE}/${dir_name}"
            local actual_mode; actual_mode=$(stat -c "%a" "$full_path" 2>/dev/null || echo "?")

            # Check SGID: the 's' bit in group execute column (mode & 02000)
            local sgid_set=false
            local stat_out; stat_out=$(stat -c "%A" "$full_path" 2>/dev/null || echo "")
            [[ "$stat_out" == *"s"* ]] && sgid_set=true

            if [[ "$mode" == 2* ]] || [[ "$mode" == 3* ]]; then
                if $sgid_set; then
                    log OK "DIRS" "SGID confirmed: ${dir_name}/ (mode=${actual_mode}, stat=${stat_out})"
                else
                    log ERROR "DIRS" "SGID NOT SET on ${dir_name}/ — actual mode=${actual_mode}"
                    return 1
                fi
            fi
        done
    fi

    log OK "DIRS" "Directory setup complete — ${created} directories configured"

    # ── Print directory tree (verbose) ────────────────────────────────
    if $VERBOSE && ! $DRY_RUN; then
        echo ""
        echo "── Directory Structure ──────────────────────────────────"
        ls -la "${SHARE_BASE}" 2>/dev/null || true
        echo ""
    fi
}
