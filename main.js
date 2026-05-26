/* main.js — Secure File Sharing Environment  v2.0.0
   Hero terminal · Gauges · Script explorer with line numbers · ACL Audit tabs
   Skills grid · Pipeline fill + lighting · Scroll reveal · Count-up · Toast
   Quick-install copy buttons · Active nav · Scroll-to-top · Hamburger
   ─────────────────────────────────────────────────────────────────────────── */
'use strict';

// ════════════════════════════════════════════════════════════════════════════
// SKILLS DATA
// ════════════════════════════════════════════════════════════════════════════
const SKILLS = [
  { label: 'chmod / Special Bits',   desc: '2770 SGID, 1777 sticky, symbolic g+s, octal notation, stat verification', pct: 95 },
  { label: 'chown — Ownership',      desc: 'root:group ownership for SGID directories, recursive -R, stat verification', pct: 93 },
  { label: 'SGID on Directories',    desc: 'Set-Group-ID bit: new files inherit parent group, enabling team collaboration', pct: 95 },
  { label: 'setfacl — Apply ACLs',   desc: '-m (modify), -d -m (default), -R (recursive), -x (remove), -b (remove all)', pct: 92 },
  { label: 'getfacl — Read ACLs',    desc: 'View ACL entries, mask, default ACLs; -R dump for backup/restore with --restore', pct: 92 },
  { label: 'Default ACL Inheritance',desc: 'default: prefix; all new files/subdirs inherit parent ACL automatically', pct: 90 },
  { label: 'ACL Mask & Effective',   desc: 'Effective permission ceiling for named entries; mask::rwx limits all named ACLs', pct: 85 },
  { label: 'POSIX ACL Backup/Restore',desc: 'getfacl -R snapshot + setfacl --restore for disaster recovery', pct: 88 },
  { label: 'Bash Modular Scripting', desc: 'set -euo pipefail, trap ERR, log(), dry(), source modules, export -f', pct: 95 },
  { label: 'Idempotent Operations',  desc: 'getent group checks, mkdir -p, conditional ACL application, safe re-runs', pct: 90 },
  { label: 'Filesystem ACL Support', desc: 'findmnt FSTYPE detection, ext4/XFS/btrfs/tmpfs handling, kernel config check', pct: 85 },
  { label: 'Access Control Audit',   desc: 'Automated getfacl audit, SGID flag verification, other::--- enforcement', pct: 88 },
];

// ════════════════════════════════════════════════════════════════════════════
// HERO TERMINAL SEQUENCES
// ════════════════════════════════════════════════════════════════════════════
const TERMINAL_SEQUENCES = [
  {
    cmd: 'sudo secure-share-setup --verbose',
    lines: [
      { cls: 'term-line-info',  text: '[INFO]  === Secure File Sharing Setup v1.0.0 ===' },
      { cls: 'term-line-ok',    text: '[OK]    Health check passed — setfacl, getfacl, XFS ACL support detected' },
      { cls: 'term-line-ok',    text: '[OK]    Groups created: dev_team finance managers devops readonly_users' },
      { cls: 'term-line-ok',    text: '[OK]    Directories: /srv/shared/{dev_team,finance,reports,public,temp}' },
      { cls: 'term-line-ok',    text: '[OK]    SGID applied: dev_team(2770) finance(2770) reports(2750) public(2755)' },
      { cls: 'term-line-ok',    text: '[OK]    ACL rules applied: 24 entries across 5 directories' },
    ],
  },
  {
    cmd: 'getfacl /srv/shared/dev_team',
    lines: [
      { cls: 'term-line-info',  text: '# file: /srv/shared/dev_team' },
      { cls: 'term-line-info',  text: '# owner: root  |  # group: dev_team  |  # flags: -s-' },
      { cls: 'term-line-ok',    text: 'group::rwx  |  group:managers:r-x  |  group:devops:rwx' },
      { cls: 'term-line-ok',    text: 'mask::rwx   |  other::---' },
      { cls: 'term-line-plain', text: 'default:group::rwx  |  default:group:managers:r-x' },
    ],
  },
  {
    cmd: 'sudo setfacl -d -m g:managers:r-x /srv/shared/dev_team',
    lines: [
      { cls: 'term-line-ok',    text: '[OK]    Default ACL set: managers will inherit r-x on all new files' },
      { cls: 'term-line-ok',    text: '[VERIFY] touch /srv/shared/dev_team/report.txt' },
      { cls: 'term-line-ok',    text: '[VERIFY] getfacl report.txt → default:group:managers:r-x  ✓ inherited' },
      { cls: 'term-line-ok',    text: '[AUDIT]  All 5 directories: SGID verified, others::--- confirmed' },
    ],
  },
];

