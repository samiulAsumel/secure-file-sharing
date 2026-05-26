// main.js — Secure File Sharing Environment  v1.0.0
// Hero terminal · Script explorer · Concepts · Skills · Scroll reveal
'use strict';

// ════════════════════════════════════════════════════════════════════════════
// SKILLS DATA
// ════════════════════════════════════════════════════════════════════════════
const SKILLS = [
  { label: 'chmod (permission bits)',    pct: 95, desc: 'Numeric/symbolic modes, SGID (2xxx), sticky (1xxx), umask interaction' },
  { label: 'chown (ownership)',          pct: 93, desc: 'chown user:group, -R recursive, lchown for symlinks, ownership inheritance' },
  { label: 'SGID on directories',        pct: 92, desc: 'chmod g+s / chmod 2770 — group inheritance for collaborative directories' },
  { label: 'setfacl (-m, -d, -R, -x)',  pct: 90, desc: 'Named user/group ACLs, default ACLs (-d), recursive (-R), remove (-x/-b)' },
  { label: 'getfacl (audit & backup)',   pct: 90, desc: 'Reading ACL entries, getfacl -R for recursive backup, setfacl --restore' },
  { label: 'Default ACL inheritance',    pct: 88, desc: '-d flag propagates ACLs to all new files — self-maintaining permissions' },
  { label: 'ACL mask calculation',       pct: 85, desc: 'mask::rwx as upper bound, effective permissions, recalculation after -m' },
  { label: 'Filesystem ACL support',     pct: 87, desc: 'ext4/XFS defaults on RHEL 9, findmnt OPTIONS check, tune2fs acl flag' },
  { label: 'Sticky bit (chmod +t)',      pct: 88, desc: '1777 on shared temp dirs — only file owner can delete own files' },
  { label: 'Modular Bash scripting',     pct: 92, desc: 'set -euo pipefail, trap ERR, source modules, export -f, dry-run pattern' },
  { label: 'Permission audit (getfacl)', pct: 87, desc: 'stat -c "%A/%a/%G", getfacl verification, structured audit log output' },
  { label: 'Idempotent install pattern', pct: 90, desc: 'getent group check, --dry-run flag, skip-if-exists, verified deployment' },
];

