/**
 * GitBot Runner — Main Application Controller
 */

import { GitHubClient } from './github-api.js';
import { BOT_TEMPLATES, generateWorkflowYaml, highlightYaml } from './yaml-builder.js';
import { createDemoStore } from './demo-data.js';

const STORAGE_KEYS = {
  TOKEN: 'gitbot_runner_token_v1',
  REPO: 'gitbot_runner_repo_v1',
  THEME: 'gitbot_runner_theme_v1',
};

const demoStore = createDemoStore();

const app = {
  mode: 'demo', // 'demo' | 'github'
  client: null,
  user: null,
  repos: [],
  currentRepo: null, // { owner, repo, full_name, default_branch, html_url }
  branches: ['main'],
  workflows: [],
  runs: [],
  secrets: [],
  secretsError: null,
  selectedRunId: null,
  selectedRunJobs: [],
  runFilter: 'all',
  autoPoll: true,
  pollTimer: null,
  tickTimer: null,
  isRefreshing: false,
  pendingDispatchWf: null,
  builder: {
    templateId: 'discord-node',
    ...structuredClone(BOT_TEMPLATES[0].defaults),
  },
};

/* ==========================================================================
   Utilities
   ========================================================================== */

const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatRelativeTime(iso) {
  if (!iso) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec} วินาทีที่แล้ว`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} นาทีที่แล้ว`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} ชม. ที่แล้ว`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay} วันที่แล้ว`;
}

function formatDuration(startIso, endIso) {
  if (!startIso) return '—';
  const start = new Date(startIso).getTime();
  const end = endIso ? new Date(endIso).getTime() : Date.now();
  const totalSec = Math.max(0, Math.floor((end - start) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}ชม. ${mins}น.`;
  if (mins > 0) return `${mins}น. ${secs}วิ`;
  return `${secs}วิ`;
}

function formatClock(date = new Date()) {
  return date.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function getRunStatusMeta(run) {
  if (!run) return { cls: 'status-neutral', label: 'ยังไม่เคยรัน' };
  const s = run.status;
  const c = run.conclusion;
  if (s === 'in_progress') return { cls: 'status-running', label: 'กำลังทำงาน' };
  if (s === 'queued' || s === 'waiting' || s === 'pending' || s === 'requested') {
    return { cls: 'status-queued', label: 'กำลังรอคิว' };
  }
  if (c === 'success') return { cls: 'status-success', label: 'สำเร็จ' };
  if (c === 'failure' || c === 'timed_out') return { cls: 'status-failed', label: 'ล้มเหลว' };
  if (c === 'cancelled') return { cls: 'status-neutral', label: 'ถูกหยุด' };
  return { cls: 'status-neutral', label: c || s || 'ไม่ทราบสถานะ' };
}

function isRunActive(run) {
  return run && ['in_progress', 'queued', 'waiting', 'pending', 'requested'].includes(run.status);
}

function showToast(message, type = 'success') {
  const stack = $('toast-stack');
  const el = document.createElement('div');
  el.className = `toast ${type === 'error' ? 'error' : type === 'warn' ? 'warn' : ''}`;
  el.innerHTML = `
    <span>${escapeHtml(message)}</span>
    <button type="button" class="btn btn-ghost btn-sm btn-icon" style="height:22px;width:22px;" aria-label="ปิด">✕</button>
  `;
  const remove = () => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    setTimeout(() => el.remove(), 150);
  };
  el.querySelector('button').addEventListener('click', remove);
  stack.appendChild(el);
  setTimeout(remove, 4800);
}

/* ==========================================================================
   Theme & Modals
   ========================================================================== */

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(STORAGE_KEYS.THEME, theme);
  const isLight = theme === 'light';
  $('icon-theme-sun').style.display = isLight ? 'block' : 'none';
  $('icon-theme-moon').style.display = isLight ? 'none' : 'block';
}

function openModal(id) {
  const el = $(id);
  if (el) el.classList.add('open');
}

function closeModal(id) {
  const el = $(id);
  if (el) el.classList.remove('open');
}

function switchTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.setAttribute('aria-selected', btn.dataset.tab === tabName ? 'true' : 'false');
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `panel-${tabName}`);
  });
}

/* ==========================================================================
   Connection & Data Loading
   ========================================================================== */

function getStoredToken() {
  return sessionStorage.getItem(STORAGE_KEYS.TOKEN) || localStorage.getItem(STORAGE_KEYS.TOKEN) || '';
}

function saveToken(token, remember) {
  sessionStorage.removeItem(STORAGE_KEYS.TOKEN);
  localStorage.removeItem(STORAGE_KEYS.TOKEN);
  if (token) {
    if (remember) localStorage.setItem(STORAGE_KEYS.TOKEN, token);
    else sessionStorage.setItem(STORAGE_KEYS.TOKEN, token);
  }
}

async function enterDemoMode() {
  app.mode = 'demo';
  app.client = null;
  app.user = await demoStore.getUser();
  app.repos = await demoStore.listRepos();
  const first = app.repos[0];
  app.currentRepo = {
    owner: first.owner.login,
    repo: first.name,
    full_name: first.full_name,
    default_branch: first.default_branch,
    html_url: first.html_url,
  };
  updateAccountUi();
  renderRepoDropdown();
  await refreshRepoData();
}

async function connectWithToken(token, defaultRepoStr = '', remember = true) {
  const client = new GitHubClient(token.trim());
  const user = await client.getCurrentUser();
  const repos = await client.listRepos();

  app.mode = 'github';
  app.client = client;
  app.user = user;
  app.repos = repos;
  saveToken(token.trim(), remember);

  // Determine initial repo
  const wanted = defaultRepoStr.trim() || localStorage.getItem(STORAGE_KEYS.REPO) || '';
  if (wanted && wanted.includes('/')) {
    const [owner, repo] = wanted.split('/').map((s) => s.trim());
    try {
      const repoObj = await client.getRepo(owner, repo);
      if (!app.repos.some((r) => r.full_name.toLowerCase() === repoObj.full_name.toLowerCase())) {
        app.repos.unshift(repoObj);
      }
      selectRepoObject(repoObj);
    } catch {
      if (app.repos.length > 0) selectRepoObject(app.repos[0]);
    }
  } else if (app.repos.length > 0) {
    selectRepoObject(app.repos[0]);
  } else {
    app.currentRepo = null;
  }

  updateAccountUi();
  renderRepoDropdown();
  await refreshRepoData();
}

function selectRepoObject(repoObj) {
  if (!repoObj) {
    app.currentRepo = null;
    return;
  }
  app.currentRepo = {
    owner: repoObj.owner?.login || repoObj.full_name.split('/')[0],
    repo: repoObj.name || repoObj.full_name.split('/')[1],
    full_name: repoObj.full_name,
    default_branch: repoObj.default_branch || 'main',
    html_url: repoObj.html_url || `https://github.com/${repoObj.full_name}`,
  };
  if (app.mode === 'github') {
    localStorage.setItem(STORAGE_KEYS.REPO, app.currentRepo.full_name);
  }
}