// ════════════════════════════════════════════════════════════════════════════
// GAUGE MATH  (r=38, circumference = 2π×38 ≈ 238.76)
//
// NOTE: these are SECURITY COVERAGE gauges — higher % = better/greener.
// Threshold logic is intentionally inverted vs server-load gauges:
//   ≥ 80% → green  (healthy, well-covered)
//   ≥ 60% → amber  (partial coverage — review recommended)
//   <  60% → red   (serious gap — action required)
// ════════════════════════════════════════════════════════════════════════════
const CIRC = 238.76;

function setGauge(arcId, textId, pct, displayText) {
  const arc  = document.getElementById(arcId);
  const text = document.getElementById(textId);
  if (!arc || !text) return;
  const clamped = Math.max(0, Math.min(100, pct));
  arc.style.strokeDasharray  = CIRC;
  arc.style.strokeDashoffset = CIRC * (1 - clamped / 100);
  // Security coverage: high = good (inverted from server-load gauges)
  if (clamped < 60)       arc.style.stroke = 'var(--red)';
  else if (clamped < 80)  arc.style.stroke = 'var(--amber)';
  else                    arc.style.stroke = 'var(--green)';
  text.textContent = displayText !== undefined ? displayText : clamped + '%';
}

function animateHeroGauges() {
  // Gauge 1 — SGID Coverage: 4/5 dirs have SGID (temp uses sticky) = 80%
  // Gauge 2 — ACL Applied:   all 5 dirs have ACLs = 100%
  // Gauge 3 — Groups Online: all 5 groups active  = 100%
  const METRICS = [
    { arc: 'gauge-arc-dir', text: 'gauge-pct-dir', pct: 80,  cap: 'gauge-cap-dir', capClass: 'ok',   capText: '4 / 5 dirs' },
    { arc: 'gauge-arc-acl', text: 'gauge-pct-acl', pct: 100, cap: 'gauge-cap-acl', capClass: 'ok',   capText: '24 rules'   },
    { arc: 'gauge-arc-grp', text: 'gauge-pct-grp', pct: 100, cap: 'gauge-cap-grp', capClass: 'ok',   capText: '5 / 5 active' },
  ];
  METRICS.forEach(({ arc, text, pct, cap, capClass, capText }, i) => {
    setTimeout(() => {
      setGauge(arc, text, pct);
      // Animate caption
      const capEl = document.getElementById(cap);
      if (capEl) {
        capEl.className = `gauge-caption ${capClass}`;
        capEl.textContent = capText;
      }
    }, 600 + i * 220);
  });
}

// ════════════════════════════════════════════════════════════════════════════
// UTILITIES
// ════════════════════════════════════════════════════════════════════════════
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.remove('show'), 2200);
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

// ════════════════════════════════════════════════════════════════════════════
// SCROLL PROGRESS BAR
// ════════════════════════════════════════════════════════════════════════════
function initProgressBar() {
  const bar = document.getElementById('progress-bar');
  if (!bar) return;
  const update = () => {
    const scrolled = document.documentElement.scrollTop;
    const total    = document.documentElement.scrollHeight - document.documentElement.clientHeight;
    bar.style.width = (total > 0 ? (scrolled / total) * 100 : 0) + '%';
  };
  window.addEventListener('scroll', update, { passive: true });
  update();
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
    overlay.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('nav-overlay');
  };

  btn.addEventListener('click', () => {
    const open = btn.classList.toggle('open');
    btn.setAttribute('aria-expanded', open);
    overlay.classList.toggle('open', open);
    overlay.setAttribute('aria-hidden', !open);
    document.body.classList.toggle('nav-overlay', open);
  });

  overlay.querySelectorAll('.mnav-link').forEach(link => link.addEventListener('click', close));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
}

// ════════════════════════════════════════════════════════════════════════════
// HERO TERMINAL
// ════════════════════════════════════════════════════════════════════════════
let termIdx = 0;