// ════════════════════════════════════════════════════════════════════════════
// HERO TERMINAL SEQUENCES
// ════════════════════════════════════════════════════════════════════════════
const TERMINAL_SEQUENCES = [
  {
    cmd: 'sudo bash secure_share_setup.sh --verbose',
    lines: [
      { cls: 'tline-dim',   text: '╔══════════════════════════════════════════════════════╗' },
      { cls: 'tline-dim',   text: '║  Secure File Sharing Environment Setup  v1.0.0       ║' },
      { cls: 'tline-dim',   text: '╚══════════════════════════════════════════════════════╝' },
      { cls: 'tline-info',  text: '[10:02:01] [INFO ] [HEALTH      ] Starting pre-flight checks' },
      { cls: 'tline-ok',    text: '[10:02:01] [OK   ] [HEALTH      ] All required commands present' },
      { cls: 'tline-ok',    text: '[10:02:01] [OK   ] [HEALTH      ] Filesystem: xfs — ACL supported by default' },
      { cls: 'tline-info',  text: '[10:02:02] [INFO ] [GROUPS      ] Creating sharing groups' },
      { cls: 'tline-ok',    text: '[10:02:02] [OK   ] [GROUPS      ] Created group: dev_team (GID=498)' },
      { cls: 'tline-ok',    text: '[10:02:02] [OK   ] [GROUPS      ] Created group: finance (GID=497)' },
      { cls: 'tline-ok',    text: '[10:02:02] [OK   ] [GROUPS      ] Created group: managers (GID=496)' },
      { cls: 'tline-info',  text: '[10:02:03] [INFO ] [DIRS        ] Creating directory structure' },
      { cls: 'tline-ok',    text: '[10:02:03] [OK   ] [DIRS        ] dev_team/ (chown root:dev_team, chmod 2770) — SGID set' },
      { cls: 'tline-ok',    text: '[10:02:03] [OK   ] [DIRS        ] finance/  (chown root:finance,  chmod 2770) — SGID set' },
      { cls: 'tline-ok',    text: '[10:02:03] [OK   ] [DIRS        ] reports/  (chown root:managers,  chmod 2750) — SGID set' },
      { cls: 'tline-info',  text: '[10:02:04] [INFO ] [ACL         ] Applying Access Control Lists' },
      { cls: 'tline-ok',    text: '[10:02:04] [OK   ] [ACL         ] dev_team/: ACL applied (dev_team=rwx | managers=r-x)' },
      { cls: 'tline-ok',    text: '[10:02:04] [OK   ] [ACL         ] finance/:  ACL applied (finance=rwx  | managers=r-x)' },
      { cls: 'tline-ok',    text: '[10:02:04] [OK   ] [ACL         ] reports/:  ACL applied (managers=rwx | finance=r-x)' },
      { cls: 'tline-ok',    text: '[10:02:04] [OK   ] [ACL         ] All ACL rules applied — default ACLs active' },
      { cls: 'tline-info',  text: '[10:02:05] [INFO ] [AUDIT       ] Starting permission audit' },
      { cls: 'tline-ok',    text: '[10:02:05] [OK   ] [AUDIT       ] dev_team/: drwxrws--- SGID confirmed, default ACL present' },
      { cls: 'tline-ok',    text: '[10:02:05] [OK   ] [AUDIT       ] finance/:  drwxrws--- SGID confirmed, default ACL present' },
      { cls: 'tline-ok',    text: '[10:02:05] [OK   ] [AUDIT       ] All 5 directories passed audit' },
      { cls: 'tline-ok',    text: '[10:02:05] [OK   ] [ACL-BACKUP  ] Snapshot: acl_snapshot_2026-05-26_10-02-05.txt (89 lines)' },
      { cls: 'tline-ok',    text: '  ✓ health_check  ✓ setup_groups  ✓ setup_dirs  ✓ apply_acl  ✓ audit_perms  ✓ acl_backup' },
    ],
  },
  {
    cmd: 'getfacl /srv/shared/dev_team',
    lines: [
      { cls: 'tline-comment', text: '# file: /srv/shared/dev_team' },
      { cls: 'tline-comment', text: '# owner: root' },
      { cls: 'tline-comment', text: '# group: dev_team' },
      { cls: 'tline-comment', text: '# flags: -s-              ← s = SGID bit set' },
      { cls: 'tline-plain',   text: 'user::rwx' },
      { cls: 'tline-plain',   text: 'group::rwx' },
      { cls: 'tline-ok',      text: 'group:managers:r-x        ← named group ACL (read-only)' },
      { cls: 'tline-ok',      text: 'group:devops:rwx          ← named group ACL (full admin)' },
      { cls: 'tline-plain',   text: 'mask::rwx' },
      { cls: 'tline-warn',    text: 'other::---                ← world: no access' },
      { cls: 'tline-dim',     text: '--- default ACLs (inherited by new files) ---' },
      { cls: 'tline-info',    text: 'default:user::rwx' },
      { cls: 'tline-info',    text: 'default:group::rwx' },
      { cls: 'tline-info',    text: 'default:group:managers:r-x' },
      { cls: 'tline-info',    text: 'default:group:devops:rwx' },
      { cls: 'tline-info',    text: 'default:other::---' },
    ],
  },
  {
    cmd: 'sudo bash tests/test_access.sh',
    lines: [
      { cls: 'tline-dim',   text: '── dev_team user access ──────────────────────────' },
      { cls: 'tline-ok',    text: '[PASS] testuser_dev_team CAN access (-r) /srv/shared/dev_team' },
      { cls: 'tline-ok',    text: '[PASS] testuser_dev_team CAN write /srv/shared/dev_team' },
      { cls: 'tline-ok',    text: '[PASS] testuser_dev_team CORRECTLY DENIED (-r) /srv/shared/finance' },
      { cls: 'tline-dim',   text: '── managers user access ─────────────────────────' },
      { cls: 'tline-ok',    text: '[PASS] testuser_managers CAN access (-r) /srv/shared/dev_team' },
      { cls: 'tline-ok',    text: '[PASS] testuser_managers write DENIED /srv/shared/dev_team' },
      { cls: 'tline-ok',    text: '[PASS] testuser_managers CAN write /srv/shared/reports' },
      { cls: 'tline-dim',   text: '── SGID group inheritance ───────────────────────' },
      { cls: 'tline-ok',    text: '[PASS] SGID: new file inherited group \'dev_team\' ✓' },
      { cls: 'tline-ok',    text: '[PASS] Default ACL: file inherited entry \'group:managers\' ✓' },
      { cls: 'tline-dim',   text: '' },
      { cls: 'tline-ok',    text: '══ 18 PASS, 0 FAIL (total 18) ══' },
    ],
  },
];

// ════════════════════════════════════════════════════════════════════════════
// UTILITIES
// ════════════════════════════════════════════════════════════════════════════
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2400);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }
  showToast('✓ Copied to clipboard');
}

function escHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ════════════════════════════════════════════════════════════════════════════
// SCROLL PROGRESS BAR
// ════════════════════════════════════════════════════════════════════════════
function initProgressBar() {
  const bar = document.getElementById('progress-bar');
  if (!bar) return;
  const update = () => {
    const scrolled = document.documentElement.scrollTop;
    const total = document.documentElement.scrollHeight - document.documentElement.clientHeight;
    bar.style.width = (total > 0 ? (scrolled / total) * 100 : 0) + '%';
  };
  window.addEventListener('scroll', update, { passive: true });
}

// ════════════════════════════════════════════════════════════════════════════
// HEADER SCROLL STATE
// ════════════════════════════════════════════════════════════════════════════
function initHeader() {
  const header = document.querySelector('.site-header');
  if (!header) return;
  window.addEventListener('scroll', () => {
    header.classList.toggle('scrolled', window.scrollY > 20);
  }, { passive: true });
}

// ════════════════════════════════════════════════════════════════════════════
// MOBILE HAMBURGER
// ════════════════════════════════════════════════════════════════════════════
function initHamburger() {
  const btn     = document.getElementById('hamburger');
  const overlay = document.getElementById('mobile-nav-overlay');
  if (!btn || !overlay) return;
  const close = () => {
    btn.classList.remove('open');
    btn.setAttribute('aria-expanded', 'false');
    overlay.classList.remove('open');
  };
  btn.addEventListener('click', () => {
    const open = btn.classList.toggle('open');
    btn.setAttribute('aria-expanded', open);
    overlay.classList.toggle('open', open);
  });
  overlay.querySelectorAll('.mnav-link').forEach(l => l.addEventListener('click', close));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
}

// ════════════════════════════════════════════════════════════════════════════
// SCROLL REVEAL
// ════════════════════════════════════════════════════════════════════════════
function initReveal() {
  if (!('IntersectionObserver' in window)) {
    document.querySelectorAll('.reveal').forEach(el => el.classList.add('visible'));
    return;
  }
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('visible'); io.unobserve(e.target); }
    });
  }, { threshold: 0.1 });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));
}

// ════════════════════════════════════════════════════════════════════════════
// HERO TERMINAL  (type command → print lines → loop)
// ════════════════════════════════════════════════════════════════════════════
let termIdx = 0;

function typeCmd(el, cmd, cb) {
  el.textContent = '';
  let i = 0;
  const t = setInterval(() => {
    el.textContent += cmd[i++];
    if (i >= cmd.length) { clearInterval(t); setTimeout(cb, 400); }
  }, 26);
}

function appendTermLine(container, cls, text, cb) {
  const div = document.createElement('div');
  div.className = cls;
  div.textContent = text;
  div.style.opacity = '0';
  container.appendChild(div);
  requestAnimationFrame(() => {
    div.style.transition = 'opacity 0.18s';
    div.style.opacity = '1';
  });
  container.scrollTop = container.scrollHeight;
  setTimeout(cb, 160);
}

function runTermSequence() {
  const seq      = TERMINAL_SEQUENCES[termIdx % TERMINAL_SEQUENCES.length];
  const cmdEl    = document.getElementById('term-cmd');
  const linesEl  = document.getElementById('term-lines');
  if (!cmdEl || !linesEl) return;

  linesEl.innerHTML = '';
  let lineIdx = 0;

  typeCmd(cmdEl, seq.cmd, () => {
    function nextLine() {
      if (lineIdx >= seq.lines.length) {
        // Show cursor, then cycle after delay
        const cur = document.createElement('div');
        cur.className = 'tline-cmd';
        cur.innerHTML = '$ <span class="term-cursor"></span>';
        linesEl.appendChild(cur);
        termIdx++;
        setTimeout(runTermSequence, 3800);
        return;
      }
      const { cls, text } = seq.lines[lineIdx++];
      appendTermLine(linesEl, cls, text, nextLine);
    }
    nextLine();
  });
}

function initHeroTerminal() {
  const termEl = document.querySelector('.hero-terminal');
  if (termEl) setTimeout(runTermSequence, 600);
}

// ════════════════════════════════════════════════════════════════════════════
// SCRIPT EXPLORER
// ════════════════════════════════════════════════════════════════════════════
let activeScriptId = '';

function badgeHTML(badges) {
  const map = {
    bash: ['badge-bash', 'BASH'], module: ['badge-mod', 'MODULE'],
    root: ['badge-root', 'ROOT'], test: ['badge-test', 'TEST'],
    config: ['badge-config', 'CONF'], orchestrator: ['badge-orch', 'CORE'],
  };
  return (badges || []).map(b => {
    const [cls, label] = map[b] || ['badge-bash', b.toUpperCase()];
    return `<span class="script-badge ${cls}">${label}</span>`;
  }).join('');
}