function updateAccountUi() {
  const isDemo = app.mode === 'demo';
  $('demo-banner').style.display = isDemo ? 'block' : 'none';
  const dot = $('account-dot');
  const avatar = $('account-avatar');
  const label = $('account-label');

  if (isDemo) {
    dot.className = 'account-dot demo';
    dot.style.display = 'inline-block';
    avatar.style.display = 'none';
    label.textContent = 'เชื่อมต่อ GitHub';
  } else {
    dot.className = 'account-dot';
    dot.style.display = 'none';
    if (app.user?.avatar_url) {
      avatar.src = app.user.avatar_url;
      avatar.style.display = 'block';
    }
    label.textContent = app.user?.login || 'เชื่อมต่อแล้ว';
  }
}

function renderRepoDropdown() {
  const sel = $('repo-select');
  sel.innerHTML = '';
  if (!app.repos.length) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'ไม่พบ Repository';
    sel.appendChild(opt);
    return;
  }
  app.repos.forEach((r) => {
    const opt = document.createElement('option');
    opt.value = r.full_name;
    opt.textContent = `${r.full_name}${r.private ? ' (Private)' : ''}`;
    if (app.currentRepo && r.full_name === app.currentRepo.full_name) {
      opt.selected = true;
    }
    sel.appendChild(opt);
  });
}

async function refreshRepoData(silent = false) {
  if (!app.currentRepo || app.isRefreshing) return;
  app.isRefreshing = true;
  const refreshBtn = $('btn-refresh');
  if (!silent) refreshBtn.disabled = true;

  try {
    const { owner, repo } = app.currentRepo;
    if (app.mode === 'demo') {
      const [branches, workflows, runs, secrets] = await Promise.all([
        demoStore.listBranches(),
        demoStore.listWorkflows(),
        demoStore.listRuns(),
        demoStore.listSecrets(),
      ]);
      app.branches = branches;
      app.workflows = workflows;
      app.runs = runs;
      app.secrets = secrets;
      app.secretsError = null;
    } else {
      const [branches, workflows, runs, secretsRes] = await Promise.all([
        app.client.listBranches(owner, repo).catch(() => [app.currentRepo.default_branch || 'main']),
        app.client.listWorkflows(owner, repo),
        app.client.listRuns(owner, repo, 25),
        app.client.listSecrets(owner, repo),
      ]);
      app.branches = branches.length ? branches : [app.currentRepo.default_branch || 'main'];
      app.workflows = workflows;
      app.runs = runs;
      if (Array.isArray(secretsRes)) {
        app.secrets = secretsRes;
        app.secretsError = null;
      } else {
        app.secrets = secretsRes?.secrets || [];
        app.secretsError = secretsRes?.error || null;
      }
    }

    // Preserve or select first run
    if (app.runs.length > 0) {
      if (!app.selectedRunId || !app.runs.some((r) => r.id === app.selectedRunId)) {
        app.selectedRunId = app.runs[0].id;
      }
      await loadSelectedRunJobs();
    } else {
      app.selectedRunId = null;
      app.selectedRunJobs = [];
    }

    renderAllControlViews();
    renderSecretsView();
    $('metric-last-sync').textContent = formatClock();
  } catch (err) {
    if (!silent) showToast(err.message || 'ไม่สามารถโหลดข้อมูลจาก GitHub ได้', 'error');
  } finally {
    app.isRefreshing = false;
    refreshBtn.disabled = false;
  }
}