function typeCmd(cmdEl, cmd, cb) {
  cmdEl.textContent = '';
  let i = 0;
  const t = setInterval(() => {
    cmdEl.textContent += cmd[i++];
    if (i >= cmd.length) { clearInterval(t); setTimeout(cb, 300); }
  }, 26);
}

function appendLine(container, cls, text, cb) {
  const div = document.createElement('div');
  div.className = cls;
  div.textContent = text;
  div.style.opacity = '0';
  container.appendChild(div);
  requestAnimationFrame(() => {
    div.style.transition = 'opacity 0.2s';
    div.style.opacity = '1';
  });
  setTimeout(cb, 200);
}

function runTerminalSequence() {
  const seq    = TERMINAL_SEQUENCES[termIdx % TERMINAL_SEQUENCES.length];
  const cmdEl  = document.getElementById('term-cmd');
  const linesEl = document.getElementById('term-lines');
  if (!cmdEl || !linesEl) return;

  linesEl.innerHTML = '';
  let lineIdx = 0;

  typeCmd(cmdEl, seq.cmd, () => {
    const cursor = document.createElement('span');
    cursor.className = 'cursor';
    cmdEl.appendChild(cursor);

    function nextLine() {
      if (lineIdx >= seq.lines.length) {
        termIdx++;
        setTimeout(() => { cursor.remove(); runTerminalSequence(); }, 3400);
        return;
      }
      const l = seq.lines[lineIdx++];
      appendLine(linesEl, l.cls, l.text, nextLine);
    }
    setTimeout(nextLine, 300);
  });
}

// ════════════════════════════════════════════════════════════════════════════
// SCRIPT EXPLORER
// ════════════════════════════════════════════════════════════════════════════
let activeScriptIdx = 0;
let filteredScripts = [];

function renderScript(idx) {
  const s = filteredScripts[idx];
  if (!s) return;
  activeScriptIdx = idx;

  // scripts-data.js uses: id, name, path, description, badges[], code
  const dir  = s.path.includes('/') ? s.path.substring(0, s.path.lastIndexOf('/') + 1) : '';
  const file = s.path.includes('/') ? s.path.substring(s.path.lastIndexOf('/') + 1) : s.path;

  document.getElementById('panel-dir').textContent  = dir;
  document.getElementById('panel-name').textContent = file;
  document.getElementById('panel-desc').textContent = s.description || s.desc || '';

  const counterEl = document.getElementById('panel-counter');
  if (counterEl) counterEl.textContent = `${idx + 1} / ${filteredScripts.length}`;

  const tagsEl = document.getElementById('panel-tags');
  const tags = s.badges || s.tags || [];
  tagsEl.innerHTML = tags.map(t => `<span class="script-tag">${t}</span>`).join('');

  const codeEl = document.getElementById('script-code');
  codeEl.className = 'language-bash';
  codeEl.textContent = s.code;
  if (window.hljs) hljs.highlightElement(codeEl);

  const lineCount = s.code.split('\n').length;
  document.getElementById('line-numbers').innerHTML =
    Array.from({ length: lineCount }, (_, i) => `<span>${i + 1}</span>`).join('');

  document.querySelectorAll('.script-nav-btn').forEach((btn, i) => {
    btn.classList.toggle('active', i === idx);
    btn.setAttribute('aria-selected', i === idx);
  });
}

function buildScriptNav(scripts) {
  const nav = document.getElementById('script-nav-list');
  if (!nav) return;
  nav.innerHTML = '';
  filteredScripts = scripts;

  scripts.forEach((s, idx) => {
    const file = s.path || s.file || s.name || s.id;
    const label = file.includes('/') ? file : file;
    const li = document.createElement('li');
    li.innerHTML = `
      <button class="script-nav-btn" role="tab" aria-selected="${idx === 0}" data-idx="${idx}">
        <span class="nav-num">${String(idx + 1).padStart(2, '0')}</span>
        <span class="nav-label">${label}</span>
      </button>`;
    li.querySelector('button').addEventListener('click', () => renderScript(idx));
    nav.appendChild(li);
  });

  if (scripts.length > 0) renderScript(0);
}

