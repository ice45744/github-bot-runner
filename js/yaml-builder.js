/**
 * GitBot Runner — Bot Workflow YAML Generator & Highlighter
 * Supports Discord (Node.js / Python), Telegram/LINE, Minecraft/Game, and Custom bots.
 */

export const BOT_TEMPLATES = [
  {
    id: 'discord-node',
    label: 'Discord Bot (Node.js)',
    desc: 'discord.js / npm / pnpm พร้อม DISCORD_TOKEN',
    defaults: {
      name: 'Discord Bot Runner (Node.js)',
      filename: 'discord-bot-node.yml',
      runtime: 'node-22',
      workdir: '.',
      installCmd: 'npm ci || npm install',
      startCmd: 'node index.js',
      runMode: 'manual',
      cronExpr: '0 */6 * * *',
      timeoutMinutes: 350,
      secrets: ['DISCORD_TOKEN'],
    },
  },
  {
    id: 'discord-python',
    label: 'Discord Bot (Python)',
    desc: 'discord.py / py-cord / nextcord พร้อม pip cache',
    defaults: {
      name: 'Discord Bot Runner (Python)',
      filename: 'discord-bot-python.yml',
      runtime: 'python-3.12',
      workdir: '.',
      installCmd: 'pip install -r requirements.txt',
      startCmd: 'python bot.py',
      runMode: 'manual',
      cronExpr: '0 */6 * * *',
      timeoutMinutes: 350,
      secrets: ['DISCORD_TOKEN'],
    },
  },
  {
    id: 'telegram-line',
    label: 'Telegram / LINE Bot',
    desc: 'บอทแจ้งเตือน / แชทบอท Python หรือ Node.js',
    defaults: {
      name: 'Telegram & LINE Bot Runner',
      filename: 'chat-bot.yml',
      runtime: 'python-3.12',
      workdir: '.',
      installCmd: 'pip install -r requirements.txt',
      startCmd: 'python main.py',
      runMode: 'cron',
      cronExpr: '*/30 * * * *',
      timeoutMinutes: 30,
      secrets: ['BOT_TOKEN', 'CHANNEL_SECRET'],
    },
  },
  {
    id: 'game-bot',
    label: 'บอทเกม / Minecraft',
    desc: 'Mineflayer / AFK Bot / Game Utility Script',
    defaults: {
      name: 'Game Bot Runner',
      filename: 'game-bot.yml',
      runtime: 'node-20',
      workdir: '.',
      installCmd: 'npm install',
      startCmd: 'node bot.js',
      runMode: 'auto-restart',
      cronExpr: '0 */6 * * *',
      timeoutMinutes: 345,
      secrets: ['BOT_USERNAME', 'SERVER_HOST'],
    },
  },
  {
    id: 'custom',
    label: 'บอททั่วไป / กำหนดเอง',
    desc: 'สคริปต์ทุกประเภท กำหนด Runtime และคำสั่งเองได้อิสระ',
    defaults: {
      name: 'Custom Bot Runner',
      filename: 'custom-bot.yml',
      runtime: 'bash',
      workdir: '.',
      installCmd: '',
      startCmd: 'bash run.sh',
      runMode: 'manual',
      cronExpr: '0 0 * * *',
      timeoutMinutes: 180,
      secrets: ['API_KEY'],
    },
  },
];

function sanitizeFilename(raw) {
  let clean = (raw || 'bot-runner.yml').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '-');
  if (!clean.endsWith('.yml') && !clean.endsWith('.yaml')) {
    clean += '.yml';
  }
  return clean;
}