async function loadSelectedRunJobs() {
  if (!app.selectedRunId || !app.currentRepo) {
    app.selectedRunJobs = [];
    return;
  }
  try {
    if (app.mode === 'demo') {
      app.selectedRunJobs = await demoStore.getRunJobs(app.selectedRunId);
    } else {
      const { owner, repo } = app.currentRepo;
      app.selectedRunJobs = await app.client.getRunJobs(owner, repo, app.selectedRunId);
    }
  } catch {
    app.selectedRunJobs = [];
  }
}

/* ==========================================================================
   Render: Control Center (Metrics, Workflows, Runs, Inspector)
   ========================================================================== */

function renderAllControlViews() {
  renderMetrics();
  renderWorkflows();
  renderRunsList();
  renderInspector();
}

function renderMetrics() {
  const activeRuns = app.runs.filter(isRunActive);
  const completedRuns = app.runs.filter((r) => r.status === 'completed');
  const successRuns = completedRuns.filter((r) => r.conclusion === 'success');
  const rate = completedRuns.length ? Math.round((successRuns.length / completedRuns.length) * 100) : null;

  $('metric-active').textContent = String(activeRuns.length);
  $('metric-active').style.color = activeRuns.length > 0 ? 'var(--status-running)' : 'var(--text-primary)';
  $('metric-active-sub').textContent = activeRuns.length > 0
    ? `กำลังรัน: ${activeRuns[0].name}`
    : 'ยังไม่มีบอทที่กำลังทำงาน';

  $('badge-running-count').textContent = String(activeRuns.length);
  $('metric-workflows').textContent = String(app.workflows.length);
  $('metric-repo-name').textContent = app.currentRepo ? app.currentRepo.full_name : '—';
  $('metric-success-rate').textContent = rate !== null ? `${rate}%` : '—';
  $('metric-runs-count').textContent = `จาก ${app.runs.length} รอบล่าสุด`;
  $('metric-branch-info').textContent = `Default branch: ${app.currentRepo?.default_branch || 'main'}`;
}

function renderWorkflows() {
  const grid = $('workflows-grid');
  if (!app.workflows.length) {
    grid.innerHTML = `
      <div class="panel" style="grid-column: 1 / -1;">
        <div class="empty-state">
          <h4>ยังไม่มี Workflow ใน Repository นี้</h4>
          <p>ไปที่แท็บ "สร้าง Workflow บอท" เพื่อสร้างไฟล์ <code class="inline-code">.github/workflows/</code> สำหรับ Discord Bot, Python หรือ Node.js แล้วกดอัปโหลดเข้า Repo ได้ทันที</p>
          <button type="button" class="btn btn-primary" id="btn-empty-create-wf">สร้าง Workflow บอทแรกของคุณ</button>
        </div>
      </div>
    `;
    const btn = $('btn-empty-create-wf');
    if (btn) btn.addEventListener('click', () => switchTab('builder'));
    return;
  }

  grid.innerHTML = app.workflows
    .map((wf) => {
      const wfRuns = app.runs.filter((r) => r.workflow_id === wf.id);
      const activeRun = wfRuns.find(isRunActive);
      const latestRun = activeRun || wfRuns[0] || null;
      const badge = getRunStatusMeta(latestRun);
      const durationStr = latestRun
        ? formatDuration(latestRun.run_started_at || latestRun.created_at, isRunActive(latestRun) ? null : latestRun.updated_at)
        : '—';

      return `
        <article class="workflow-card" data-wf-id="${escapeHtml(wf.id)}">
          <div class="workflow-top">
            <div class="workflow-info">
              <h3 class="workflow-name">${escapeHtml(wf.name)}</h3>
              <div class="workflow-path">${escapeHtml(wf.path)}</div>
            </div>
            <span class="status-badge ${badge.cls}">
              <span class="dot"></span>
              ${escapeHtml(badge.label)}
            </span>
          </div>

          <div class="workflow-meta">
            <span class="workflow-meta-item tabular" data-live-start="${activeRun ? escapeHtml(activeRun.run_started_at || activeRun.created_at) : ''}">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
              <span class="live-duration">${escapeHtml(durationStr)}</span>
            </span>
            <span class="workflow-meta-item">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/></svg>
              <span class="mono">${escapeHtml(latestRun?.head_branch || app.currentRepo?.default_branch || 'main')}</span>
            </span>
            <span class="workflow-meta-item">
              ${latestRun ? escapeHtml(formatRelativeTime(latestRun.created_at)) : 'ยังไม่เคยรัน'}
            </span>
          </div>

          <div class="workflow-actions">
            <button type="button" class="btn btn-primary btn-sm" data-action="dispatch" data-wf-id="${escapeHtml(wf.id)}">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
              เริ่มรันบอท
            </button>
            ${
              activeRun
                ? `<button type="button" class="btn btn-danger btn-sm" data-action="cancel" data-run-id="${escapeHtml(activeRun.id)}">
                     <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="1"/></svg>
                     หยุดบอท
                   </button>`
                : ''
            }
            ${
              latestRun
                ? `<button type="button" class="btn btn-ghost btn-sm" data-action="inspect" data-run-id="${escapeHtml(latestRun.id)}">ดู Jobs</button>`
                : ''
            }
          </div>
        </article>
      `;
    })
    .join('');

  grid.querySelectorAll('[data-action="dispatch"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const wf = app.workflows.find((w) => String(w.id) === btn.dataset.wfId);
      if (wf) openDispatchModal(wf);
    });
  });

  grid.querySelectorAll('[data-action="cancel"]').forEach((btn) => {
    btn.addEventListener('click', () => handleCancelRun(Number(btn.dataset.runId)));
  });

  grid.querySelectorAll('[data-action="inspect"]').forEach((btn) => {
    btn.addEventListener('click', () => selectRun(Number(btn.dataset.runId)));
  });
}

