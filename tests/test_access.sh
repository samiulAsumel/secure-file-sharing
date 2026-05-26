#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# test_access.sh — Verify ACL-based access control  v1.0.0
#
# Tests that each group's user can/cannot access the expected directories.
# Procedure:
#   1. Create one temporary test user per group (testuser_<group>)
#   2. Run access tests via: su -s /bin/bash -c "test -r/w/x <path>" <user>
#   3. Verify SGID group inheritance (create file, check stat group)
#   4. Verify default ACL inheritance (check new file ACL entries)
#   5. Clean up all test users
#
# Usage: sudo bash tests/test_access.sh
# ═══════════════════════════════════════════════════════════════════════════
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "${SCRIPT_DIR}/config.conf"

[[ $EUID -eq 0 ]] || { echo "[ERROR] Must be run as root" >&2; exit 1; }

PASS=0; FAIL=0; TOTAL=0
declare -a TEST_USERS=()
declare -a CREATED_FILES=()

# ── Colours ────────────────────────────────────────────────────────────────
_G="\033[0;32m"; _R="\033[0;31m"; _Y="\033[0;33m"; _C="\033[0;36m"; _RST="\033[0m"

_pass() { printf "${_G}[PASS]${_RST} %s\n" "$*"; PASS=$((PASS+1)); TOTAL=$((TOTAL+1)); }
_fail() { printf "${_R}[FAIL]${_RST} %s\n" "$*"; FAIL=$((FAIL+1)); TOTAL=$((TOTAL+1)); }
_info() { printf "${_C}[INFO]${_RST} %s\n" "$*"; }
_head() { printf "\n${_Y}── %s ──────────────────────────────────────────────${_RST}\n" "$*"; }

# ── Setup test users ───────────────────────────────────────────────────────
setup_test_users() {
    _info "Creating temporary test users"
    for group in dev_team finance managers readonly_users; do
        local user="testuser_${group}"
        TEST_USERS+=("$user")
        # Create user with no home dir (quicker), add to the target group
        useradd -M -G "$group" -s /bin/bash "$user" 2>/dev/null || true
        _info "  Created: ${user} (groups: $(id -Gn "$user" 2>/dev/null))"
    done
}

# ── Cleanup ────────────────────────────────────────────────────────────────
cleanup() {
    _info "Cleaning up test users and files"
    for f in "${CREATED_FILES[@]}"; do rm -f "$f" 2>/dev/null || true; done
    for user in "${TEST_USERS[@]}"; do userdel -f "$user" 2>/dev/null || true; done
}
trap cleanup EXIT

# ── Test helpers ───────────────────────────────────────────────────────────
# expect_access USER PATH OP_FLAG [DESC]
# OP_FLAG: r=readable, w=writable, x=executable/traversable, d=is a dir
expect_access() {
    local user="$1" path="$2" op="$3" desc="${4:-}"
    if su -s /bin/bash "$user" -c "test -${op} '${path}'" 2>/dev/null; then
        _pass "${user} CAN access (-${op}) ${path} ${desc}"
    else
        _fail "${user} CANNOT access (-${op}) ${path} — expected: allowed ${desc}"
    fi
}

expect_denied() {
    local user="$1" path="$2" op="$3" desc="${4:-}"
    if ! su -s /bin/bash "$user" -c "test -${op} '${path}'" 2>/dev/null; then
        _pass "${user} CORRECTLY DENIED (-${op}) ${path} ${desc}"
    else
        _fail "${user} has UNEXPECTED ACCESS (-${op}) ${path} — expected: denied ${desc}"
    fi
}

expect_write() {
    local user="$1" path="$2" desc="${3:-}"
    local test_file="${path}/.write_test_$$_${user}"
    CREATED_FILES+=("$test_file")
    if su -s /bin/bash "$user" -c "touch '${test_file}' 2>/dev/null && rm -f '${test_file}' 2>/dev/null"; then
        _pass "${user} CAN write to ${path} ${desc}"
    else
        _fail "${user} CANNOT write to ${path} — expected: write allowed ${desc}"
    fi
}

expect_write_denied() {
    local user="$1" path="$2" desc="${3:-}"
    local test_file="${path}/.write_test_$$_${user}"
    CREATED_FILES+=("$test_file")
    if ! su -s /bin/bash "$user" -c "touch '${test_file}' 2>/dev/null"; then
        rm -f "$test_file" 2>/dev/null || true
        _pass "${user} CORRECTLY DENIED write to ${path} ${desc}"
    else
        rm -f "$test_file" 2>/dev/null || true
        _fail "${user} CAN write to ${path} — expected: write denied ${desc}"
    fi
}

# ── SGID test: verify new file inherits group ──────────────────────────────
test_sgid_inheritance() {
    local user="$1" dir="$2" expected_group="$3"
    local test_file="${dir}/sgid_test_$$.txt"
    CREATED_FILES+=("$test_file")

    if su -s /bin/bash "$user" -c "touch '${test_file}' 2>/dev/null"; then
        local actual_group; actual_group=$(stat -c "%G" "$test_file" 2>/dev/null || echo "?")
        rm -f "$test_file" 2>/dev/null || true
        if [[ "$actual_group" == "$expected_group" ]]; then
            _pass "SGID: ${user} created file in ${dir}/ — inherited group '${expected_group}' ✓"
        else
            _fail "SGID: ${user} created file in ${dir}/ — expected group '${expected_group}' but got '${actual_group}'"
        fi
    else
        _fail "SGID test: ${user} could not create file in ${dir}/"
    fi
}

