#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# acl_backup.sh — Backup and restore ACL configurations  v1.0.0
#
# Backup:  getfacl -R → timestamped snapshot file
# Restore: setfacl --restore=<snapshot_file>
#
# Why back up ACLs?
#   Standard tar/cp preserves permission bits (chmod) but NOT extended ACLs.
#   When restoring from backup, you must restore ACLs separately.
#   This is why: tar --acls | rsync -A | getfacl/setfacl --restore
#
# getfacl -R /srv/shared > acl_backup.txt
#   Dumps all ACLs recursively in a format that setfacl --restore can consume.
#
# setfacl --restore=acl_backup.txt
#   Reads the dump and applies every ACL entry exactly as captured.
#   Idempotent: safe to run multiple times.
#
# Integration: auto-backup-recovery can call module_acl_backup() as a
# pre/post-backup hook to ensure ACLs are captured alongside file data.
# ═══════════════════════════════════════════════════════════════════════════
set -euo pipefail

module_acl_backup() {
    log INFO "ACL-BACKUP" "Snapshotting ACL configuration"

    dry mkdir -p "$ACL_BACKUP_DIR"
    dry chmod 700 "$ACL_BACKUP_DIR"   # Only root can read ACL snapshots

    local ts; ts=$(date '+%Y-%m-%d_%H-%M-%S')
    local snapshot_file="${ACL_BACKUP_DIR}/acl_snapshot_${ts}.txt"
    local latest_link="${ACL_BACKUP_DIR}/latest.txt"

    # ── Capture full ACL tree ─────────────────────────────────────────────
    if ! $DRY_RUN; then
        # getfacl -R: recursive dump of all ACL entries
        # Output format is compatible with setfacl --restore
        getfacl -R "${SHARE_BASE}" > "$snapshot_file" 2>/dev/null

        local line_count; line_count=$(wc -l < "$snapshot_file")
        local file_size; file_size=$(du -sh "$snapshot_file" | awk '{print $1}')

        # Update 'latest' symlink for easy restore
        ln -sf "$snapshot_file" "$latest_link"

        log OK "ACL-BACKUP" "Snapshot: ${snapshot_file} (${line_count} lines, ${file_size})"
        log OK "ACL-BACKUP" "Latest link: ${latest_link} → $(basename "$snapshot_file")"
    else
        log OK "ACL-BACKUP" "[DRY-RUN] Would run: getfacl -R ${SHARE_BASE} > ${snapshot_file}"
    fi

    # ── Prune old snapshots ───────────────────────────────────────────────
    local removed=0
    while IFS= read -r -d '' old_snapshot; do
        dry rm -f "$old_snapshot"
        $VERBOSE && log INFO "ACL-BACKUP" "Pruned: $(basename "$old_snapshot")"
        removed=$((removed + 1))
    done < <(find "$ACL_BACKUP_DIR" \
                  -maxdepth 1 \
                  -name "acl_snapshot_*.txt" \
                  -not -newer "$latest_link" \
                  -mtime +"${KEEP_ACL_BACKUPS_DAYS}" \
                  -print0 2>/dev/null)

    [[ $removed -gt 0 ]] && log INFO "ACL-BACKUP" "Pruned ${removed} snapshot(s) older than ${KEEP_ACL_BACKUPS_DAYS} days"

    # ── List current snapshots ────────────────────────────────────────────
    if $VERBOSE && ! $DRY_RUN; then
        local total
        total=$(find "$ACL_BACKUP_DIR" -name "acl_snapshot_*.txt" 2>/dev/null | wc -l)
        log INFO "ACL-BACKUP" "Total snapshots retained: ${total}"
    fi

    log OK "ACL-BACKUP" "ACL backup complete"
}

# ── Restore function (call with: restore_acl [snapshot_file]) ─────────────
# Usage:  restore_acl                       → uses latest snapshot
#         restore_acl /path/to/snapshot.txt  → uses specific snapshot
restore_acl() {
    local backup_file="${1:-${ACL_BACKUP_DIR}/latest.txt}"

    # Resolve symlink if needed
    if [[ -L "$backup_file" ]]; then
        backup_file="$(readlink -f "$backup_file")"
    fi

    [[ -f "$backup_file" ]] || {
        log ERROR "ACL-RESTORE" "Snapshot file not found: ${backup_file}"
        log INFO  "ACL-RESTORE" "Available snapshots:"
        ls -la "${ACL_BACKUP_DIR}/"*.txt 2>/dev/null | tail -10 || echo "  (none)"
        return 1
    }

    local line_count; line_count=$(wc -l < "$backup_file")
    log INFO "ACL-RESTORE" "Restoring ACLs from: $(basename "$backup_file") (${line_count} lines)"

    # setfacl --restore: reads getfacl -R output and reapplies every entry
    dry setfacl --restore="$backup_file"

    log OK "ACL-RESTORE" "ACLs restored from: $(basename "$backup_file")"
    log INFO "ACL-RESTORE" "Run audit_perms to verify: sudo bash secure_share_setup.sh --audit-only"
}