function renderRunsList() {
  const container = $('runs-list');
  const filtered = app.runs.filter((r) => {
    if (app.runFilter === 'active') return isRunActive(r);
    if (app.runFilter === 'success') return r.conclusion === 'success';
    if (app.runFilter === 'failure') return r.conclusion === 'failure' || r.conclusion === 'timed_out';
    return true;
  });

  if (!filtered.length) {
    container.innerHTML = `
      <div class="empty-state">
        <h4>ไม่พบรายการรันในหมวดนี้</h4>
        <p>ลองเปลี่ยนตัวกรอง หรือกดปุ่ม "เริ่มรันบอท" ด้านบน</p>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered
    .map((run) => {
      const badge = getRunStatusMeta(run);
      const selected = run.id === app.selectedRunId;
      const dur = formatDuration(run.run_started_at || run.created_at, isRunActive(run) ? null : run.updated_at);
      return `
        <div class="run-row ${selected ? 'selected' : ''}" data-run-id="${escapeHtml(run.id)}" tabindex="0" role="button">
          <div class="run-row-left">
            <div class="run-row-info">
              <div class="run-title">${escapeHtml(run.name || run.display_title)} <span class="mono" style="color:var(--text-muted); font-weight:400;">#${escapeHtml(run.run_number)}</span></div>
              <div class="run-sub">
                <span class="mono">${escapeHtml(run.head_branch)}</span>
                <span>•</span>
                <span>${escapeHtml(run.event)}</span>
                <span>•</span>
                <span>${escapeHtml(formatRelativeTime(run.created_at))}</span>
              </div>
            </div>
          </div>
          <div class="run-row-right">
            <span class="mono tabular" style="font-size:0.75rem; color:var(--text-muted);" data-live-start="${isRunActive(run) ? escapeHtml(run.run_started_at || run.created_at) : ''}">
              <span class="live-duration">${escapeHtml(dur)}</span>
            </span>
            <span class="status-badge ${badge.cls}">
              <span class="dot"></span>
              ${escapeHtml(badge.label)}
            </span>
          </div>
        </div>
      `;
    })
    .join('');

  container.querySelectorAll('.run-row').forEach((row) => {
    const activate = () => selectRun(Number(row.dataset.runId));
    row.addEventListener('click', activate);
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activate();
      }
    });
  });
}

async function selectRun(runId) {
  app.selectedRunId = runId;
  renderRunsList();
  $('inspector-body').innerHTML = `<div class="empty-state"><span class="spinner"></span><p style="margin-top:0.6rem;">กำลังโหลดรายละเอียด Jobs...</p></div>`;
  await loadSelectedRunJobs();
  renderInspector();
}

function renderInspector() {
  const run = app.runs.find((r) => r.id === app.selectedRunId);
  const titleEl = $('inspector-title');
  const statusSlot = $('inspector-status-slot');
  const body = $('inspector-body');

  if (!run) {
    titleEl.textContent = 'รายละเอียดการรัน';
    statusSlot.innerHTML = '';
    body.innerHTML = `
      <div class="empty-state">
        <h4>เลือกรายการรันด้านซ้าย</h4>
        <p>ระบบจะแสดงรายละเอียด Jobs, Steps และปุ่มสั่ง Rerun หรือ Cancel</p>
      </div>
    `;
    return;
  }

  const badge = getRunStatusMeta(run);
  const active = isRunActive(run);
  const dur = formatDuration(run.run_started_at || run.created_at, active ? null : run.updated_at);

  titleEl.textContent = `${run.name} #${run.run_number}`;
  statusSlot.innerHTML = `<span class="status-badge ${badge.cls}"><span class="dot"></span>${escapeHtml(badge.label)}</span>`;

  const jobsHtml = app.selectedRunJobs.length
    ? app.selectedRunJobs
        .map((job) => {
          const jobBadge = getRunStatusMeta(job);
          const stepsHtml = (job.steps || [])
            .map((step) => {
              const sIcon =
                step.status === 'in_progress'
                  ? `<span class="spinner" style="width:11px;height:11px;color:var(--status-running);"></span>`
                  : step.conclusion === 'success'
                  ? `<span style="color:var(--status-running);">✓</span>`
                  : step.conclusion === 'failure'
                  ? `<span style="color:var(--status-failed);">✕</span>`
                  : step.conclusion === 'cancelled'
                  ? `<span style="color:var(--status-neutral);">⊘</span>`
                  : `<span style="color:var(--status-queued);">•</span>`;

              const stepDur = step.started_at
                ? formatDuration(step.started_at, step.completed_at)
                : '—';

              return `
                <div class="step-item">
                  <div class="step-left">
                    ${sIcon}
                    <span class="step-name">${escapeHtml(step.name)}</span>
                  </div>
                  <span class="step-time tabular">${escapeHtml(stepDur)}</span>
                </div>
              `;
            })
            .join('');

          const logPreview = job.sampleLog
            ? `<div class="terminal-preview">${escapeHtml(job.sampleLog)}</div>`
            : '';

          return `
            <div class="job-block">
              <div class="job-header">
                <span>Job: ${escapeHtml(job.name)}</span>
                <span class="status-badge ${jobBadge.cls}" style="font-size:0.7rem;">${escapeHtml(jobBadge.label)}</span>
              </div>
              <div class="steps-list">
                ${stepsHtml || '<div class="step-item"><span>รอข้อมูลขั้นตอนจาก GitHub...</span></div>'}
              </div>
              ${logPreview}
            </div>
          `;
        })
        .join('')
    : `<div class="info-callout">ยังไม่มีข้อมูล Job สำหรับรอบนี้ (หากเพิ่งกดเริ่มรัน กรุณารอประมาณ 5–10 วินาทีแล้วกดรีเฟรช)</div>`;

  body.innerHTML = `
    <div class="inspector-meta">
      <div class="meta-kv"><span>Branch</span><strong class="mono">${escapeHtml(run.head_branch)}</strong></div>
      <div class="meta-kv"><span>ระยะเวลา</span><strong class="tabular" data-live-start="${active ? escapeHtml(run.run_started_at || run.created_at) : ''}"><span class="live-duration">${escapeHtml(dur)}</span></strong></div>
      <div class="meta-kv"><span>สั่งรันผ่าน</span><strong>${escapeHtml(run.event)}</strong></div>
      <div class="meta-kv"><span>ผู้สั่งงาน</span><strong class="mono">${escapeHtml(run.actor?.login || '—')}</strong></div>
    </div>

    <div class="inspector-actions">
      ${
        active
          ? `<button type="button" class="btn btn-danger btn-sm" id="btn-inspect-cancel">หยุดการทำงาน (Cancel)</button>`
          : `<button type="button" class="btn btn-primary btn-sm" id="btn-inspect-rerun">รันซ้ำ (Rerun)</button>`
      }
      <a href="${escapeHtml(run.html_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm">เปิด Log เต็มบน GitHub ↗</a>
    </div>

    ${jobsHtml}
  `;

  const cancelBtn = $('btn-inspect-cancel');
  if (cancelBtn) cancelBtn.addEventListener('click', () => handleCancelRun(run.id));
  const rerunBtn = $('btn-inspect-rerun');
  if (rerunBtn) rerunBtn.addEventListener('click', () => handleRerun(run.id));
}

/* ==========================================================================
   Workflow Actions: Dispatch, Cancel, Rerun
   ========================================================================== */

function openDispatchModal(wf) {
  app.pendingDispatchWf = wf;
  $('dispatch-wf-name').textContent = wf.name;
  $('dispatch-wf-path').textContent = wf.path;
  $('dispatch-note').value = '';

  const sel = $('dispatch-branch');
  sel.innerHTML = '';
  const branches = app.branches.length ? app.branches : ['main'];
  branches.forEach((b) => {
    const opt = document.createElement('option');
    opt.value = b;
    opt.textContent = b;
    if (b === app.currentRepo?.default_branch) opt.selected = true;
    sel.appendChild(opt);
  });

  openModal('modal-dispatch');
}

async function handleConfirmDispatch(e) {
  e.preventDefault();
  const wf = app.pendingDispatchWf;
  if (!wf || !app.currentRepo) return;

  const branch = $('dispatch-branch').value || app.currentRepo.default_branch || 'main';
  const note = $('dispatch-note').value.trim();
  const btn = $('btn-confirm-dispatch');
  btn.disabled = true;
  btn.textContent = 'กำลังส่งคำสั่ง...';

  try {
    if (app.mode === 'demo') {
      const newRun = await demoStore.dispatchWorkflow(wf.id, branch);
      app.selectedRunId = newRun.id;
      showToast(`เริ่มรันบอท "${wf.name}" (โหมดทดลอง) บน Branch ${branch} แล้ว`);
    } else {
      const { owner, repo } = app.currentRepo;
      const inputs = note ? { run_note: note } : {};
      await app.client.dispatchWorkflow(owner, repo, wf.id, branch, inputs);
      showToast(`ส่งคำสั่งเริ่มรัน "${wf.name}" ไปยัง GitHub Actions เรียบร้อย! รอสักครู่สถานะจะอัปเดต`);
    }
    closeModal('modal-dispatch');
    setTimeout(() => refreshRepoData(true), app.mode === 'demo' ? 50 : 2500);
  } catch (err) {
    showToast(err.message || 'สั่งรัน Workflow ไม่สำเร็จ', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'เริ่มรันบอททันที';
  }
}

async function handleCancelRun(runId) {
  if (!app.currentRepo) return;
  try {
    if (app.mode === 'demo') {
      await demoStore.cancelRun(runId);
      showToast('หยุดการทำงานของบอทแล้ว (โหมดทดลอง)', 'warn');
    } else {
      const { owner, repo } = app.currentRepo;
      await app.client.cancelRun(owner, repo, runId);
      showToast('ส่งคำสั่งหยุดการทำงาน (Cancel) ไปยัง GitHub แล้ว', 'warn');
    }
    await refreshRepoData(true);
  } catch (err) {
    showToast(err.message || 'ไม่สามารถหยุดบอทได้', 'error');
  }
}

async function handleRerun(runId) {
  if (!app.currentRepo) return;
  try {
    if (app.mode === 'demo') {
      const newRun = await demoStore.rerunWorkflow(runId);
      app.selectedRunId = newRun.id;
      showToast('สั่งรันบอทซ้ำเรียบร้อยแล้ว (โหมดทดลอง)');
    } else {
      const { owner, repo } = app.currentRepo;
      await app.client.rerunWorkflow(owner, repo, runId);
      showToast('ส่งคำสั่ง Rerun ไปยัง GitHub Actions แล้ว');
    }
    setTimeout(() => refreshRepoData(true), app.mode === 'demo' ? 50 : 2000);
  } catch (err) {
    showToast(err.message || 'สั่ง Rerun ไม่สำเร็จ', 'error');
  }
}

/* ==========================================================================
   Workflow Builder Tab
   ========================================================================== */

function initBuilder() {
  renderTemplateStrip();
  syncFormFromBuilder();
  renderSecretsEditor();
  updateYamlPreview();

  const bindField = (id, key) => {
    $(id).addEventListener('input', (e) => {
      app.builder[key] = e.target.value;
      updateYamlPreview();
    });
  };

  bindField('wf-name', 'name');
  bindField('wf-filename', 'filename');
  bindField('wf-runtime', 'runtime');
  bindField('wf-workdir', 'workdir');
  bindField('wf-install', 'installCmd');
  bindField('wf-start', 'startCmd');
  bindField('wf-timeout', 'timeoutMinutes');
  bindField('wf-cron', 'cronExpr');

  $('wf-mode').addEventListener('change', (e) => {
    app.builder.runMode = e.target.value;
    toggleModeSpecificFields();
    updateYamlPreview();
  });

  $('wf-cron-preset').addEventListener('change', (e) => {
    if (e.target.value) {
      app.builder.cronExpr = e.target.value;
      $('wf-cron').value = e.target.value;
      updateYamlPreview();
    }
  });

  $('btn-add-secret-row').addEventListener('click', () => {
    app.builder.secrets.push('');
    renderSecretsEditor();
    const inputs = $('secrets-editor').querySelectorAll('input');
    if (inputs.length) inputs[inputs.length - 1].focus();
  });

  $('btn-copy-yaml').addEventListener('click', async () => {
    const yaml = generateWorkflowYaml(app.builder);
    try {
      await navigator.clipboard.writeText(yaml);
      showToast('คัดลอกไฟล์ YAML ลงคลิปบอร์ดแล้ว');
    } catch {
      showToast('ไม่สามารถคัดลอกได้ กรุณาเลือกข้อความเพื่อคัดลอกด้วยตนเอง', 'warn');
    }
  });

  $('btn-download-yaml').addEventListener('click', () => {
    const yaml = generateWorkflowYaml(app.builder);
    let fname = (app.builder.filename || 'bot-runner.yml').trim();
    if (!fname.endsWith('.yml') && !fname.endsWith('.yaml')) fname += '.yml';
    const blob = new Blob([yaml], { type: 'text/yaml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fname;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`ดาวน์โหลด ${fname} แล้ว`);
  });

  $('btn-push-yaml').addEventListener('click', handlePushWorkflowToRepo);
}

function renderTemplateStrip() {
  const strip = $('template-strip');
  strip.innerHTML = BOT_TEMPLATES.map(
    (tpl) => `
      <button type="button" class="template-btn ${app.builder.templateId === tpl.id ? 'active' : ''}" data-tpl-id="${tpl.id}">
        <span class="template-title">${escapeHtml(tpl.label)}</span>
        <span class="template-desc">${escapeHtml(tpl.desc)}</span>
      </button>
    `
  ).join('');

  strip.querySelectorAll('.template-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tpl = BOT_TEMPLATES.find((t) => t.id === btn.dataset.tplId);
      if (!tpl) return;
      app.builder = {
        templateId: tpl.id,
        ...structuredClone(tpl.defaults),
      };
      renderTemplateStrip();
      syncFormFromBuilder();
      renderSecretsEditor();
      updateYamlPreview();
    });
  });
}

function syncFormFromBuilder() {
  $('wf-name').value = app.builder.name;
  $('wf-filename').value = app.builder.filename;
  $('wf-runtime').value = app.builder.runtime;
  $('wf-workdir').value = app.builder.workdir;
  $('wf-install').value = app.builder.installCmd;
  $('wf-start').value = app.builder.startCmd;
  $('wf-mode').value = app.builder.runMode;
  $('wf-timeout').value = app.builder.timeoutMinutes;
  $('wf-cron').value = app.builder.cronExpr;
  $('wf-cron-preset').value = '';
  toggleModeSpecificFields();
}

function toggleModeSpecificFields() {
  $('cron-field-wrap').style.display = app.builder.runMode === 'cron' ? 'flex' : 'none';
  $('auto-restart-note').style.display = app.builder.runMode === 'auto-restart' ? 'block' : 'none';
}

function renderSecretsEditor() {
  const wrap = $('secrets-editor');
  if (!app.builder.secrets.length) {
    wrap.innerHTML = `<div class="field-hint">ยังไม่มีตัวแปรความลับ กด "+ เพิ่มตัวแปร" เพื่อเพิ่ม เช่น DISCORD_TOKEN</div>`;
    return;
  }

  wrap.innerHTML = app.builder.secrets
    .map(
      (secret, idx) => `
        <div class="secret-chip-row">
          <input type="text" class="input mono" data-secret-idx="${idx}" value="${escapeHtml(secret)}" placeholder="เช่น DISCORD_TOKEN" />
          <button type="button" class="btn btn-ghost btn-sm btn-icon" data-remove-secret="${idx}" title="ลบตัวแปร">✕</button>
        </div>
      `
    )
    .join('');

  wrap.querySelectorAll('[data-secret-idx]').forEach((inp) => {
    inp.addEventListener('input', (e) => {
      const i = Number(e.target.dataset.secretIdx);
      app.builder.secrets[i] = e.target.value;
      updateYamlPreview();
    });
  });

  wrap.querySelectorAll('[data-remove-secret]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const i = Number(btn.dataset.removeSecret);
      app.builder.secrets.splice(i, 1);
      renderSecretsEditor();
      updateYamlPreview();
    });
  });
}