# ── Default ACL test: verify new file has expected ACL entries ────────────
test_default_acl_inheritance() {
    local user="$1" dir="$2" expected_acl_entry="$3"
    local test_file="${dir}/acl_inherit_test_$$.txt"
    CREATED_FILES+=("$test_file")

    if su -s /bin/bash "$user" -c "touch '${test_file}' 2>/dev/null"; then
        local acl_out; acl_out=$(getfacl "$test_file" 2>/dev/null || echo "")
        rm -f "$test_file" 2>/dev/null || true
        if echo "$acl_out" | grep -qF "$expected_acl_entry"; then
            _pass "Default ACL: ${test_file} inherited entry '${expected_acl_entry}' ✓"
        else
            _fail "Default ACL: ${test_file} missing expected entry '${expected_acl_entry}'"
        fi
    else
        _fail "Default ACL test: ${user} could not create file in ${dir}/"
    fi
}

# ════════════════════════════════════════════════════════════════════════════
# RUN TESTS
# ════════════════════════════════════════════════════════════════════════════
setup_test_users

# ── dev_team tests ─────────────────────────────────────────────────────────
_head "dev_team user access"
expect_access       "testuser_dev_team" "${SHARE_BASE}/dev_team" "r" "(read dir listing)"
expect_access       "testuser_dev_team" "${SHARE_BASE}/dev_team" "x" "(traverse)"
expect_write        "testuser_dev_team" "${SHARE_BASE}/dev_team" "(write to own dir)"
expect_denied       "testuser_dev_team" "${SHARE_BASE}/finance"  "r" "(no access to finance)"
expect_denied       "testuser_dev_team" "${SHARE_BASE}/finance"  "w"
expect_denied       "testuser_dev_team" "${SHARE_BASE}/reports"  "r" "(no access to reports)"

# ── finance tests ──────────────────────────────────────────────────────────
_head "finance user access"
expect_access       "testuser_finance" "${SHARE_BASE}/finance"  "r" "(read own dir)"
expect_write        "testuser_finance" "${SHARE_BASE}/finance"  "(write to own dir)"
expect_access       "testuser_finance" "${SHARE_BASE}/reports"  "r" "(read reports via ACL)"
expect_write_denied "testuser_finance" "${SHARE_BASE}/reports"  "(read-only on reports)"
expect_denied       "testuser_finance" "${SHARE_BASE}/dev_team" "r" "(no access to dev_team)"

# ── managers tests ─────────────────────────────────────────────────────────
_head "managers user access"
expect_access       "testuser_managers" "${SHARE_BASE}/dev_team" "r" "(read dev_team via ACL)"
expect_write_denied "testuser_managers" "${SHARE_BASE}/dev_team" "(read-only on dev_team)"
expect_access       "testuser_managers" "${SHARE_BASE}/finance"  "r" "(read finance via ACL)"
expect_write_denied "testuser_managers" "${SHARE_BASE}/finance"  "(read-only on finance)"
expect_access       "testuser_managers" "${SHARE_BASE}/reports"  "r" "(read reports)"
expect_write        "testuser_managers" "${SHARE_BASE}/reports"  "(write to reports)"

# ── readonly_users tests ───────────────────────────────────────────────────
_head "readonly_users access"
expect_access       "testuser_readonly_users" "${SHARE_BASE}/public" "r" "(read public)"
expect_write_denied "testuser_readonly_users" "${SHARE_BASE}/public" "(no write to public)"
expect_denied       "testuser_readonly_users" "${SHARE_BASE}/dev_team" "r" "(no dev_team access)"
expect_denied       "testuser_readonly_users" "${SHARE_BASE}/finance"  "r" "(no finance access)"

# ── SGID inheritance tests ─────────────────────────────────────────────────
_head "SGID group inheritance"
test_sgid_inheritance "testuser_dev_team" "${SHARE_BASE}/dev_team" "dev_team"
test_sgid_inheritance "testuser_finance"  "${SHARE_BASE}/finance"  "finance"
test_sgid_inheritance "testuser_managers" "${SHARE_BASE}/reports"  "managers"

# ── Default ACL inheritance tests ─────────────────────────────────────────
_head "Default ACL inheritance (new files)"
if command -v getfacl &>/dev/null; then
    test_default_acl_inheritance "testuser_dev_team" "${SHARE_BASE}/dev_team" "group:managers"
    test_default_acl_inheritance "testuser_dev_team" "${SHARE_BASE}/dev_team" "group:devops"
    test_default_acl_inheritance "testuser_finance"  "${SHARE_BASE}/finance"  "group:managers"
else
    _info "getfacl not available — skipping default ACL inheritance tests"
fi

# ── Public dir tests ───────────────────────────────────────────────────────
_head "Public directory (world-readable)"
expect_access "testuser_dev_team"     "${SHARE_BASE}/public" "r"
expect_access "testuser_finance"      "${SHARE_BASE}/public" "r"
expect_access "testuser_readonly_users" "${SHARE_BASE}/public" "r"

# ── Summary ───────────────────────────────────────────────────────────────
printf "\n"
printf "══════════════════════════════════════════════════════\n"
if [[ $FAIL -eq 0 ]]; then
    printf "${_G}  ALL TESTS PASSED: %d/%d${_RST}\n" "$PASS" "$TOTAL"
else
    printf "${_R}  TESTS FAILED: %d passed, %d failed (total %d)${_RST}\n" "$PASS" "$FAIL" "$TOTAL"
fi
printf "══════════════════════════════════════════════════════\n\n"

[[ $FAIL -eq 0 ]] && exit 0 || exit 1