// ════════════════════════════════════════════════════════════════════════════
// SCRIPT SEARCH
// ════════════════════════════════════════════════════════════════════════════
function initScriptSearch() {
  const input = document.getElementById('script-search');
  if (!input) return;

  const allScripts = typeof SCRIPTS_DATA !== 'undefined' ? SCRIPTS_DATA : [];

  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    const matched = q
      ? allScripts.filter(s => {
          const name = (s.name || s.path || s.file || '').toLowerCase();
          const desc = (s.description || s.desc || '').toLowerCase();
          const tags = (s.badges || s.tags || []).join(' ').toLowerCase();
          return name.includes(q) || desc.includes(q) || tags.includes(q);
        })
      : allScripts;
    buildScriptNav(matched.length ? matched : allScripts);
  });

  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      input.focus();
      input.select();
    }
  });
}

// ════════════════════════════════════════════════════════════════════════════
// KEYBOARD NAV in script list
// ════════════════════════════════════════════════════════════════════════════
function initScriptKeyNav() {
  const nav = document.getElementById('script-nav-list');
  if (!nav) return;

  nav.addEventListener('keydown', e => {
    const btns = [...nav.querySelectorAll('.script-nav-btn')];
    const cur  = btns.findIndex(b => b === document.activeElement);
    if (e.key === 'ArrowDown')  { e.preventDefault(); btns[(cur + 1) % btns.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); btns[(cur - 1 + btns.length) % btns.length]?.focus(); }
    else if (e.key === 'Enter' && cur >= 0) renderScript(cur);
  });
}

// ════════════════════════════════════════════════════════════════════════════
// COPY / DOWNLOAD
// ════════════════════════════════════════════════════════════════════════════
function wireScriptActions() {
  document.getElementById('copy-btn')?.addEventListener('click', () => {
    copyText(filteredScripts[activeScriptIdx]?.code ?? '');
  });

  document.getElementById('download-btn')?.addEventListener('click', () => {
    const s = filteredScripts[activeScriptIdx];
    if (!s) return;
    const filename = s.path ? s.path.split('/').pop() : (s.name || 'script.sh');
    const blob = new Blob([s.code], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast(`✓ Downloaded ${filename}`);
  });
}

// ════════════════════════════════════════════════════════════════════════════
// ACL AUDIT TABS
// ════════════════════════════════════════════════════════════════════════════
function initAclTabs() {
  const tabs = document.querySelectorAll('.a-tab');
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const panelId = tab.getAttribute('aria-controls');
      tabs.forEach(t => {
        t.classList.remove('active');
        t.setAttribute('aria-selected', 'false');
        const p = document.getElementById(t.getAttribute('aria-controls'));
        if (p) p.classList.add('hidden');
      });
      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');
      const panel = document.getElementById(panelId);
      if (panel) panel.classList.remove('hidden');
    });
  });
}

// getfacl copy buttons in ACL Audit section
function initGetfaclCopyBtns() {
  document.querySelectorAll('.getfacl-copy-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const text = btn.dataset.copy;
      if (!text) return;
      await copyText(text);
      btn.classList.add('copied');
      setTimeout(() => btn.classList.remove('copied'), 1800);
    });
  });
}

// ════════════════════════════════════════════════════════════════════════════
// SKILLS GRID
// ════════════════════════════════════════════════════════════════════════════
function buildSkillsGrid() {
  const grid = document.getElementById('skills-grid');
  if (!grid) return;
  grid.innerHTML = SKILLS.map((s, i) => `
    <div class="skill-card reveal" data-delay="${(i % 4) + 1}">
      <div class="skill-num">${String(i + 1).padStart(2, '0')}</div>
      <div class="skill-label">${s.label}</div>
      <div class="skill-desc">${s.desc}</div>
      <span class="skill-pct">${s.pct}%</span>
      <div class="skill-bar-wrap">
        <div class="skill-bar" data-pct="${s.pct}" style="width:0"></div>
      </div>
    </div>`
  ).join('');
}

// ════════════════════════════════════════════════════════════════════════════
// SCROLL REVEAL
// ════════════════════════════════════════════════════════════════════════════
function initScrollReveal() {
  const obs = new IntersectionObserver(
    entries => entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('visible'); obs.unobserve(e.target); }
    }),
    { threshold: 0.08 }
  );
  document.querySelectorAll('.reveal').forEach(el => obs.observe(el));
}

// ════════════════════════════════════════════════════════════════════════════
// SKILL BAR OBSERVER
// ════════════════════════════════════════════════════════════════════════════
function initSkillBarObserver() {
  const obs = new IntersectionObserver(
    entries => entries.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.querySelectorAll('.skill-bar').forEach(bar => {
        bar.style.width = bar.dataset.pct + '%';
      });
      obs.unobserve(e.target);
    }),
    { threshold: 0.15 }
  );
  document.querySelectorAll('#skills-grid').forEach(el => obs.observe(el));
}