function updateYamlPreview() {
  const yaml = generateWorkflowYaml(app.builder);
  let fname = (app.builder.filename || 'bot-runner.yml').trim();
  if (!fname.endsWith('.yml') && !fname.endsWith('.yaml')) fname += '.yml';
  $('yaml-file-preview').textContent = `.github/workflows/${fname}`;
  $('yaml-output').innerHTML = highlightYaml(yaml);
}

async function handlePushWorkflowToRepo() {
  if (!app.currentRepo) {
    showToast('กรุณาเลือก Repository ก่อนอัปโหลดไฟล์ Workflow', 'warn');
    return;
  }

  const yaml = generateWorkflowYaml(app.builder);
  let fname = (app.builder.filename || 'bot-runner.yml').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '-');
  if (!fname.endsWith('.yml') && !fname.endsWith('.yaml')) fname += '.yml';

  const btn = $('btn-push-yaml');
  btn.disabled = true;
  btn.textContent = 'กำลังอัปโหลด...';

  try {
    if (app.mode === 'demo') {
      await demoStore.pushWorkflowFile(fname, app.builder.name);
      showToast(`จำลองการอัปโหลด .github/workflows/${fname} เรียบร้อย! ลองไปกดสั่งรันที่แท็บควบคุมบอทได้เลย`);
    } else {
      const { owner, repo, default_branch } = app.currentRepo;
      await app.client.pushWorkflowFile(
        owner,
        repo,
        fname,
        yaml,
        default_branch || 'main',
        `chore: add bot workflow ${fname} via GitBot Runner`
      );
      showToast(`อัปโหลด .github/workflows/${fname} เข้า ${owner}/${repo} เรียบร้อยแล้ว!`);
    }
    await refreshRepoData(true);
  } catch (err) {
    showToast(err.message || 'อัปโหลด Workflow ไม่สำเร็จ (ตรวจสอบว่า Token มีสิทธิ์ workflow + contents:write)', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'อัปโหลดเข้า Repo';
  }
}