function yamlEscape(val) {
  const str = String(val ?? '');
  if (!str || /[:#{}\[\],&*!|>'"%@`]|^\s|\s$/.test(str)) {
    return JSON.stringify(str);
  }
  return str;
}

function getSetupSteps(runtime) {
  switch (runtime) {
    case 'node-22':
    case 'node-20': {
      const ver = runtime === 'node-22' ? '22' : '20';
      return [
        '      - name: Setup Node.js',
        '        uses: actions/setup-node@v4',
        '        with:',
        `          node-version: '${ver}'`,
      ];
    }
    case 'python-3.12':
    case 'python-3.11': {
      const ver = runtime === 'python-3.12' ? '3.12' : '3.11';
      return [
        '      - name: Setup Python',
        '        uses: actions/setup-python@v5',
        '        with:',
        `          python-version: '${ver}'`,
      ];
    }
    case 'go-1.23':
      return [
        '      - name: Setup Go',
        '        uses: actions/setup-go@v5',
        '        with:',
        "          go-version: '1.23'",
      ];
    default:
      return [];
  }
}

export function generateWorkflowYaml(config) {
  const name = (config.name || 'Bot Runner').trim();
  const filename = sanitizeFilename(config.filename);
  const runtime = config.runtime || 'node-22';
  const workdir = (config.workdir || '.').trim() || '.';
  const installCmd = (config.installCmd || '').trim();
  const startCmd = (config.startCmd || 'echo "Bot started"').trim();
  const runMode = config.runMode || 'manual';
  const cronExpr = (config.cronExpr || '0 */6 * * *').trim();
  const timeoutMinutes = Math.max(5, Math.min(355, Number(config.timeoutMinutes) || 345));
  const secrets = (config.secrets || [])
    .map((s) => s.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_'))
    .filter(Boolean);

  const lines = [];
  lines.push(`# สร้างโดย GitBot Runner — บันทึกไฟล์นี้ไว้ที่ .github/workflows/${filename}`);
  lines.push(`name: ${yamlEscape(name)}`);
  lines.push('');
  lines.push('on:');
  lines.push('  workflow_dispatch:');
  lines.push('    inputs:');
  lines.push('      run_note:');
  lines.push("        description: 'หมายเหตุการรัน (ไม่บังคับ)'");
  lines.push('        required: false');
  lines.push("        default: 'Started from GitBot Runner'");

  if (runMode === 'cron') {
    lines.push('  schedule:');
    lines.push(`    - cron: '${cronExpr}'`);
  }

  lines.push('');
  lines.push('concurrency:');
  lines.push(`  group: bot-${filename.replace(/\.ya?ml$/, '')}`);
  lines.push('  cancel-in-progress: false');
  lines.push('');
  lines.push('jobs:');
  lines.push('  run-bot:');
  lines.push('    runs-on: ubuntu-latest');
  lines.push(`    timeout-minutes: ${timeoutMinutes}`);

  if (workdir !== '.') {
    lines.push('    defaults:');
    lines.push('      run:');
    lines.push(`        working-directory: ${yamlEscape(workdir)}`);
  }

  lines.push('    steps:');
  lines.push('      - name: Checkout repository');
  lines.push('        uses: actions/checkout@v4');

  const setupSteps = getSetupSteps(runtime);
  if (setupSteps.length > 0) {
    lines.push('');
    lines.push(...setupSteps);
  }

  if (installCmd) {
    lines.push('');
    lines.push('      - name: Install dependencies');
    lines.push(`        run: ${installCmd}`);
  }

  lines.push('');
  lines.push('      - name: Start Bot');

  if (secrets.length > 0) {
    lines.push('        env:');
    for (const key of secrets) {
      lines.push(`          ${key}: \${{ secrets.${key} }}`);
    }
  }

  if (runMode === 'auto-restart') {
    const softSeconds = Math.max(60, (timeoutMinutes - 5) * 60);
    lines.push('        # รันบอทจนใกล้ครบเวลาแล้วจบอย่างปลอดภัยเพื่อเริ่มรอบใหม่');
    lines.push(`        run: timeout --signal=SIGINT ${softSeconds}s ${startCmd} || true`);
    lines.push('');
    lines.push('      - name: Trigger Next Cycle (Auto-Restart)');
    lines.push('        if: ${{ !cancelled() && secrets.GH_PAT != \'\' }}');
    lines.push('        env:');
    lines.push('          GH_TOKEN: ${{ secrets.GH_PAT }}');
    lines.push('        run: |');
    lines.push(`          gh workflow run ${filename} --repo "\${{ github.repository }}" --ref "\${{ github.ref_name }}" -f run_note="Auto-restarted cycle"`);
  } else {
    lines.push(`        run: ${startCmd}`);
  }

  lines.push('');
  return lines.join('\n');
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Clean client-side YAML syntax highlighter
 */
export function highlightYaml(yaml) {
  return yaml
    .split('\n')
    .map((line) => {
      const escaped = escapeHtml(line);
      if (/^\s*#/.test(escaped)) {
        return `<span class="syn-comment">${escaped}</span>`;
      }
      // Match leading key: value
      const keyMatch = escaped.match(/^(\s*-?\s*)([A-Za-z0-9_.-]+)(:)(\s*)(.*)$/);
      if (keyMatch) {
        const [, indent, key, colon, space, rest] = keyMatch;
        const coloredRest = colorValue(rest);
        return `${indent}<span class="syn-key">${key}</span>${colon}${space}${coloredRest}`;
      }
      return colorValue(escaped);
    })
    .join('\n');
}

function colorValue(val) {
  if (!val) return '';
  // Highlight GitHub expressions ${{ ... }}
  let out = val.replace(/(\$\{\{[^}]+\}\})/g, '<span class="syn-expr">$1</span>');
  if (/^(true|false|\d+)$/.test(val.trim())) {
    return `<span class="syn-bool">${out}</span>`;
  }
  if (/^['"].*['"]$/.test(val.trim())) {
    return `<span class="syn-string">${out}</span>`;
  }
  return out;
}
