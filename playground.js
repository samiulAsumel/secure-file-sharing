/* playground.js — ACL Simulation Engine  v2.0.0
   Interactive setfacl / getfacl / chmod / chown / backup simulator
   Scenario presets · live gauges · status chips · permission checkboxes
   ─────────────────────────────────────────────────────────────────────────── */
'use strict';

(function () {

  // ──────────────────────────────────────────────────────────────────────────
  // STATE: current ACL configuration per directory
  // ──────────────────────────────────────────────────────────────────────────
  const ACL_STATE = {
    dev_team: {
      owner: 'root', group: 'dev_team', mode: '2770',
      sgid: true, sticky: false,
      acl: [
        { type: 'group', name: 'dev_team', perm: 'rwx', named: false },
        { type: 'group', name: 'managers', perm: 'r-x', named: true },
        { type: 'group', name: 'devops',   perm: 'rwx', named: true },
        { type: 'other', name: '',         perm: '---', named: false },
      ],
      default: [
        { type: 'group', name: 'dev_team', perm: 'rwx' },
        { type: 'group', name: 'managers', perm: 'r-x' },
        { type: 'group', name: 'devops',   perm: 'rwx' },
      ],
      hasDefaultAcl: true,
    },
    finance: {
      owner: 'root', group: 'finance', mode: '2770',
      sgid: true, sticky: false,
      acl: [
        { type: 'group', name: 'finance',  perm: 'rwx', named: false },
        { type: 'group', name: 'managers', perm: 'r-x', named: true },
        { type: 'group', name: 'devops',   perm: 'rwx', named: true },
        { type: 'other', name: '',         perm: '---', named: false },
      ],
      default: [
        { type: 'group', name: 'finance',  perm: 'rwx' },
        { type: 'group', name: 'managers', perm: 'r-x' },
      ],
      hasDefaultAcl: true,
    },
    reports: {
      owner: 'root', group: 'managers', mode: '2750',
      sgid: true, sticky: false,
      acl: [
        { type: 'group', name: 'managers', perm: 'rwx', named: false },
        { type: 'group', name: 'finance',  perm: 'r-x', named: true },
        { type: 'group', name: 'devops',   perm: 'rwx', named: true },
        { type: 'group', name: 'dev_team', perm: '---', named: true, deny: true },
        { type: 'other', name: '',         perm: '---', named: false },
      ],
      default: [],
      hasDefaultAcl: false,
    },
    public: {
      owner: 'root', group: 'devops', mode: '2755',
      sgid: true, sticky: false,
      acl: [
        { type: 'group', name: 'devops',         perm: 'rwx', named: false },
        { type: 'group', name: 'dev_team',        perm: 'r-x', named: true },
        { type: 'group', name: 'finance',         perm: 'r-x', named: true },
        { type: 'group', name: 'managers',        perm: 'r-x', named: true },
        { type: 'group', name: 'readonly_users',  perm: 'r-x', named: true },
        { type: 'other', name: '',                perm: 'r-x', named: false },
      ],
      default: [],
      hasDefaultAcl: false,
    },
    temp: {
      owner: 'root', group: 'devops', mode: '1777',
      sgid: false, sticky: true,
      acl: [
        { type: 'group', name: 'devops', perm: 'rwx', named: false },
        { type: 'other', name: '',       perm: 'rwx', named: false },
      ],
      default: [],
      hasDefaultAcl: false,
    },
  };

  // ──────────────────────────────────────────────────────────────────────────
  // SCENARIO PRESETS
  // ──────────────────────────────────────────────────────────────────────────
  const SCENARIOS = {
    'getfacl-devteam': { dir: 'dev_team', op: 'getfacl', group: 'managers', r: true, w: false, x: true },
    'getfacl-reports': { dir: 'reports',  op: 'getfacl', group: 'finance',  r: true, w: false, x: true },
    'setfacl-grant':   { dir: 'dev_team', op: 'setfacl-m', group: 'managers', r: true, w: false, x: true },
    'setfacl-default': { dir: 'dev_team', op: 'setfacl-d', group: 'dev_team', r: true, w: true,  x: true },
    'setfacl-remove':  { dir: 'reports',  op: 'setfacl-x', group: 'dev_team', r: false,w: false, x: false },
    'setfacl-restore': { dir: 'dev_team', op: 'backup',    group: 'dev_team', r: true, w: true,  x: true },
    'chmod-sgid':      { dir: 'dev_team', op: 'chmod',     group: 'dev_team', r: true, w: true,  x: true, chmodMode: '2770' },
    'chmod-sticky':    { dir: 'temp',     op: 'chmod',     group: 'devops',   r: true, w: true,  x: true, chmodMode: '1777' },
    'sgid-test':       { dir: 'dev_team', op: 'getfacl',   group: 'dev_team', r: true, w: true,  x: true },
  };

  // ──────────────────────────────────────────────────────────────────────────
  // GAUGE MATH  (r=28, circumference ≈ 175.93)
  // ──────────────────────────────────────────────────────────────────────────
  const PLAY_CIRC = 175.93;

  function setPlayGauge(arcId, textId, pct, raw) {
    const arc  = document.getElementById(arcId);
    const text = document.getElementById(textId);
    if (!arc || !text) return;
    const clamped = Math.max(0, Math.min(100, pct));
    arc.style.strokeDasharray  = PLAY_CIRC;
    arc.style.strokeDashoffset = PLAY_CIRC * (1 - clamped / 100);
    if (pct >= 85)      arc.style.stroke = 'var(--red)';
    else if (pct >= 60) arc.style.stroke = 'var(--amber)';
    else                arc.style.stroke = 'var(--green)';
    text.textContent = raw !== undefined ? raw : (clamped + '%');
  }

  // ──────────────────────────────────────────────────────────────────────────
  // CHIPS
  // ──────────────────────────────────────────────────────────────────────────
  function setChip(id, state) {
    const el = document.getElementById(id);
    if (!el) return;
    el.className = 'play-status-chip' + (state === 'ok' ? ' ok' : state === 'warn' ? ' warn' : state === 'crit' ? ' crit' : '');
    const dot = el.querySelector('.chip-dot');
    if (!dot) return;
    dot.className = 'chip-dot';
  }

  function updateChips(dirKey) {
    const d = ACL_STATE[dirKey];
    if (!d) return;
    setChip('chip-sgid',    d.sgid    ? 'ok' : 'crit');
    setChip('chip-sticky',  d.sticky  ? 'ok' : '');
    setChip('chip-acl',     d.acl.some(e => e.named) ? 'ok' : 'warn');
    setChip('chip-default', d.hasDefaultAcl ? 'ok' : 'warn');
  }

  function updatePlayGauges(dirKey, op) {
    const d = ACL_STATE[dirKey];
    if (!d) return;

    // Perm level: rwx = high, r-x = medium, --- = low
    const permLevels = { 'rwx': 100, 'rw-': 80, 'r-x': 60, 'r--': 40, '-wx': 50, '--x': 30, '---': 0, 'r-x': 60 };
    const ownerEntry = d.acl.find(e => !e.named && e.type === 'group');
    const permPct = ownerEntry ? (permLevels[ownerEntry.perm] || 50) : 50;

    // Rule count (capped at some max for gauge display)
    const ruleCount = d.acl.length + d.default.length;
    const rulesPct  = Math.min(100, (ruleCount / 12) * 100);

    // Security level: private + ACL = high; world-writable = low
    const otherEntry = d.acl.find(e => e.type === 'other');
    const otherPerm  = otherEntry ? otherEntry.perm : '---';
    const secPct = otherPerm === '---' ? 100 : otherPerm === 'r-x' ? 60 : 15;

    setPlayGauge('play-gauge-arc-perm',  'play-gauge-pct-perm',  permPct);
    setPlayGauge('play-gauge-arc-rules', 'play-gauge-pct-rules', rulesPct, ruleCount);
    setPlayGauge('play-gauge-arc-sec',   'play-gauge-pct-sec',   secPct);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // OUTPUT HELPERS
  // ──────────────────────────────────────────────────────────────────────────
  function line(cls, text) {
    return `<div style="color:${cls}">${escHtml(text)}</div>`;
  }
  function escHtml(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  const C = {
    ok:       'var(--green)',
    info:     'var(--text-secondary)',
    warn:     'var(--amber)',
    err:      'var(--red)',
    plain:    'var(--text-primary)',
    muted:    'var(--text-muted)',
    bright:   'var(--text-bright)',
    cyan:     'var(--cyan)',
    group:    'var(--green-bright)',
    perm_rwx: 'var(--green)',
    perm_rx:  'var(--amber)',
    perm_no:  'var(--red)',
  };

  function permColor(p) {
    if (p === 'rwx' || p === 'rw-') return C.perm_rwx;
    if (p === 'r-x' || p === 'r--') return C.perm_rx;
    if (p === '---') return C.perm_no;
    return C.plain;
  }

  function flagStr(sgid, sticky) {
    const s = sgid   ? 's' : '-';
    const t = sticky ? 't' : '-';
    return `-${s}${t}`;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // SIMULATE: getfacl
  // ──────────────────────────────────────────────────────────────────────────
  function simGetfacl(dirKey) {
    const d = ACL_STATE[dirKey];
    const path = `/srv/shared/${dirKey}`;
    const out = [];

    out.push(`<div style="color:${C.ok}">$ getfacl ${path}</div>`);
    out.push(`<div style="color:${C.info}"># file: ${path}</div>`);
    out.push(`<div style="color:${C.info}"># owner: ${d.owner}</div>`);
    out.push(`<div style="color:${C.info}"># group: ${d.group}</div>`);
    out.push(`<div style="color:var(--amber)"># flags: ${flagStr(d.sgid, d.sticky)} &nbsp;&nbsp;&nbsp;← ${d.sgid ? "'s' = SGID set" : d.sticky ? "'t' = sticky bit set" : 'no special bits'}</div>`);
    out.push('<div>&nbsp;</div>');

    out.push(`<div style="color:${C.plain}">user::<span style="color:${C.perm_rwx}">rwx</span></div>`);

    d.acl.forEach(e => {
      if (e.type === 'other') {
        out.push(`<div style="color:${C.plain}">other::<span style="color:${permColor(e.perm)}">${e.perm}</span></div>`);
      } else if (e.named) {
        const bg = e.deny ? 'background:rgba(239,68,68,0.06);border-left:2px solid rgba(239,68,68,0.3);padding-left:6px;' : 'background:rgba(16,185,129,0.03);border-left:2px solid rgba(16,185,129,0.2);padding-left:6px;';
        out.push(`<div style="${bg}"><span style="color:${C.info}">group:</span><span style="color:${e.deny ? C.err : C.group}">${e.name}</span><span style="color:${C.info}">:</span><span style="color:${permColor(e.perm)}">${e.perm}</span></div>`);
      } else {
        out.push(`<div><span style="color:${C.info}">group::</span><span style="color:${permColor(e.perm)}">${e.perm}</span></div>`);
      }
    });

    out.push(`<div><span style="color:${C.info}">mask::</span><span style="color:${C.perm_rwx}">rwx</span> &nbsp;<span style="color:${C.muted}">← effective ceiling for named entries</span></div>`);

    if (d.default.length > 0) {
      out.push('<div>&nbsp;</div>');
      out.push(`<div style="color:${C.cyan};opacity:.7">default:user::rwx &nbsp;<span style="color:${C.muted}">← inherited by all new files/dirs</span></div>`);
      d.default.forEach(e => {
        if (e.name) {
          out.push(`<div style="color:${C.cyan};opacity:.7">default:group:<span style="color:${C.group}">${e.name}</span>:<span style="color:${permColor(e.perm)}">${e.perm}</span></div>`);
        } else {
          out.push(`<div style="color:${C.cyan};opacity:.7">default:group::<span style="color:${permColor(e.perm)}">${e.perm}</span></div>`);
        }
      });
      out.push(`<div style="color:${C.cyan};opacity:.7">default:other::<span style="color:${C.perm_no}">---</span></div>`);
    }
    return out;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // SIMULATE: setfacl -m
  // ──────────────────────────────────────────────────────────────────────────
  function simSetfaclM(dirKey, group, perm, isDefault) {
    const path = `/srv/shared/${dirKey}`;
    const flag = isDefault ? '-d -m' : '-m';
    const out  = [];
    const d    = ACL_STATE[dirKey];

    out.push(`<div style="color:${C.ok}">$ sudo setfacl ${flag} g:${group}:${perm} ${path}</div>`);

    if (isDefault) {
      const existing = d.default.find(e => e.name === group);
      if (existing) {
        out.push(`<div style="color:${C.warn}">[INFO]  Updating existing default ACL for group '${group}'</div>`);
        existing.perm = perm;
      } else {
        out.push(`<div style="color:${C.info}">[INFO]  Adding default ACL entry for group '${group}'</div>`);
        d.default.push({ type: 'group', name: group, perm });
        d.hasDefaultAcl = true;
      }
      out.push(`<div style="color:${C.ok}">[OK]    Default ACL set: g:${group}:${perm} on ${path}</div>`);
      out.push(`<div style="color:${C.info}">[INFO]  All new files created inside will inherit this ACL automatically</div>`);
    } else {
      const existing = d.acl.find(e => e.name === group && e.named);
      if (existing) {
        out.push(`<div style="color:${C.warn}">[INFO]  Modifying existing ACL entry for '${group}' (was ${existing.perm})</div>`);
        existing.perm = perm;
      } else {
        out.push(`<div style="color:${C.info}">[INFO]  Adding new named ACL entry: g:${group}:${perm}</div>`);
        d.acl.push({ type: 'group', name: group, perm, named: true });
      }
      out.push(`<div style="color:${C.ok}">[OK]    ACL applied: g:${group}:${perm} on ${path}</div>`);
    }

    out.push('');
    out.push(`<div style="color:${C.info}">[VERIFY] Confirming with getfacl:</div>`);
    const existing2 = isDefault
      ? d.default.find(e => e.name === group)
      : d.acl.find(e => e.name === group && e.named);
    if (existing2) {
      const prefix = isDefault ? 'default:group:' : 'group:';
      out.push(`<div style="color:${C.ok}">  ${prefix}${group}:<span style="color:${permColor(perm)}">${perm}</span> &nbsp;✓ confirmed</div>`);
    }
    return out;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // SIMULATE: setfacl -x
  // ──────────────────────────────────────────────────────────────────────────
  function simSetfaclX(dirKey, group) {
    const path = `/srv/shared/${dirKey}`;
    const out  = [];
    const d    = ACL_STATE[dirKey];

    out.push(`<div style="color:${C.ok}">$ sudo setfacl -x g:${group} ${path}</div>`);

    const idx = d.acl.findIndex(e => e.name === group && e.named);
    if (idx >= 0) {
      const removed = d.acl[idx];
      d.acl.splice(idx, 1);
      out.push(`<div style="color:${C.warn}">[WARN]  Removing ACL entry: group:${group}:${removed.perm}</div>`);
      out.push(`<div style="color:${C.ok}">[OK]    ACL entry removed from ${path}</div>`);
      out.push(`<div style="color:${C.info}">[INFO]  Default ACL for group '${group}' is NOT removed (use -d -x to remove)</div>`);
    } else {
      out.push(`<div style="color:${C.warn}">[WARN]  No named ACL entry for group '${group}' found on ${path}</div>`);
      out.push(`<div style="color:${C.ok}">[OK]    No change needed (entry did not exist)</div>`);
    }
    return out;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // SIMULATE: setfacl -b (remove ALL)
  // ──────────────────────────────────────────────────────────────────────────
  function simSetfaclB(dirKey) {
    const path = `/srv/shared/${dirKey}`;
    const out  = [];
    const d    = ACL_STATE[dirKey];
    const namedCount   = d.acl.filter(e => e.named).length;
    const defaultCount = d.default.length;

    out.push(`<div style="color:${C.ok}">$ sudo setfacl -b ${path}</div>`);
    out.push(`<div style="color:${C.warn}">[WARN]  Removing ALL ACLs from ${path}</div>`);
    out.push(`<div style="color:${C.warn}">[WARN]  ${namedCount} named ACL entries will be removed</div>`);
    out.push(`<div style="color:${C.warn}">[WARN]  ${defaultCount} default ACL entries will be removed</div>`);

    d.acl = d.acl.filter(e => !e.named);
    d.default = [];
    d.hasDefaultAcl = false;

    out.push(`<div style="color:${C.ok}">[OK]    All extended ACLs removed from ${path}</div>`);
    out.push(`<div style="color:${C.info}">[INFO]  Standard POSIX permissions (owner/group/other) remain unchanged</div>`);
    out.push(`<div style="color:${C.info}">[INFO]  To restore: sudo setfacl --restore=/var/backup/acl-snapshots/latest.txt</div>`);
    return out;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // SIMULATE: chmod
  // ──────────────────────────────────────────────────────────────────────────
  function simChmod(dirKey, mode) {
    const path = `/srv/shared/${dirKey}`;
    const out  = [];
    const d    = ACL_STATE[dirKey];
    const modeMap = {
      '2770': { sgid: true,  sticky: false, sym: 'drwxrws---', desc: 'SGID + team private' },
      '2750': { sgid: true,  sticky: false, sym: 'drwxr-s---', desc: 'SGID + group read-only' },
      '2755': { sgid: true,  sticky: false, sym: 'drwxr-sr-x', desc: 'SGID + world-readable' },
      '1777': { sgid: false, sticky: true,  sym: 'drwxrwxrwt', desc: 'sticky bit + world-writable' },
      '0755': { sgid: false, sticky: false, sym: 'drwxr-xr-x', desc: 'standard public' },
      '0700': { sgid: false, sticky: false, sym: 'drwx------', desc: 'private, owner only' },
    };
    const info = modeMap[mode] || { sgid: false, sticky: false, sym: `d???`, desc: 'custom mode' };

    out.push(`<div style="color:${C.ok}">$ sudo chmod ${mode} ${path}</div>`);
    out.push(`<div style="color:${C.info}">[INFO]  Applying mode ${mode} (${info.desc})</div>`);

    d.mode   = mode;
    d.sgid   = info.sgid;
    d.sticky = info.sticky;

    out.push(`<div style="color:${C.ok}">[OK]    chmod ${mode} applied to ${path}</div>`);
    out.push('');
    out.push(`<div style="color:${C.info}">[VERIFY] $ stat -c "%A %a %G" ${path}</div>`);
    out.push(`<div style="color:${C.ok}">${info.sym}  ${mode}  ${d.group}</div>`);

    if (info.sgid) {
      out.push(`<div style="color:${C.ok}">[OK]    SGID bit set — 's' visible in group execute position</div>`);
      out.push(`<div style="color:${C.info}">[INFO]  New files will inherit group '${d.group}' automatically</div>`);
    }
    if (info.sticky) {
      out.push(`<div style="color:${C.ok}">[OK]    Sticky bit set — 't' visible in other execute position</div>`);
      out.push(`<div style="color:${C.info}">[INFO]  Only file owners can delete their own files</div>`);
    }
    return out;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // SIMULATE: chown
  // ──────────────────────────────────────────────────────────────────────────
  function simChown(dirKey, group) {
    const path = `/srv/shared/${dirKey}`;
    const d    = ACL_STATE[dirKey];
    const out  = [];
    const prev = d.group;

    out.push(`<div style="color:${C.ok}">$ sudo chown root:${group} ${path}</div>`);
    d.group = group;

    out.push(`<div style="color:${C.ok}">[OK]    Owner changed: root:${prev} → root:${group}</div>`);
    out.push('');
    out.push(`<div style="color:${C.info}">[VERIFY] $ stat -c "%U %G" ${path}</div>`);
    out.push(`<div style="color:${C.ok}">root  ${group}</div>`);
    out.push('');
    if (d.sgid) {
      out.push(`<div style="color:${C.info}">[INFO]  SGID is active — new files will now inherit group '${group}'</div>`);
    }
    out.push(`<div style="color:${C.warn}">[NOTE]  ACL entries for old group '${prev}' may need updating</div>`);
    return out;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // SIMULATE: getfacl -R backup
  // ──────────────────────────────────────────────────────────────────────────
  function simBackup() {
    const now = new Date();
    const stamp = now.toISOString().replace(/[-T:.Z]/g, '').substring(0, 8);
    const file = `/var/backup/acl-snapshots/acl_backup_${stamp}.txt`;
    const out  = [];

    out.push(`<div style="color:${C.ok}">$ getfacl -R /srv/shared > ${file}</div>`);
    out.push(`<div style="color:${C.info}">[INFO]  Recursively dumping ACLs for /srv/shared ...</div>`);
    out.push('');
    let totalEntries = 0;
    Object.keys(ACL_STATE).forEach(dir => {
      const d = ACL_STATE[dir];
      const count = d.acl.length + d.default.length + 3; // +3 for file/owner/group comments
      totalEntries += count;
      out.push(`<div style="color:${C.plain}">  /srv/shared/${dir}: ${d.acl.length} access + ${d.default.length} default ACL entries</div>`);
    });
    out.push('');
    out.push(`<div style="color:${C.ok}">[OK]    ACL snapshot: ${file}</div>`);
    out.push(`<div style="color:${C.info}">[INFO]  ${totalEntries} ACL entries captured across 5 directories</div>`);
    out.push(`<div style="color:${C.info}">[INFO]  Symlink: /var/backup/acl-snapshots/latest.txt → ${file}</div>`);
    out.push('');
    out.push(`<div style="color:${C.info}">[RESTORE] To restore: sudo setfacl --restore=${file}</div>`);
    out.push(`<div style="color:${C.info}">[RESTORE] Or:         sudo setfacl --restore=/var/backup/acl-snapshots/latest.txt</div>`);
    return out;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // SIMULATE: SGID test (create file, check group inheritance)
  // ──────────────────────────────────────────────────────────────────────────
  function simSgidTest(dirKey) {
    const d    = ACL_STATE[dirKey];
    const path = `/srv/shared/${dirKey}`;
    const out  = [];

    out.push(`<div style="color:${C.ok}">$ su -s /bin/bash alice -c "touch ${path}/testfile.txt"</div>`);
    out.push(`<div style="color:${C.info}">[INFO]  User 'alice' (primary group: users) creates a file inside ${path}</div>`);
    out.push('');
    out.push(`<div style="color:${C.ok}">$ stat -c "%U %G %A" ${path}/testfile.txt</div>`);

    if (d.sgid) {
      out.push(`<div style="color:${C.ok}">alice  <span style="color:${C.group}">${d.group}</span>  -rw-rw-r--</div>`);
      out.push('');
      out.push(`<div style="color:${C.ok}">[OK]    SGID inheritance confirmed!</div>`);
      out.push(`<div style="color:${C.ok}">[OK]    File group is '${d.group}' (parent dir group), NOT 'users' (alice's primary group)</div>`);
      out.push(`<div style="color:${C.info}">[INFO]  All team members in '${d.group}' can now access this file</div>`);
    } else {
      out.push(`<div style="color:${C.plain}">alice  users  -rw-rw-r--</div>`);
      out.push('');
      out.push(`<div style="color:${C.warn}">[WARN]  SGID is NOT set on this directory</div>`);
      out.push(`<div style="color:${C.warn}">[WARN]  File group is 'users' (alice's primary) — not '${d.group}'</div>`);
      out.push(`<div style="color:${C.info}">[FIX]   Run: sudo chmod g+s ${path}</div>`);
    }
    return out;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // RENDER OUTPUT
  // ──────────────────────────────────────────────────────────────────────────
  function renderOutput(lines, exitCode) {
    const body     = document.getElementById('play-term-body');
    const exitEl   = document.getElementById('play-exit-code');
    if (!body || !exitEl) return;

    body.innerHTML = lines.join('\n');
    body.scrollTop = 0;

    exitEl.textContent = `exit: ${exitCode}`;
    exitEl.className   = `play-term-exit-code exit-${exitCode}`;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // PERM PREVIEW
  // ──────────────────────────────────────────────────────────────────────────
  function updatePermPreview() {
    const r = document.getElementById('perm-r')?.checked;
    const w = document.getElementById('perm-w')?.checked;
    const x = document.getElementById('perm-x')?.checked;
    const perm = (r ? 'r' : '-') + (w ? 'w' : '-') + (x ? 'x' : '-');
    const preview = document.getElementById('play-perm-preview');
    if (preview) {
      preview.textContent = perm;
      preview.style.color = perm === 'rwx' ? 'var(--green)' : perm === '---' ? 'var(--red)' : 'var(--amber)';
    }
    return perm;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // FIELD VISIBILITY
  // ──────────────────────────────────────────────────────────────────────────
  function updateFieldVisibility(op) {
    const groupField  = document.getElementById('play-group-field');
    const permsField  = document.getElementById('play-perms-field');
    const chmodField  = document.getElementById('play-chmod-field');
    if (!groupField || !permsField || !chmodField) return;

    const showGroup  = ['setfacl-m', 'setfacl-d', 'setfacl-x', 'chown'].includes(op);
    const showPerms  = ['setfacl-m', 'setfacl-d'].includes(op);
    const showChmod  = op === 'chmod';

    groupField.classList.toggle('hidden', !showGroup);
    permsField.classList.toggle('hidden', !showPerms);
    chmodField.classList.toggle('hidden', !showChmod);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // APPLY SCENARIO PRESET
  // ──────────────────────────────────────────────────────────────────────────
  function applyScenario(key) {
    if (!key) return;
    const s = SCENARIOS[key];
    if (!s) return;

    const dirEl   = document.getElementById('play-dir');
    const opEl    = document.getElementById('play-op');
    const groupEl = document.getElementById('play-group');
    const rEl     = document.getElementById('perm-r');
    const wEl     = document.getElementById('perm-w');
    const xEl     = document.getElementById('perm-x');
    const chmodEl = document.getElementById('play-chmod-mode');

    if (dirEl)   dirEl.value   = s.dir;
    if (opEl)    opEl.value    = s.op;
    if (groupEl) groupEl.value = s.group;
    if (rEl)     rEl.checked   = !!s.r;
    if (wEl)     wEl.checked   = !!s.w;
    if (xEl)     xEl.checked   = !!s.x;
    if (chmodEl && s.chmodMode) chmodEl.value = s.chmodMode;

    updatePermPreview();
    updateFieldVisibility(s.op);
    updateChips(s.dir);
    updatePlayGauges(s.dir, s.op);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // RUN SIMULATION
  // ──────────────────────────────────────────────────────────────────────────
  function runSimulation() {
    const dirEl      = document.getElementById('play-dir');
    const opEl       = document.getElementById('play-op');
    const groupEl    = document.getElementById('play-group');
    const chmodEl    = document.getElementById('play-chmod-mode');
    const titleEl    = document.getElementById('play-term-title');

    if (!dirEl || !opEl) return;

    const dirKey  = dirEl.value;
    const op      = opEl.value;
    const group   = groupEl?.value || 'dev_team';
    const perm    = updatePermPreview();
    const chMode  = chmodEl?.value || '2770';
    const path    = `/srv/shared/${dirKey}`;

    if (titleEl) titleEl.textContent = `ACL Simulator — root@vault-01 — ${path}`;

    let outputLines = [];
    let exitCode    = 0;

    switch (op) {
      case 'getfacl':
        outputLines = simGetfacl(dirKey);
        break;
      case 'setfacl-m':
        outputLines = simSetfaclM(dirKey, group, perm, false);
        break;
      case 'setfacl-d':
        outputLines = simSetfaclM(dirKey, group, perm, true);
        break;
      case 'setfacl-x':
        outputLines = simSetfaclX(dirKey, group);
        break;
      case 'setfacl-b':
        outputLines = simSetfaclB(dirKey);
        break;
      case 'chmod':
        outputLines = simChmod(dirKey, chMode);
        break;
      case 'chown':
        outputLines = simChown(dirKey, group);
        break;
      case 'backup':
        outputLines = simBackup();
        break;
      default:
        outputLines = [`<div style="color:var(--amber)">[WARN] Unknown operation: ${op}</div>`];
        exitCode = 1;
    }

    // Add prompt footer
    outputLines.push('');
    outputLines.push(`<div style="color:var(--green)">root@vault-01:~# <span style="display:inline-block;width:7px;height:13px;background:var(--green);vertical-align:middle;animation:blink 1.1s step-end infinite;margin-left:2px;"></span></div>`);

    // Special: SGID test scenario
    const scenarioEl = document.getElementById('play-scenario');
    if (scenarioEl?.value === 'sgid-test' && op === 'getfacl') {
      outputLines = simSgidTest(dirKey);
      outputLines.push('');
      outputLines.push(`<div style="color:var(--green)">root@vault-01:~#</div>`);
    }

    renderOutput(outputLines, exitCode);
    updateChips(dirKey);
    updatePlayGauges(dirKey, op);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // INIT
  // ──────────────────────────────────────────────────────────────────────────
  function init() {
    const scenarioEl = document.getElementById('play-scenario');
    const dirEl      = document.getElementById('play-dir');
    const opEl       = document.getElementById('play-op');
    const runBtn     = document.getElementById('play-run-btn');
    const rEl        = document.getElementById('perm-r');
    const wEl        = document.getElementById('perm-w');
    const xEl        = document.getElementById('perm-x');

    if (!runBtn) return;

    // Scenario selector → auto-fill fields
    scenarioEl?.addEventListener('change', () => {
      applyScenario(scenarioEl.value);
    });

    // Dir/op changes → update chips and visibility
    dirEl?.addEventListener('change', () => {
      const dirKey = dirEl.value;
      updateChips(dirKey);
      updatePlayGauges(dirKey, opEl?.value || 'getfacl');
    });

    opEl?.addEventListener('change', () => {
      updateFieldVisibility(opEl.value);
    });

    // Perm checkboxes → update preview
    [rEl, wEl, xEl].forEach(el => {
      el?.addEventListener('change', updatePermPreview);
    });

    // Run button
    runBtn.addEventListener('click', runSimulation);

    // Initial state
    const initDir = dirEl?.value || 'dev_team';
    updateChips(initDir);
    updateFieldVisibility(opEl?.value || 'getfacl');
    updatePermPreview();

    // Init play gauges at 0 then animate to real values after a short delay
    setTimeout(() => {
      updatePlayGauges(initDir, opEl?.value || 'getfacl');
    }, 800);
  }

  // Run on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