/* ==========================================================================
   Secrets & Setup Guide Tab
   ========================================================================== */

function renderSecretsView() {
  const link = $('link-github-secrets');
  if (app.currentRepo && app.mode === 'github') {
    link.href = `https://github.com/${app.currentRepo.full_name}/settings/secrets/actions/new`;
  } else {
    link.href = 'https://github.com';
  }

  const list = $('secrets-list');
  $('secrets-count-label').textContent = `${app.secrets.length} รายการ`;

  if (app.secretsError) {
    list.innerHTML = `
      <div class="empty-state">
        <h4>ไม่สามารถอ่านรายชื่อ Secrets ได้</h4>
        <p>${escapeHtml(app.secretsError)}</p>
      </div>
    `;
    return;
  }

  if (!app.secrets.length) {
    list.innerHTML = `
      <div class="empty-state">
        <h4>ยังไม่มี Repository Secrets</h4>
        <p>กดปุ่ม "เปิดหน้าเพิ่ม Secret บน GitHub" ด้านบนเพื่อเพิ่มตัวแปร เช่น <code class="inline-code">DISCORD_TOKEN</code></p>
      </div>
    `;
    return;
  }

  list.innerHTML = app.secrets
    .map(
      (s) => `
        <div class="secret-row">
          <div>
            <div class="secret-name">${escapeHtml(s.name)}</div>
            <div class="secret-date">อัปเดตล่าสุด: ${escapeHtml(formatRelativeTime(s.updated_at))}</div>
          </div>
          <span class="status-badge status-neutral">เข้ารหัสแล้ว</span>
        </div>
      `
    )
    .join('');
}