// ════════════════════════════════════════════════════════════════════════════
// PIPELINE FILL
// ════════════════════════════════════════════════════════════════════════════
function initPipelineFill() {
  const fill = document.getElementById('pipe-track-fill');
  if (!fill) return;
  const obs = new IntersectionObserver(
    entries => entries.forEach(e => {
      if (e.isIntersecting) { setTimeout(() => { fill.style.width = '100%'; }, 200); obs.unobserve(e.target); }
    }),
    { threshold: 0.3 }
  );
  obs.observe(fill.parentElement);
}

// ════════════════════════════════════════════════════════════════════════════
// PIPELINE STEP LIGHTING
// ════════════════════════════════════════════════════════════════════════════
function initPipelineLighting() {
  const steps     = document.querySelectorAll('.pipe-step');
  const container = document.querySelector('.pipeline-steps');
  if (!steps.length || !container) return;
  const obs = new IntersectionObserver(
    entries => entries.forEach(e => {
      if (e.isIntersecting) {
        steps.forEach((step, i) => setTimeout(() => step.classList.add('lit'), 350 + i * 200));
        obs.unobserve(e.target);
      }
    }),
    { threshold: 0.2 }
  );
  obs.observe(container);
}

// ════════════════════════════════════════════════════════════════════════════
// ANIMATED COUNTERS
// ════════════════════════════════════════════════════════════════════════════
function animateCounters() {
  document.querySelectorAll('[data-count]').forEach(el => {
    const target = parseInt(el.dataset.count, 10);
    let current  = 0;
    const step   = Math.ceil(target / 24);
    const t = setInterval(() => {
      current = Math.min(current + step, target);
      el.textContent = current;
      if (current >= target) clearInterval(t);
    }, 40);
  });
}

// ════════════════════════════════════════════════════════════════════════════
// ACTIVE NAV HIGHLIGHT on scroll
// ════════════════════════════════════════════════════════════════════════════
function initNavHighlight() {
  const sections = document.querySelectorAll('section[id], #stats-bar, #quick-install, #cta');
  const links    = document.querySelectorAll('.nav-link');
  const obs = new IntersectionObserver(
    entries => entries.forEach(e => {
      if (e.isIntersecting) {
        links.forEach(l => l.classList.remove('active'));
        const active = document.querySelector(`.nav-link[href="#${e.target.id}"]`);
        if (active) active.classList.add('active');
      }
    }),
    { rootMargin: '-40% 0px -55% 0px' }
  );
  sections.forEach(s => obs.observe(s));
}

// ════════════════════════════════════════════════════════════════════════════
// SCROLL-TO-TOP
// ════════════════════════════════════════════════════════════════════════════
function initScrollToTop() {
  const btn = document.getElementById('scroll-top');
  if (!btn) return;
  window.addEventListener('scroll', () => {
    btn.classList.toggle('visible', window.scrollY > 500);
  }, { passive: true });
  btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
}

// ════════════════════════════════════════════════════════════════════════════
// QUICK INSTALL COPY BUTTONS
// ════════════════════════════════════════════════════════════════════════════
function initQiCopyBtns() {
  document.querySelectorAll('.qi-copy-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const text = btn.dataset.copy;
      if (!text) return;
      await copyText(text);
      btn.classList.add('copied');
      setTimeout(() => btn.classList.remove('copied'), 1800);
    });
  });
}

// ════════════════════════════════════════════════════════════════════════════
// BOOT
// ════════════════════════════════════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {
  initProgressBar();
  initHamburger();
  animateHeroGauges();
  runTerminalSequence();

  const allScripts = typeof SCRIPTS_DATA !== 'undefined' ? SCRIPTS_DATA : [];
  buildScriptNav(allScripts);
  initScriptSearch();
  initScriptKeyNav();
  wireScriptActions();

  initAclTabs();
  initGetfaclCopyBtns();

  buildSkillsGrid();
  initScrollReveal();
  initSkillBarObserver();
  initPipelineFill();
  initPipelineLighting();
  animateCounters();
  initNavHighlight();
  initScrollToTop();
  initQiCopyBtns();
});