function renderScriptNav(filter = '') {
  const navList = document.getElementById('script-nav-list');
  if (!navList) return;
  const lc = filter.toLowerCase();
  navList.innerHTML = '';
  SCRIPTS_DATA
    .filter(s => !lc || s.name.toLowerCase().includes(lc) || s.description.toLowerCase().includes(lc))
    .forEach(s => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.className = 'script-nav-btn' + (activeScriptId === s.id ? ' active' : '');
      btn.dataset.id = s.id;
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(activeScriptId === s.id));
      btn.innerHTML = `<span class="script-nav-icon">›</span>${escHtml(s.name)}`;
      btn.addEventListener('click', () => {
        activeScriptId = s.id;
        renderScriptNav(filter);
        renderScriptContent(s.id);
      });
      li.appendChild(btn);
      navList.appendChild(li);
    });
}

function renderScriptContent(id) {
  const content = document.getElementById('scripts-content');
  if (!content) return;
  const s = SCRIPTS_DATA.find(x => x.id === id);
  if (!s) return;
  content.innerHTML = `
    <div class="script-header">
      <h3 class="script-title">${escHtml(s.name)}</h3>
      <div class="script-badges">${badgeHTML(s.badges)}</div>
    </div>
    <p class="script-desc">${escHtml(s.description)}</p>
    <div class="script-code-wrap">
      <button class="script-code-copy" data-copyid="script-code-${id}">COPY</button>
      <pre><code class="language-bash" id="script-code-${id}">${escHtml(s.code)}</code></pre>
    </div>`;
  if (window.hljs) {
    content.querySelectorAll('pre code').forEach(el => hljs.highlightElement(el));
  }
  content.querySelector('.script-code-copy')?.addEventListener('click', function () {
    const codeEl = document.getElementById(`script-code-${id}`);
    if (codeEl) copyText(codeEl.textContent.trim());
  });
}

function initScriptExplorer() {
  if (!document.getElementById('script-nav-list')) return;
  activeScriptId = SCRIPTS_DATA[0]?.id || '';
  renderScriptNav();
  renderScriptContent(activeScriptId);

  const searchInput = document.getElementById('scripts-search');
  if (searchInput) {
    searchInput.addEventListener('input', e => renderScriptNav(e.target.value));
    document.addEventListener('keydown', e => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault(); searchInput.focus();
      }
    });
  }
}

// ════════════════════════════════════════════════════════════════════════════
// SKILLS BARS
// ════════════════════════════════════════════════════════════════════════════
function renderSkills() {
  const grid = document.getElementById('skills-grid');
  if (!grid) return;
  grid.innerHTML = '';
  SKILLS.forEach(s => {
    const div = document.createElement('div');
    div.className = 'skill-item reveal';
    div.innerHTML = `
      <div class="skill-top">
        <span class="skill-label">${escHtml(s.label)}</span>
        <span class="skill-pct">${s.pct}%</span>
      </div>
      <div class="skill-bar"><div class="skill-fill" style="--pct:${s.pct}%"></div></div>
      <div class="skill-desc">${escHtml(s.desc)}</div>`;
    grid.appendChild(div);
  });

  // Animate fills when they enter viewport
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        const fill = e.target.querySelector('.skill-fill');
        if (fill) setTimeout(() => fill.classList.add('done'), 120);
        io.unobserve(e.target);
      }
    });
  }, { threshold: 0.3 });
  grid.querySelectorAll('.skill-item').forEach(el => io.observe(el));
}

// ════════════════════════════════════════════════════════════════════════════
// ACTIVE NAV HIGHLIGHTING (IntersectionObserver)
// ════════════════════════════════════════════════════════════════════════════
function initActiveNav() {
  const sections = document.querySelectorAll('section[id]');
  const navLinks = document.querySelectorAll('.header-nav a[href^="#"]');
  if (!sections.length || !navLinks.length) return;
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        navLinks.forEach(l => l.classList.remove('active'));
        const active = document.querySelector(`.header-nav a[href="#${e.target.id}"]`);
        if (active) active.classList.add('active');
      }
    });
  }, { rootMargin: '-40% 0px -55% 0px' });
  sections.forEach(s => io.observe(s));
}

// ════════════════════════════════════════════════════════════════════════════
// COPY BUTTONS (global)
// ════════════════════════════════════════════════════════════════════════════
function initCopyButtons() {
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-copy]');
    if (!btn) return;
    const el = document.getElementById(btn.dataset.copy);
    if (el) copyText(el.textContent.trim());
  });
}

// ════════════════════════════════════════════════════════════════════════════
// INIT
// ════════════════════════════════════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {
  initProgressBar();
  initHeader();
  initHamburger();
  initReveal();
  initHeroTerminal();
  initScriptExplorer();
  renderSkills();
  initActiveNav();
  initCopyButtons();
});
