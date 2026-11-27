/**
 * GitBot Runner — GitHub REST API v3 Client (Browser-Only, Zero Backend)
 * Communicates directly with https://api.github.com using the user's PAT.
 */

const GITHUB_API_BASE = 'https://api.github.com';

export class GitHubApiError extends Error {
  constructor(message, status, details = '') {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
    this.details = details;
  }
}

function translateError(status, apiMessage = '') {
  const lower = (apiMessage || '').toLowerCase();
  if (status === 401) {
    return 'Token ไม่ถูกต้องหรือหมดอายุ กรุณาตรวจสอบ Personal Access Token อีกครั้ง';
  }
  if (status === 403) {
    if (lower.includes('rate limit')) {
      return 'ใช้งาน GitHub API เกินโควต้าชั่วคราว กรุณารอสักครู่แล้วลองใหม่';
    }
    return 'สิทธิ์ของ Token ไม่เพียงพอ (ตรวจสอบว่าเปิดสิทธิ์ repo / workflow / actions:write แล้ว)';
  }
  if (status === 404) {
    return 'ไม่พบ Repository หรือไฟล์ที่ระบุ (หากเป็น Private Repo ต้องเปิดสิทธิ์เข้าถึง Repo นั้นใน Token)';
  }
  if (status === 422) {
    if (lower.includes('workflow_dispatch')) {
      return 'Workflow นี้ยังไม่ได้เปิด event "workflow_dispatch" จึงไม่สามารถกดสั่งรันจากหน้าเว็บได้';
    }
    return `GitHub ปฏิเสธคำสั่ง (422): ${apiMessage || 'ข้อมูลไม่ถูกต้อง'}`;
  }
  return apiMessage ? `เกิดข้อผิดพลาด (${status}): ${apiMessage}` : `เกิดข้อผิดพลาดจาก GitHub API (${status})`;
}

/**
 * UTF-8 safe base64 encoder for GitHub Contents API
 */
function toBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export class GitHubClient {
  constructor(token) {
    this.token = token;
  }

  async request(path, options = {}) {
    const url = path.startsWith('http') ? path : `${GITHUB_API_BASE}${path}`;
    const headers = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.headers || {}),
    };
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    const res = await fetch(url, {
      ...options,
      headers,
    });

    if (res.status === 204) {
      return null;
    }

    let data = null;
    const text = await res.text();
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }

    if (!res.ok) {
      const apiMsg = data && typeof data === 'object' ? data.message : '';
      throw new GitHubApiError(translateError(res.status, apiMsg), res.status, apiMsg);
    }

    return data;
  }

  async getCurrentUser() {
    return this.request('/user');
  }

  async listRepos() {
    const repos = await this.request('/user/repos?sort=pushed&direction=desc&per_page=100&affiliation=owner,collaborator,organization_member');
    return Array.isArray(repos) ? repos : [];
  }

  async getRepo(owner, repo) {
    return this.request(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);
  }

  async listBranches(owner, repo) {
    const branches = await this.request(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=50`);
    return Array.isArray(branches) ? branches.map((b) => b.name) : [];
  }

  async listWorkflows(owner, repo) {
    const data = await this.request(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows?per_page=50`);
    return data?.workflows || [];
  }

  async listRuns(owner, repo, perPage = 25) {
    const data = await this.request(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/runs?per_page=${perPage}`);
    return data?.workflow_runs || [];
  }

  async dispatchWorkflow(owner, repo, workflowId, ref, inputs = {}) {
    const body = { ref };
    if (inputs && Object.keys(inputs).length > 0) {
      body.inputs = inputs;
    }
    return this.request(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/${encodeURIComponent(workflowId)}/dispatches`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    );
  }

  async cancelRun(owner, repo, runId) {
    return this.request(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/runs/${encodeURIComponent(runId)}/cancel`,
      { method: 'POST' }
    );
  }

  async rerunWorkflow(owner, repo, runId) {
    return this.request(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/runs/${encodeURIComponent(runId)}/rerun`,
      { method: 'POST' }
    );
  }

  async getRunJobs(owner, repo, runId) {
    const data = await this.request(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/runs/${encodeURIComponent(runId)}/jobs?per_page=30`
    );
    return data?.jobs || [];
  }

  async listSecrets(owner, repo) {
    try {
      const data = await this.request(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/secrets?per_page=100`);
      return data?.secrets || [];
    } catch (err) {
      if (err.status === 403 || err.status === 404) {
        return { error: err.message, secrets: [] };
      }
      throw err;
    }
  }

  /**
   * Create or update a workflow YAML file inside .github/workflows/<filename>
   */
  async pushWorkflowFile(owner, repo, filename, yamlContent, branch, commitMessage) {
    const cleanName = filename.replace(/^\/+/, '').replace(/^\.github\/workflows\//, '');
    const filePath = `.github/workflows/${cleanName}`;
    let existingSha = null;

    try {
      const existing = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${filePath}?ref=${encodeURIComponent(branch)}`
      );
      if (existing && existing.sha) {
        existingSha = existing.sha;
      }
    } catch (err) {
      // 404 means the file doesn't exist yet — which is fine
      if (err.status !== 404) {
        throw err;
      }
    }

    const payload = {
      message: commitMessage || `Add/Update bot workflow: ${cleanName}`,
      content: toBase64Utf8(yamlContent),
      branch,
    };
    if (existingSha) {
      payload.sha = existingSha;
    }

    return this.request(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${filePath}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
  }
}
