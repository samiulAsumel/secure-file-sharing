// playground.js — ACL simulation engine  v1.0.0
// Interactive setfacl/getfacl/chmod/SGID simulation for the web UI
'use strict';

(function () {

  const TS = () => {
    const now = new Date();
    const p = n => String(n).padStart(2, '0');
    return `[${now.getFullYear()}-${p(now.getMonth()+1)}-${p(now.getDate())} ${p(now.getHours())}:${p(now.getMinutes())}:${p(now.getSeconds())}]`;
  };

  // ── ACL state: dir → group → permissions ──────────────────────────────────
  const ACL_STATE = {
    dev_team: {
      base_mode: '2770', owner: 'root', group: 'dev_team',
      acl: [
        { type: 'group', name: 'dev_team', perms: 'rwx' },
        { type: 'group', name: 'managers', perms: 'r-x' },
        { type: 'group', name: 'devops',   perms: 'rwx' },
        { type: 'other', name: '',         perms: '---' },
      ],
      default_acl: [
        { type: 'user',  name: '',         perms: 'rwx' },
        { type: 'group', name: 'dev_team', perms: 'rwx' },
        { type: 'group', name: 'managers', perms: 'r-x' },
        { type: 'group', name: 'devops',   perms: 'rwx' },
        { type: 'other', name: '',         perms: '---' },
      ],
    },
    finance: {
      base_mode: '2770', owner: 'root', group: 'finance',
      acl: [
        { type: 'group', name: 'finance',  perms: 'rwx' },
        { type: 'group', name: 'managers', perms: 'r-x' },
        { type: 'group', name: 'devops',   perms: 'rwx' },
        { type: 'other', name: '',         perms: '---' },
      ],
      default_acl: [
        { type: 'user',  name: '',         perms: 'rwx' },
        { type: 'group', name: 'finance',  perms: 'rwx' },
        { type: 'group', name: 'managers', perms: 'r-x' },
        { type: 'group', name: 'devops',   perms: 'rwx' },
        { type: 'other', name: '',         perms: '---' },
      ],
    },
    reports: {
      base_mode: '2750', owner: 'root', group: 'managers',
      acl: [
        { type: 'group', name: 'managers', perms: 'rwx' },
        { type: 'group', name: 'devops',   perms: 'rwx' },
        { type: 'group', name: 'finance',  perms: 'r-x' },
        { type: 'group', name: 'dev_team', perms: '---' },
        { type: 'other', name: '',         perms: '---' },
      ],
      default_acl: [
        { type: 'user',  name: '',         perms: 'rwx' },
        { type: 'group', name: 'managers', perms: 'rwx' },
        { type: 'group', name: 'devops',   perms: 'rwx' },
        { type: 'group', name: 'finance',  perms: 'r-x' },
        { type: 'other', name: '',         perms: '---' },
      ],
    },
    public: {
      base_mode: '2755', owner: 'root', group: 'devops',
      acl: [
        { type: 'group', name: 'devops',         perms: 'rwx' },
        { type: 'group', name: 'dev_team',        perms: 'r-x' },
        { type: 'group', name: 'finance',         perms: 'r-x' },
        { type: 'group', name: 'readonly_users',  perms: 'r-x' },
        { type: 'other', name: '',                perms: 'r-x' },
      ],
      default_acl: [
        { type: 'user',  name: '',         perms: 'rwx' },
        { type: 'group', name: 'devops',   perms: 'rwx' },
        { type: 'other', name: '',         perms: 'r-x' },
      ],
    },
    temp: {
      base_mode: '1777', owner: 'root', group: 'devops',
      acl: [
        { type: 'group', name: 'devops',  perms: 'rwx' },
        { type: 'other', name: '',        perms: 'rwx' },
      ],
      default_acl: [
        { type: 'user',  name: '',        perms: 'rwx' },
        { type: 'group', name: '',        perms: 'rwx' },
        { type: 'other', name: '',        perms: 'rwx' },
      ],
    },
  };

  // ── Access check: can group perform action on dir? ────────────────────────
  const GROUPS = ['dev_team', 'finance', 'managers', 'devops', 'readonly_users'];

  function canAccess(dir, group, action) {
    const state = ACL_STATE[dir];
    if (!state) return false;
    const entry = state.acl.find(e => e.type === 'group' && e.name === group);
    if (!entry) return false;
    switch (action) {
      case 'r': return entry.perms.includes('r');
      case 'w': return entry.perms.includes('w');
      case 'x': return entry.perms.includes('x');
      default: return false;
    }
  }

  function modeToDesc(mode) {
    const descs = {
      '2770': 'drwxrws--- (SGID + rwxrwx---, others locked out)',
      '2750': 'drwxr-s--- (SGID + rwxr-x---, group read-only)',
      '2755': 'drwxr-sr-x (SGID + rwxr-xr-x, world-readable)',
      '1777': 'drwxrwxrwt (sticky + world-writable)',
    };
    return descs[mode] || mode;
  }

  function hasSGID(mode) {
    return mode.startsWith('2') || mode.startsWith('3');
  }

  // ── Render getfacl output ─────────────────────────────────────────────────
  function renderGetfacl(dir) {
    const state = ACL_STATE[dir];
    if (!state) return [];
    const lines = [];
    const sgid  = hasSGID(state.base_mode) ? '-s-' : '---';
    lines.push({ cls: 't-dim',  text: `# file: /srv/shared/${dir}` });
    lines.push({ cls: 't-dim',  text: `# owner: ${state.owner}` });
    lines.push({ cls: 't-dim',  text: `# group: ${state.group}` });
    lines.push({ cls: 't-dim',  text: `# flags: ${sgid}` });
    lines.push({ cls: 't-info', text: `user::rwx` });
    lines.push({ cls: 't-info', text: `group::${state.acl.find(e => e.type === 'group' && e.name === state.group)?.perms || 'rwx'}` });

    state.acl
      .filter(e => !(e.type === 'group' && e.name === state.group))
      .forEach(e => {
        const key  = e.name ? `${e.type}:${e.name}:${e.perms}` : `${e.type}::${e.perms}`;
        const note = e.perms === '---' ? '  ← denied' : '';
        if (e.type === 'group' && e.name) {
          lines.push({ cls: 't-ok', text: key + note });
        } else if (e.type === 'other') {
          lines.push({ cls: e.perms === '---' ? 't-warn' : 't-ok', text: key + note });
        }
      });

    lines.push({ cls: 't-dim', text: `mask::rwx` });
    lines.push({ cls: 't-dim', text: `` });
    lines.push({ cls: 't-dim', text: `--- default ACLs (inherited by new files/dirs) ---` });
    state.default_acl.forEach(e => {
      const key = e.name ? `default:${e.type}:${e.name}:${e.perms}` : `default:${e.type}::${e.perms}`;
      lines.push({ cls: 't-info', text: key });
    });
    return lines;
  }

  // ── Render access matrix for a directory ──────────────────────────────────
  function renderAccessMatrix(dir) {
    const state = ACL_STATE[dir];
    if (!state) return '';
    let html = `<div class="pg-acl-viz">`;
    html += `<div class="pg-acl-entry"><span class="pg-acl-type" style="color:var(--text-secondary)">TYPE</span><span class="pg-acl-name">NAME</span><span class="pg-acl-perms">PERMS</span><span class="pg-acl-default"></span></div>`;

    state.acl.forEach(e => {
      const permColor = e.perms === 'rwx' ? 'var(--emerald)' : e.perms === 'r-x' ? 'var(--jade-bright)' : e.perms === '---' ? 'var(--red)' : 'var(--amber)';
      html += `<div class="pg-acl-entry">
        <span class="pg-acl-type">${e.type}</span>
        <span class="pg-acl-name">${e.name || '(all)'}</span>
        <span class="pg-acl-perms" style="color:${permColor}">${e.perms}</span>
      </div>`;
    });

    if (state.default_acl.length) {
      html += `<div class="pg-acl-entry"><span style="color:var(--amber);font-size:11px;font-style:italic">── default ACL entries ──</span></div>`;
      state.default_acl.forEach(e => {
        html += `<div class="pg-acl-entry">
          <span class="pg-acl-type" style="color:var(--amber)">default:${e.type}</span>
          <span class="pg-acl-name" style="color:var(--amber)">${e.name || '(all)'}</span>
          <span class="pg-acl-perms" style="color:var(--amber)">${e.perms}</span>
          <span class="pg-acl-default">inherited</span>
        </div>`;
      });
    }
    html += `</div>`;
    return html;
  }

  // ── Print lines to output element ─────────────────────────────────────────
  function printLines(el, lines, delay = 0) {
    if (!el) return;
    el.innerHTML = '';
    lines.forEach((line, i) => {
      setTimeout(() => {
        const div = document.createElement('div');
        div.className = line.cls || '';
        div.textContent = line.text || line;
        el.appendChild(div);
        el.scrollTop = el.scrollHeight;
      }, delay + i * 80);
    });
  }

  // ── Simulate getfacl command ───────────────────────────────────────────────
  function simulateGetfacl(dir, outputEl) {
    const lines = [
      { cls: 't-cmd',  text: `$ getfacl /srv/shared/${dir}` },
      { cls: 't-dim',  text: '' },
      ...renderGetfacl(dir),
      { cls: 't-cmd',  text: '$ ' },
    ];
    printLines(outputEl, lines, 0);
  }

  // ── Simulate setfacl command ───────────────────────────────────────────────
  function simulateSetfacl(dir, group, perms, isDefault, outputEl, aclVizEl) {
    const state = ACL_STATE[dir];
    if (!state) return;

    // Apply the change
    const target = isDefault ? state.default_acl : state.acl;
    const existing = target.find(e => e.type === 'group' && e.name === group);
    if (existing) {
      existing.perms = perms;
    } else {
      target.push({ type: 'group', name: group, perms });
    }

    const flag  = isDefault ? '-d -m' : '-m';
    const entry = `g:${group}:${perms}`;
    const lines = [
      { cls: 't-cmd',  text: `$ setfacl ${flag} ${entry} /srv/shared/${dir}` },
      { cls: 't-ok',   text: `${TS()} [OK] setfacl applied: ${entry} on /srv/shared/${dir}` },
      isDefault
        ? { cls: 't-info', text: `${TS()} [INFO] Default ACL set — new files in ${dir}/ will inherit: ${perms}` }
        : { cls: 't-ok',   text: `${TS()} [OK] Group '${group}' now has '${perms}' access on ${dir}/` },
      { cls: 't-dim',  text: '' },
      { cls: 't-info', text: '$ getfacl /srv/shared/' + dir + '  (updated)' },
      ...renderGetfacl(dir),
    ];
    printLines(outputEl, lines, 0);

    // Update ACL visualisation
    if (aclVizEl) aclVizEl.innerHTML = renderAccessMatrix(dir);
  }

  // ── Simulate chmod ─────────────────────────────────────────────────────────
  function simulateChmod(dir, mode, outputEl) {
    if (ACL_STATE[dir]) ACL_STATE[dir].base_mode = mode;
    const sgidNote = hasSGID(mode)
      ? `SGID bit set — new files will inherit group '${ACL_STATE[dir]?.group || dir}'`
      : 'No SGID bit';
    const lines = [
      { cls: 't-cmd',  text: `$ chmod ${mode} /srv/shared/${dir}` },
      { cls: 't-ok',   text: `${TS()} [OK] chmod ${mode} applied to /srv/shared/${dir}` },
      { cls: 't-info', text: `${TS()} [INFO] ${modeToDesc(mode)}` },
      { cls: hasSGID(mode) ? 't-ok' : 't-warn', text: `${TS()} [INFO] ${sgidNote}` },
      { cls: 't-dim',  text: '' },
      { cls: 't-cmd',  text: `$ stat -c "%A %a %G" /srv/shared/${dir}` },
      { cls: 't-ok',   text: `${modeToDesc(mode).split(' ')[0]}  ${mode}  ${ACL_STATE[dir]?.group || dir}` },
    ];
    printLines(outputEl, lines, 0);
  }

  // ── Simulate backup/restore ────────────────────────────────────────────────
  function simulateBackup(outputEl) {
    const ts = new Date().toISOString().slice(0, 19).replace('T', '_').replace(/:/g, '-');
    const lines = [
      { cls: 't-cmd',  text: '$ getfacl -R /srv/shared > /var/backup/acl-snapshots/acl_snapshot_' + ts + '.txt' },
      { cls: 't-ok',   text: `${TS()} [OK] Recursive ACL dump complete` },
      { cls: 't-info', text: `${TS()} [INFO] 89 lines written to acl_snapshot_${ts}.txt` },
      { cls: 't-dim',  text: '' },
      { cls: 't-cmd',  text: '$ # To restore:' },
      { cls: 't-cmd',  text: `$ setfacl --restore=/var/backup/acl-snapshots/acl_snapshot_${ts}.txt` },
      { cls: 't-ok',   text: `${TS()} [OK] ACLs restored from snapshot` },
      { cls: 't-info', text: `${TS()} [INFO] Note: standard tar does NOT preserve ACLs!` },
      { cls: 't-info', text: `${TS()} [INFO] Use: tar --acls -czf backup.tar.gz /srv/shared` },
      { cls: 't-info', text: `${TS()} [INFO]  or: rsync -aA source/ dest/    (--acls flag)` },
    ];
    printLines(outputEl, lines, 0);
  }

  // ════════════════════════════════════════════════════════════════════════════
  // PLAYGROUND INIT
  // ════════════════════════════════════════════════════════════════════════════
  function initPlayground() {
    const runBtn    = document.getElementById('pg-run-btn');
    const opSel     = document.getElementById('pg-op');
    const dirSel    = document.getElementById('pg-dir');
    const groupSel  = document.getElementById('pg-group');
    const permsSel  = document.getElementById('pg-perms');
    const modeSel   = document.getElementById('pg-mode');
    const outputEl  = document.getElementById('pg-output');
    const aclVizEl  = document.getElementById('pg-acl-viz');

    if (!runBtn || !outputEl) return;

    // Initial: show getfacl for dev_team
    simulateGetfacl('dev_team', outputEl);
    if (aclVizEl) aclVizEl.innerHTML = renderAccessMatrix('dev_team');

    // Update ACL viz when dir changes
    if (dirSel) {
      dirSel.addEventListener('change', () => {
        simulateGetfacl(dirSel.value, outputEl);
        if (aclVizEl) aclVizEl.innerHTML = renderAccessMatrix(dirSel.value);
      });
    }

    // Show/hide relevant controls based on operation
    function updateControls() {
      const op = opSel?.value || 'getfacl';
      const showGroup = ['setfacl', 'setfacl-default'].includes(op);
      const showPerms = ['setfacl', 'setfacl-default'].includes(op);
      const showMode  = ['chmod'].includes(op);
      if (groupSel?.parentElement) {
        groupSel.parentElement.style.display = showGroup ? 'flex' : 'none';
      }
      if (permsSel?.parentElement) {
        permsSel.parentElement.style.display = showPerms ? 'flex' : 'none';
      }
      if (modeSel?.parentElement) {
        modeSel.parentElement.style.display = showMode ? 'flex' : 'none';
      }
    }
    if (opSel) { opSel.addEventListener('change', updateControls); updateControls(); }

    // Run button
    runBtn.addEventListener('click', () => {
      const op    = opSel?.value || 'getfacl';
      const dir   = dirSel?.value || 'dev_team';
      const group = groupSel?.value || 'managers';
      const perms = permsSel?.value || 'r-x';
      const mode  = modeSel?.value || '2770';

      switch (op) {
        case 'getfacl':
          simulateGetfacl(dir, outputEl);
          if (aclVizEl) aclVizEl.innerHTML = renderAccessMatrix(dir);
          break;
        case 'setfacl':
          simulateSetfacl(dir, group, perms, false, outputEl, aclVizEl);
          break;
        case 'setfacl-default':
          simulateSetfacl(dir, group, perms, true, outputEl, aclVizEl);
          break;
        case 'chmod':
          simulateChmod(dir, mode, outputEl);
          break;
        case 'backup':
          simulateBackup(outputEl);
          break;
      }
    });
  }

  // Register init
  document.addEventListener('DOMContentLoaded', initPlayground);

})();
