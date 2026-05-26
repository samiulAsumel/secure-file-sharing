#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# setup_groups.sh — Create sharing groups  v1.0.0
# Creates all groups defined in GROUPS_LIST from config.conf.
# Idempotent: skips groups that already exist.
# ═══════════════════════════════════════════════════════════════════════════
set -euo pipefail

module_setup_groups() {
    log INFO "GROUPS" "Creating sharing groups: ${GROUPS_LIST}"
    local created=0 skipped=0

    for group in $GROUPS_LIST; do
        if getent group "$group" &>/dev/null; then
            local gid; gid=$(getent group "$group" | cut -d: -f3)
            log INFO "GROUPS" "Group already exists: ${group} (GID=${gid}) — skipping"
            skipped=$((skipped + 1))
            continue
        fi

        # groupadd --system uses GID < 1000 to mark as a system group.
        # Remove --system if you want GIDs in the normal user range (1000+).
        dry groupadd --system "$group"

        if ! $DRY_RUN; then
            local new_gid; new_gid=$(getent group "$group" | cut -d: -f3)
            log OK "GROUPS" "Created group: ${group} (GID=${new_gid})"
        else
            log OK "GROUPS" "[DRY-RUN] Would create group: ${group}"
        fi
        created=$((created + 1))
    done

    log OK "GROUPS" "Done — created: ${created}, already existed: ${skipped}"

    # Verify all groups now exist
    if ! $DRY_RUN; then
        local missing_groups=()
        for group in $GROUPS_LIST; do
            getent group "$group" &>/dev/null || missing_groups+=("$group")
        done
        if [[ ${#missing_groups[@]} -gt 0 ]]; then
            log ERROR "GROUPS" "Groups still missing after creation: ${missing_groups[*]}"
            return 1
        fi
        log OK "GROUPS" "All groups verified in /etc/group"
    fi
}
