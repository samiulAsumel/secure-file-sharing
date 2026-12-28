# Secure File Sharing Environment

Production-grade Bash automation for multi-team Linux file sharing on RHEL 9 / Rocky Linux.  
Groups, SGID directories, POSIX ACLs (setfacl/getfacl), default ACL inheritance, and automated audit & backup.

---

## Concepts Covered

| Tool | What it does |
|------|-------------|
| `chmod 2770` | Sets SGID bit — new files in directory inherit the owning **group** |
| `chmod 1777` | Sets sticky bit — only file owner can delete their own files |
| `chown root:dev_team` | Sets owning user and group on a file or directory |
| `setfacl -m g:managers:r-x` | Grants named group read+execute via ACL (beyond owner/group/other) |
| `setfacl -d -m g:dev_team:rwx` | Sets a **default ACL** — automatically inherited by all new files |
| `getfacl /srv/shared/dev_team` | Displays all ACL entries including default ACLs |
| `setfacl --restore=file.txt` | Restores ACLs from a `getfacl -R` dump |

---

## Directory Structure

```
/srv/shared/
├── dev_team/   → chown root:dev_team  | chmod 2770 | SGID | dev_team=rwx, managers=r-x
├── finance/    → chown root:finance   | chmod 2770 | SGID | finance=rwx,  managers=r-x
├── reports/    → chown root:managers  | chmod 2750 | SGID | managers=rwx, finance=r-x, dev_team=---
├── public/     → chown root:devops    | chmod 2755 | SGID | all-teams=r-x, devops=rwx
└── temp/       → chown root:devops    | chmod 1777 | sticky | world-writable, owner-only-delete
```

---

## Prerequisites

- RHEL 9 / Rocky Linux 9 / CentOS Stream 9 / Ubuntu 22.04+
- Root access (`sudo`)
- `acl` package: `sudo dnf install acl` (RHEL) or `sudo apt install acl` (Debian/Ubuntu)
- ext4 or XFS filesystem (both support ACLs by default on RHEL 9)

---

## Installation

```bash
git clone https://github.com/samiulAsumel/secure-file-sharing.git
cd secure-file-sharing
sudo bash install.sh
```

---

## Configuration

Edit `/etc/secure-share/config.conf` after installation:

```bash
# Base directory for all shared folders
SHARE_BASE="/srv/shared"

# Groups to create
GROUPS_LIST="dev_team finance managers devops readonly_users"

# Directory ownership and mode (SGID = 2xxx, sticky = 1xxx)
DIR_dev_team="dev_team:2770"
DIR_finance="finance:2770"
DIR_reports="managers:2750"
DIR_public="devops:2755"
DIR_temp="devops:1777"
```

---

## Usage

```bash
# Full setup (health check → groups → dirs → ACLs → audit → backup)
sudo secure-share-setup

# Preview without making any changes
sudo secure-share-setup --dry-run --verbose

# Run only ACL application module
sudo secure-share-setup --module apply_acl

# Audit only (getfacl verification)
sudo secure-share-setup --audit-only

# Verify access control (creates temporary test users, tests, cleans up)
sudo bash /usr/local/bin/secure-share/tests/test_access.sh
```

---

## Manual Commands

```bash
# Show ACL of a directory
getfacl /srv/shared/dev_team

# Grant managers read access to dev_team
sudo setfacl -m g:managers:r-x /srv/shared/dev_team

# Set default ACL (inherited by new files automatically)
sudo setfacl -d -m g:dev_team:rwx /srv/shared/dev_team

# Remove a specific ACL entry
sudo setfacl -x g:managers /srv/shared/dev_team

# Remove ALL ACLs from a directory
sudo setfacl -b /srv/shared/dev_team

# Backup all ACLs recursively
getfacl -R /srv/shared > /var/backup/acl-snapshots/acl_backup_$(date +%Y%m%d).txt

# Restore ACLs from backup
sudo setfacl --restore=/var/backup/acl-snapshots/acl_backup_20260526.txt

# Verify SGID bit is set (look for 's' in group execute position)
stat -c "%A %a %G" /srv/shared/dev_team
# Output: drwxrws---  2770  dev_team

# Create a file and verify SGID group inheritance
su -s /bin/bash alice -c "touch /srv/shared/dev_team/test.txt"
stat -c "%G" /srv/shared/dev_team/test.txt
# Output: dev_team  (inherited from parent directory SGID)
```

---

## getfacl Output Explained

```
# file: /srv/shared/dev_team
# owner: root
# group: dev_team
# flags: -s-              ← 's' = SGID bit is set on this directory

user::rwx                 ← owning user (root) permissions
group::rwx                ← owning group (dev_team) permissions
group:managers:r-x        ← named group ACL entry (read-only via ACL)
group:devops:rwx          ← named group ACL entry (full access)
mask::rwx                 ← effective permission ceiling for named entries
other::---                ← world: no access

default:user::rwx         ← default ACLs (inherited by all new files/dirs)
default:group::rwx
default:group:managers:r-x
default:group:devops:rwx
default:other::---
```

---

## Integration with Other Projects

| Project | Integration |
|---------|-------------|
| [auto-backup-recovery](../auto-backup-recovery) | `acl_backup.sh` runs before backup to snapshot ACLs alongside file data |
| [enterprise-user-mgmt](../enterprise-user-mgmt) | Users created there are assigned to groups consumed here |
| [server-health-monitor](../server-health-monitor) | Health check module verifies filesystem ACL mount support |
| [bash-automation-toolkit](../bash-automation-toolkit) | Modular Bash patterns (set -euo pipefail, log(), dry(), trap ERR) |

---

## Script Reference

| Script | Purpose |
|--------|---------|
| `config.conf` | Central configuration — edit before running |
| `secure_share_setup.sh` | Main orchestrator — runs all modules in order |
| `modules/health_check.sh` | Pre-flight: verifies setfacl, filesystem ACL support |
| `modules/setup_groups.sh` | Creates sharing groups with groupadd |
| `modules/setup_dirs.sh` | Creates SGID directories (mkdir + chown + chmod) |
| `modules/apply_acl.sh` | Applies setfacl access + default ACL rules |
| `modules/audit_perms.sh` | Runs getfacl audit, verifies SGID, writes audit log |
| `modules/acl_backup.sh` | Snapshots ACLs with getfacl -R, prunes old backups |
| `tests/test_access.sh` | Automated access control verification |
| `install.sh` | One-command installer |

---

## License

MIT — free to use, adapt, and deploy.

## Author

Designed & developed by [samiulAsumel](https://github.com/samiulAsumel) · Built with Claude Code
