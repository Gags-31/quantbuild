import type { PipelineEvent, PreviewInfo, Project, ProjectSummary, ServerConfig } from "./types";

const BASE = "";

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const resp = await fetch(BASE + path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!resp.ok) {
    let detail = resp.statusText;
    try {
      const body = await resp.json();
      detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }
  return (await resp.json()) as T;
}

export const api = {
  config: () => request<ServerConfig>("/api/config"),
  listProjects: () => request<ProjectSummary[]>("/api/projects"),
  createProject: (requirement: string, name?: string) =>
    request<{ id: string; name: string; status: string }>("/api/projects", {
      method: "POST",
      body: JSON.stringify({ requirement, name: name || null }),
    }),
  getProject: (id: string) => request<Project>(`/api/projects/${id}`),
  deleteProject: (id: string) =>
    request<{ status: string }>(`/api/projects/${id}`, { method: "DELETE" }),
  renameProject: (id: string, name: string) =>
    request<any>(`/api/projects/${id}`, { method: "PATCH", body: JSON.stringify({ name }) }),
  updateProject: (id: string, data: { name?: string; pinned?: boolean; archived?: boolean; tags?: string[]; notes?: string }) =>
    request<any>(`/api/projects/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  duplicateProject: (id: string) =>
    request<{ id: string; name: string; status: string }>(`/api/projects/${id}/duplicate`, { method: "POST" }),
  bulkDelete: (ids: string[]) =>
    request<{ deleted: string[]; count: number }>(`/api/projects/bulk-delete`, { method: "POST", body: JSON.stringify({ ids }) }),
  stats: () => request<import("./types").ProjectStats>("/api/stats"),
  metadata: (id: string) => request<any>(`/api/projects/${id}/metadata`),
  modifyProject: (id: string, instruction: string) =>
    request<{ status: string }>(`/api/projects/${id}/modify`, {
      method: "POST",
      body: JSON.stringify({ instruction }),
    }),
  fileContent: (id: string, path: string) =>
    request<{ path: string; content: string }>(
      `/api/projects/${id}/files/content?path=${encodeURIComponent(path)}`
    ),
  downloadUrl: (id: string) => `/api/projects/${id}/download`,
  startPreview: (id: string) =>
    request<PreviewInfo>(`/api/projects/${id}/preview`, { method: "POST" }),
  previewStatus: (id: string) => request<PreviewInfo>(`/api/projects/${id}/preview`),
  stopPreview: (id: string) =>
    request<{ stopped: boolean }>(`/api/projects/${id}/preview`, { method: "DELETE" }),

  // v2 extreme
  listVersions: (id: string) => request<import("./types").VersionMeta[]>(`/api/projects/${id}/versions`),
  createVersion: (id: string) => request<import("./types").VersionMeta>(`/api/projects/${id}/versions`, { method: "POST" }),
  diffVersions: (id: string, a: string, b: string) =>
    request<import("./types").VersionDiff>(`/api/projects/${id}/versions/diff?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`),
  rollbackVersion: (id: string, version_id: string) =>
    request<{ rolled_back_to: string }>(`/api/projects/${id}/versions/rollback`, { method: "POST", body: JSON.stringify({ version_id }) }),
  chat: (id: string, message: string) =>
    request<import("./types").ChatResponse>(`/api/projects/${id}/chat`, { method: "POST", body: JSON.stringify({ message }) }),
  quality: (id: string) => request<import("./types").QualityReport>(`/api/projects/${id}/quality`),
  trace: (id: string) => request<import("./types").TraceReport>(`/api/projects/${id}/trace`),
  migrate: (id: string, instruction: string) =>
    request<import("./types").MigrationResult>(`/api/projects/${id}/migrate`, { method: "POST", body: JSON.stringify({ instruction }) }),
  eval: () => request<import("./types").EvalResult>("/api/eval"),
  plugins: () => request<import("./types").PluginInfo[]>("/api/plugins"),
  runPlugin: (id: string, plugin: string) =>
    request<any>(`/api/projects/${id}/plugins/run`, { method: "POST", body: JSON.stringify({ plugin }) }),
  templates: () => request<import("./types").ProjectTemplate[]>("/api/templates"),
  wizard: () => request<any>("/api/templates/wizard"),
  composeRequirement: (body: { domain: string; roles: string[]; entities: string[]; features: string[]; extra: string }) =>
    request<{ requirement: string }>("/api/templates/compose", { method: "POST", body: JSON.stringify(body) }),
  exportProject: (id: string, opts: { create_bundle?: boolean; try_github?: boolean; repo_name?: string } = {}) =>
    request<import("./types").ExportResult>(`/api/projects/${id}/export`, { method: "POST", body: JSON.stringify(opts) }),
  bundleUrl: (id: string) => `/api/projects/${id}/export/bundle`,
  deployGuide: (id: string) => request<any>(`/api/projects/${id}/deploy/guide`),
};

export function subscribeEvents(
  projectId: string,
  onEvent: (event: PipelineEvent) => void,
  onClose?: () => void
): () => void {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(`${proto}://${location.host}/ws/projects/${projectId}`);
  ws.onmessage = (msg) => {
    try {
      onEvent(JSON.parse(msg.data) as PipelineEvent);
    } catch {
      /* ignore malformed frames */
    }
  };
  ws.onclose = () => onClose?.();
  return () => ws.close();
}