/* ==========================================================================
   Timers & Event Wiring
   ========================================================================== */

function startTimers() {
  if (app.pollTimer) clearInterval(app.pollTimer);
  app.pollTimer = setInterval(() => {
    if (app.autoPoll && !document.hidden) {
      refreshRepoData(true);
    }
  }, 15000);

  if (app.tickTimer) clearInterval(app.tickTimer);
  app.tickTimer = setInterval(() => {
    document.querySelectorAll('[data-live-start]').forEach((el) => {
      const iso = el.getAttribute('data-live-start');
      if (!iso) return;
      const span = el.querySelector('.live-duration');
      if (span) span.textContent = formatDuration(iso, null);
    });
  }, 1000);
}

function wireEvents() {
  // Tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  $('btn-go-builder').addEventListener('click', () => switchTab('builder'));

  // Run filters
  document.querySelectorAll('.filter-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.filter-pill').forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      app.runFilter = pill.dataset.filter;
      renderRunsList();
    });
  });

  // Topbar actions
  $('btn-refresh').addEventListener('click', () => refreshRepoData(false));

  $('btn-theme').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme');
    applyTheme(cur === 'light' ? 'dark' : 'light');
  });

  $('toggle-auto-poll').addEventListener('change', (e) => {
    app.autoPoll = e.target.checked;
  });

  $('repo-select').addEventListener('change', async (e) => {
    const found = app.repos.find((r) => r.full_name === e.target.value);
    if (found) {
      selectRepoObject(found);
      app.selectedRunId = null;
      await refreshRepoData();
    }
  });

  $('btn-custom-repo').addEventListener('click', () => {
    $('input-manual-repo').value = app.currentRepo?.full_name || '';
    openModal('modal-custom-repo');
  });

  // Connect modal triggers
  const openConnect = () => {
    $('input-pat').value = getStoredToken();
    $('input-default-repo').value = app.mode === 'github' && app.currentRepo ? app.currentRepo.full_name : '';
    openModal('modal-connect');
  };
  $('btn-connect').addEventListener('click', openConnect);
  $('btn-banner-connect').addEventListener('click', openConnect);

  // Modal close handlers
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.classList.remove('open');
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop.open').forEach((m) => m.classList.remove('open'));
    }
  });

  // Connect submit
  $('form-connect').addEventListener('submit', async (e) => {
    e.preventDefault();
    const token = $('input-pat').value.trim();
    const defaultRepo = $('input-default-repo').value.trim();
    const remember = $('input-remember-token').checked;
    if (!token) return;

    const btn = $('btn-submit-connect');
    btn.disabled = true;
    btn.textContent = 'กำลังเชื่อมต่อ...';

    try {
      await connectWithToken(token, defaultRepo, remember);
      closeModal('modal-connect');
      showToast(`เชื่อมต่อบัญชี @${app.user.login} สำเร็จ! โหลด ${app.repos.length} Repository แล้ว`);
    } catch (err) {
      showToast(err.message || 'เชื่อมต่อ GitHub ไม่สำเร็จ', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'เชื่อมต่อเลย';
    }
  });

  $('btn-switch-demo').addEventListener('click', async () => {
    saveToken('', false);
    closeModal('modal-connect');
    await enterDemoMode();
    showToast('สลับกลับไปยังโหมดทดลองใช้งานแล้ว', 'warn');
  });

  // Dispatch modal submit
  $('form-dispatch').addEventListener('submit', handleConfirmDispatch);

  // Manual repo modal submit
  $('form-custom-repo').addEventListener('submit', async (e) => {
    e.preventDefault();
    const raw = $('input-manual-repo').value.trim();
    if (!raw.includes('/')) {
      showToast('กรุณากรอกในรูปแบบ owner/repo เช่น ice45744/d-bot', 'warn');
      return;
    }
    const [owner, repo] = raw.split('/').map((s) => s.trim());
    if (app.mode === 'demo') {
      showToast('กรุณาเชื่อมต่อ GitHub Token ก่อนเพื่อเปิด Repository จริงของคุณ', 'warn');
      closeModal('modal-custom-repo');
      openConnect();
      return;
    }

    try {
      const repoObj = await app.client.getRepo(owner, repo);
      if (!app.repos.some((r) => r.full_name.toLowerCase() === repoObj.full_name.toLowerCase())) {
        app.repos.unshift(repoObj);
      }
      selectRepoObject(repoObj);
      renderRepoDropdown();
      closeModal('modal-custom-repo');
      await refreshRepoData();
      showToast(`เปิด Repository ${repoObj.full_name} แล้ว`);
    } catch (err) {
      showToast(err.message || 'ไม่พบ Repository นี้', 'error');
    }
  });
}

/* ==========================================================================
   Boot
   ========================================================================== */

async function boot() {
  const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME) || 'dark';
  applyTheme(savedTheme);
  wireEvents();
  initBuilder();
  startTimers();

  const token = getStoredToken();
  if (token) {
    try {
      await connectWithToken(token, '', Boolean(localStorage.getItem(STORAGE_KEYS.TOKEN)));
      return;
    } catch {
      saveToken('', false);
    }
  }
  await enterDemoMode();
}

boot();
