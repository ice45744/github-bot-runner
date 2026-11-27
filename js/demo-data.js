/**
 * GitBot Runner — Interactive Demo Mode Simulator
 * Allows testing Start/Stop/Rerun, Job Inspector, Secrets, and Workflow Upload without a PAT.
 */

function minutesAgo(mins) {
  return new Date(Date.now() - mins * 60 * 1000).toISOString();
}

export function createDemoStore() {
  let nextRunId = 900105;

  const state = {
    user: {
      login: 'demo-user',
      name: 'Demo Mode',
      avatar_url: '',
    },
    repos: [
      {
        full_name: 'demo-user/discord-bot-runner',
        name: 'discord-bot-runner',
        owner: { login: 'demo-user' },
        default_branch: 'main',
        private: false,
        html_url: 'https://github.com',
      },
      {
        full_name: 'demo-user/python-auto-bot',
        name: 'python-auto-bot',
        owner: { login: 'demo-user' },
        default_branch: 'main',
        private: true,
        html_url: 'https://github.com',
      },
    ],
    branches: ['main', 'dev'],
    workflows: [
      {
        id: 101,
        name: 'Discord Bot Runner (Node.js)',
        path: '.github/workflows/discord-bot-node.yml',
        state: 'active',
        html_url: 'https://github.com',
      },
      {
        id: 102,
        name: 'Auto-News & Price Alert (Python)',
        path: '.github/workflows/python-news-bot.yml',
        state: 'active',
        html_url: 'https://github.com',
      },
      {
        id: 103,
        name: 'Minecraft AFK Utility Bot',
        path: '.github/workflows/game-bot.yml',
        state: 'active',
        html_url: 'https://github.com',
      },
    ],
    runs: [
      {
        id: 900104,
        workflow_id: 101,
        name: 'Discord Bot Runner (Node.js)',
        display_title: 'Discord Bot Runner (Node.js)',
        head_branch: 'main',
        event: 'workflow_dispatch',
        status: 'in_progress',
        conclusion: null,
        run_number: 42,
        created_at: minutesAgo(38),
        run_started_at: minutesAgo(38),
        updated_at: minutesAgo(1),
        html_url: 'https://github.com',
        actor: { login: 'demo-user' },
      },
      {
        id: 900103,
        workflow_id: 102,
        name: 'Auto-News & Price Alert (Python)',
        display_title: 'Auto-News & Price Alert (Python)',
        head_branch: 'main',
        event: 'schedule',
        status: 'completed',
        conclusion: 'success',
        run_number: 118,
        created_at: minutesAgo(62),
        run_started_at: minutesAgo(62),
        updated_at: minutesAgo(60),
        html_url: 'https://github.com',
        actor: { login: 'demo-user' },
      },
      {
        id: 900102,
        workflow_id: 103,
        name: 'Minecraft AFK Utility Bot',
        display_title: 'Minecraft AFK Utility Bot',
        head_branch: 'main',
        event: 'workflow_dispatch',
        status: 'completed',
        conclusion: 'failure',
        run_number: 7,
        created_at: minutesAgo(195),
        run_started_at: minutesAgo(195),
        updated_at: minutesAgo(193),
        html_url: 'https://github.com',
        actor: { login: 'demo-user' },
      },
      {
        id: 900101,
        workflow_id: 101,
        name: 'Discord Bot Runner (Node.js)',
        display_title: 'Discord Bot Runner (Node.js)',
        head_branch: 'main',
        event: 'workflow_dispatch',
        status: 'completed',
        conclusion: 'success',
        run_number: 41,
        created_at: minutesAgo(390),
        run_started_at: minutesAgo(390),
        updated_at: minutesAgo(45),
        html_url: 'https://github.com',
        actor: { login: 'demo-user' },
      },
    ],
    jobsByRun: {
      900104: [
        {
          id: 5001,
          name: 'run-bot',
          status: 'in_progress',
          conclusion: null,
          started_at: minutesAgo(38),
          steps: [
            { name: 'Set up job', status: 'completed', conclusion: 'success', started_at: minutesAgo(38), completed_at: minutesAgo(38) },
            { name: 'Checkout repository', status: 'completed', conclusion: 'success', started_at: minutesAgo(38), completed_at: minutesAgo(37.9) },
            { name: 'Setup Node.js', status: 'completed', conclusion: 'success', started_at: minutesAgo(37.9), completed_at: minutesAgo(37.7) },
            { name: 'Install dependencies', status: 'completed', conclusion: 'success', started_at: minutesAgo(37.7), completed_at: minutesAgo(37.2) },
            { name: 'Start Bot', status: 'in_progress', conclusion: null, started_at: minutesAgo(37.2), completed_at: null },
          ],
          sampleLog: `[INFO] Node.js v22.11.0 ready\n[INFO] Loaded 14 slash commands\n[READY] Logged in as CyberHelper#4821 (8 guilds)\n[HEARTBEAT] WebSocket ping: 41ms — Bot online and listening...`,
        },
      ],
      900103: [
        {
          id: 5002,
          name: 'run-bot',
          status: 'completed',
          conclusion: 'success',
          started_at: minutesAgo(62),
          steps: [
            { name: 'Checkout repository', status: 'completed', conclusion: 'success', started_at: minutesAgo(62), completed_at: minutesAgo(61.9) },
            { name: 'Setup Python', status: 'completed', conclusion: 'success', started_at: minutesAgo(61.9), completed_at: minutesAgo(61.6) },
            { name: 'Install dependencies', status: 'completed', conclusion: 'success', started_at: minutesAgo(61.6), completed_at: minutesAgo(61.1) },
            { name: 'Start Bot', status: 'completed', conclusion: 'success', started_at: minutesAgo(61.1), completed_at: minutesAgo(60.0) },
          ],
          sampleLog: `[INFO] Fetching latest feed items...\n[OK] Sent 3 updates to Telegram channel.\n[DONE] Process exited with code 0.`,
        },
      ],
      900102: [
        {
          id: 5003,
          name: 'run-bot',
          status: 'completed',
          conclusion: 'failure',
          started_at: minutesAgo(195),
          steps: [
            { name: 'Checkout repository', status: 'completed', conclusion: 'success', started_at: minutesAgo(195), completed_at: minutesAgo(194.9) },
            { name: 'Setup Node.js', status: 'completed', conclusion: 'success', started_at: minutesAgo(194.9), completed_at: minutesAgo(194.7) },
            { name: 'Install dependencies', status: 'completed', conclusion: 'success', started_at: minutesAgo(194.7), completed_at: minutesAgo(194.2) },
            { name: 'Start Bot', status: 'completed', conclusion: 'failure', started_at: minutesAgo(194.2), completed_at: minutesAgo(193.0) },
          ],
          sampleLog: `[ERROR] Missing environment variable: SERVER_HOST\n[HINT] เพิ่ม Secret ชื่อ SERVER_HOST ใน Repository Settings > Secrets > Actions\nError: Process completed with exit code 1.`,
        },
      ],
    },
    secrets: [
      { name: 'DISCORD_TOKEN', updated_at: minutesAgo(1440) },
      { name: 'BOT_TOKEN', updated_at: minutesAgo(4320) },
      { name: 'GH_PAT', updated_at: minutesAgo(7200) },
    ],
  };

  return {
    getUser: async () => state.user,
    listRepos: async () => state.repos,
    listBranches: async () => state.branches,
    listWorkflows: async () => [...state.workflows],
    listRuns: async () => [...state.runs],
    listSecrets: async () => [...state.secrets],
    getRunJobs: async (runId) => {
      if (state.jobsByRun[runId]) return state.jobsByRun[runId];
      const run = state.runs.find((r) => r.id === runId);
      const isRunning = run && (run.status === 'in_progress' || run.status === 'queued');
      return [
        {
          id: runId + 10,
          name: 'run-bot',
          status: run?.status || 'completed',
          conclusion: run?.conclusion || null,
          started_at: run?.run_started_at || minutesAgo(1),
          steps: [
            { name: 'Checkout repository', status: 'completed', conclusion: 'success', started_at: run?.created_at, completed_at: run?.created_at },
            { name: 'Install dependencies', status: 'completed', conclusion: 'success', started_at: run?.created_at, completed_at: run?.created_at },
            { name: 'Start Bot', status: isRunning ? 'in_progress' : 'completed', conclusion: isRunning ? null : (run?.conclusion || 'success'), started_at: run?.created_at, completed_at: isRunning ? null : run?.updated_at },
          ],
          sampleLog: isRunning
            ? `[DEMO] บอทกำลังทำงานในโหมดทดลอง...\n[INFO] Workflow "${run?.name}" กำลังรันบน ubuntu-latest`
            : `[DEMO] จบการทำงานด้วยสถานะ: ${run?.conclusion || 'completed'}`,
        },
      ];
    },
    dispatchWorkflow: async (workflowId, branch) => {
      const wf = state.workflows.find((w) => String(w.id) === String(workflowId));
      const now = new Date().toISOString();
      const newRun = {
        id: nextRunId++,
        workflow_id: wf ? wf.id : 101,
        name: wf ? wf.name : 'Custom Bot',
        display_title: wf ? wf.name : 'Custom Bot',
        head_branch: branch || 'main',
        event: 'workflow_dispatch',
        status: 'in_progress',
        conclusion: null,
        run_number: (state.runs[0]?.run_number || 40) + 1,
        created_at: now,
        run_started_at: now,
        updated_at: now,
        html_url: 'https://github.com',
        actor: { login: 'demo-user' },
      };
      state.runs.unshift(newRun);
      return newRun;
    },
    cancelRun: async (runId) => {
      const run = state.runs.find((r) => r.id === runId);
      if (run) {
        run.status = 'completed';
        run.conclusion = 'cancelled';
        run.updated_at = new Date().toISOString();
      }
      if (state.jobsByRun[runId]) {
        state.jobsByRun[runId].forEach((j) => {
          j.status = 'completed';
          j.conclusion = 'cancelled';
          j.steps.forEach((s) => {
            if (s.status !== 'completed') {
              s.status = 'completed';
              s.conclusion = 'cancelled';
              s.completed_at = new Date().toISOString();
            }
          });
        });
      }
    },
    rerunWorkflow: async (runId) => {
      const old = state.runs.find((r) => r.id === runId);
      const now = new Date().toISOString();
      const newRun = {
        ...(old || state.runs[0]),
        id: nextRunId++,
        status: 'in_progress',
        conclusion: null,
        run_number: (state.runs[0]?.run_number || 40) + 1,
        created_at: now,
        run_started_at: now,
        updated_at: now,
      };
      state.runs.unshift(newRun);
      return newRun;
    },
    pushWorkflowFile: async (filename, name) => {
      const path = `.github/workflows/${filename}`;
      const existing = state.workflows.find((w) => w.path === path);
      if (existing) {
        existing.name = name || existing.name;
      } else {
        state.workflows.push({
          id: 200 + state.workflows.length,
          name: name || filename,
          path,
          state: 'active',
          html_url: 'https://github.com',
        });
      }
    },
  };
}
