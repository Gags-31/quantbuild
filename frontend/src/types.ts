export interface EntityField {
  name: string;
  type: string;
  primary_key?: boolean;
  unique?: boolean;
  nullable?: boolean;
  ref?: string;
  ref_table?: string;
  default?: unknown;
}

export interface Entity {
  name: string;
  table: string;
  description: string;
  fields: EntityField[];
}

export interface Specification {
  name: string;
  app_type: string;
  domain: string;
  summary: string;
  users: string[];
  features: string[];
  entities: Entity[];
  security: {
    authentication: string;
    authorization: string;
    roles: string[];
    oauth_provider?: string;
  };
  non_functional: Record<string, string>;
}

export interface Architecture {
  style: string;
  rationale: string;
  components: { name: string; kind: string; description: string }[];
  layers: { name: string; technology: string; responsibility: string }[];
  communication: string;
  diagram: string;
  pipeline_diagram?: string;
  deployment_topology: string;
}

export interface DatabaseSchema {
  entities: Entity[];
  relationships: { from: string; to: string; type: string; field: string; description: string }[];
  sql: string;
  er_diagram: string;
  indexes: string[];
}

export interface ApiContract {
  openapi: Record<string, unknown>;
  endpoints: { method: string; path: string; summary: string; resource: string }[];
}

export interface UiDesign {
  pages: { name: string; path: string; public: boolean; description: string; components: string[] }[];
  shared_components: string[];
  navigation: string[];
  style: Record<string, string>;
}

export interface TestResult {
  ok: boolean | null;
  passed?: number;
  failed?: number;
  output?: string;
}

export interface Tests {
  files: string[];
  traceability: { requirement: string; test_file: string }[];
  result: TestResult;
  passed: boolean;
}

export interface SecurityReport {
  score: number;
  grade: string;
  checks_passed: string[];
  findings: { severity: string; category: string; detail: string; fix: string }[];
  summary: string;
}

export interface ValidationStage {
  status: string;
  detail: string;
}

export interface Validation {
  ok: boolean;
  iterations: number;
  history: {
    iteration: number;
    report: { ok: boolean; stages: Record<string, ValidationStage> };
  }[];
}

export interface ImpactAnalysis {
  change_request: string;
  intent: string;
  affected: Record<string, string[]>;
  risk: string;
  safe: boolean;
}

export interface Modification {
  instruction: string;
  analysis: { intent: string; new_entities: string[]; removed_entities: string[]; new_features: string[] };
  affected: Record<string, string[]>;
}

export interface VersionMeta {
  id: string;
  reason: string;
  created_at: number;
  status?: string;
  file_count?: number;
}

export interface VersionDiff {
  a: string;
  b: string;
  changed: number;
  changes: { path: string; status: string; diff: string }[];
}

export interface ChatResponse {
  answer: string;
  citations: { source: string; excerpt: string }[];
  sources_searched: number;
}

export interface QualityCheck {
  name: string;
  passed: boolean;
  detail: string;
  severity: string;
}

export interface QualityReport {
  score: number;
  grade: string;
  gates_passed: boolean;
  checks: QualityCheck[];
  findings: { gate: string; severity: string; detail: string }[];
  summary: string;
}

export interface TraceSpan {
  agent: string;
  started: number | null;
  finished: number | null;
  events: number;
  errors: number;
  duration_s: number | null;
}

export interface TraceReport {
  project_id: string;
  event_count: number;
  agent_count: number;
  spans: TraceSpan[];
  est_tokens: number;
  est_cost_usd: number;
  mode: string;
  note: string;
}

export interface MigrationResult {
  instruction: string;
  actions: { type: string; table?: string; [k: string]: unknown }[];
  sql: string;
  safe: boolean;
  note: string;
}

export interface EvalResult {
  ran_at: number;
  projects_evaluated: number;
  average_score: number;
  results: { project_id: string; name: string; score: number; passed: number; total: number; checks: Record<string, boolean> }[];
  summary: string;
}

export interface PluginInfo { name: string; path: string; kind: string; enabled: boolean }
export interface ProjectTemplate { id: string; name: string; category: string; description: string; requirement: string; features: string[] }

export interface ExportResult {
  ok: boolean;
  steps: { step: string; code: number; out: string }[];
  bundle?: string | null;
  remote?: string | null;
  pushed?: boolean;
}

export interface Project {
  id: string;
  name: string;
  requirement: string;
  mode: string;
  status: string;
  created_at: number;
  specification: Specification;
  architecture: Architecture;
  tech_stack: Record<string, Record<string, string> | string>;
  database_schema: DatabaseSchema;
  api_contract: ApiContract;
  ui_design: UiDesign;
  file_structure: string[];
  dependencies: Record<string, string[]>;
  tests: Tests;
  validation: Validation;
  security: SecurityReport;
  documentation: Record<string, string>;
  deployment: { files: string[]; targets: string[]; status: string };
  known_issues: string[];
  modifications: Modification[];
  impact_analyses: ImpactAnalysis[];
  quality?: QualityReport;
  observability?: TraceReport;
  migrations?: MigrationResult[];
  export_info?: ExportResult;
}

export interface ProjectSummary {
  id: string;
  name: string;
  status: string;
  app_type: string;
  created_at: number;
  updated_at?: number;
  requirement: string;
  pinned?: boolean;
  archived?: boolean;
  tags?: string[];
  notes?: string;
}

export interface ProjectStats {
  total: number;
  generated: number;
  failed: number;
  in_progress: number;
  pinned: number;
  archived: number;
  by_status: Record<string, number>;
}

export interface PipelineEvent {
  project_id: string;
  agent: string;
  stage: string;
  status: "started" | "thinking" | "finished" | "failed" | "info";
  message: string;
  detail: Record<string, unknown>;
  ts: number;
}

export interface ServerConfig {
  llm_provider: string;
  llm_model: string;
  llm_online: boolean;
  max_debug_iterations: number;
}

export interface PreviewInfo {
  running: boolean;
  url?: string;
  docs?: string;
  health?: string;
  port?: number;
  uptime_seconds?: number;
}
