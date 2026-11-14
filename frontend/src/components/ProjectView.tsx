import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import type {
  ChatResponse, EvalResult, ExportResult, MigrationResult, PluginInfo,
  PreviewInfo, Project, QualityReport, TraceReport, VersionDiff, VersionMeta,
} from "../types";
import MermaidDiagram from "./MermaidDiagram";

const TABS = [
  "Overview", "Architecture", "Database", "API", "UI/UX", "Files",
  "Tests", "Security", "Quality", "Docs", "Deploy",
  "Versions", "Chat", "Trace", "Migrate", "Export",
] as const;

type Tab = (typeof TABS)[number];

const METHOD_COLORS: Record<string, string> = {
  GET: "bg-emerald-500/15 text-emerald-400",
  POST: "bg-sky-500/15 text-sky-400",
  PUT: "bg-amber-500/15 text-amber-400",
  DELETE: "bg-red-500/15 text-red-400",
};

function Badge({ children, color }: { children: React.ReactNode; color: string }) {
  return <span className={`text-xs font-mono px-2 py-0.5 rounded ${color}`}>{children}</span>;
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-6">
      <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wide mb-3">{title}</h3>
      {children}
    </div>
  );
}
function StatusBadge({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    created: ["⏳ queued", "bg-slate-500/15 text-slate-400"],
    generating: ["⚙️ generating", "bg-brand-500/15 text-brand-400"],
    modifying: ["✨ modifying", "bg-purple-500/15 text-purple-400"],
    generated: ["✅ generated", "bg-emerald-500/15 text-emerald-400"],
    failed: ["❌ failed", "bg-red-500/15 text-red-400"],
  };
  const [label, cls] = map[status] ?? [status, "bg-slate-500/15 text-slate-400"];
  return <span className={`text-sm px-3 py-1.5 rounded-lg font-medium ${cls}`}>{label}</span>;
}
function EmptyState({ text }: { text: string }) {
  return <div className="text-center py-16 text-slate-500"><div className="text-4xl mb-3">⏳</div><p className="text-sm">{text}</p></div>;
}
function StatCard({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="bg-surface-850/60 border border-surface-800 rounded-lg p-4 text-center">
      <div className={`text-2xl font-bold ${accent ?? "text-slate-100"}`}>{value}</div>
      <div className="text-xs text-slate-500 mt-1">{label}</div>
    </div>
  );
}

export default function ProjectView({
  project, preview, onModify, onPreviewStart, onPreviewStop, busy,
}: {
  project: Project; preview: PreviewInfo | null;
  onModify: (instruction: string) => void;
  onPreviewStart: () => void; onPreviewStop: () => void; busy: boolean;
}) {
  const [tab, setTab] = useState<Tab>("Overview");
  const [instruction, setInstruction] = useState("");
  const generated = project.status === "generated" || project.status === "modifying";
  const spec = project.specification;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold text-slate-100 truncate">{project.name}</h1>
          <p className="text-sm text-slate-500">
            {spec?.app_type || "…"} · mode: {project.mode} · {project.file_structure.length} files
          </p>
        </div>
        <StatusBadge status={project.status} />
        {generated && (
          <>
            {preview?.running ? (
              <>
                <a href={`/preview/${project.id}`} target="_blank" rel="noreferrer"
                  className="btn-glow text-sm px-4 py-2">🌐 Open Website</a>
                <a href={`/sandbox/${project.id}/docs`} target="_blank" rel="noreferrer"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm rounded-lg px-4 py-2 transition">▶ API Docs</a>
                <button onClick={onPreviewStop} className="bg-surface-800 hover:bg-surface-800/70 text-slate-300 text-sm rounded-lg px-4 py-2 transition">Stop</button>
              </>
            ) : (
              <button onClick={onPreviewStart} className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm rounded-lg px-4 py-2 transition">▶ Run in Sandbox</button>
            )}
            <a href={api.downloadUrl(project.id)} className="btn-glow text-sm px-4 py-2">⬇ Download .zip</a>
          </>
        )}
      </div>

      {generated && (
        <div className="flex gap-2 mb-5">
          <input
            value={instruction} onChange={(e) => setInstruction(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && instruction.trim() && !busy) { onModify(instruction.trim()); setInstruction(""); } }}
            placeholder='Modify with natural language — e.g. "Add a wishlist feature" or "Rename price to unit_price in Product"'
            className="flex-1 rounded-lg px-4 py-2.5 text-sm"
          />
          <button
            onClick={() => { if (instruction.trim() && !busy) { onModify(instruction.trim()); setInstruction(""); } }}
            disabled={!instruction.trim() || busy}
            className="bg-purple-600 hover:bg-purple-700 disabled:opacity-40 text-white text-sm rounded-lg px-5 py-2.5 transition">
            {busy ? "Working…" : "✨ Apply"}
          </button>
        </div>
      )}

      <div className="flex gap-1 mb-5 border-b border-surface-800 overflow-x-auto">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-3.5 py-2 text-sm font-medium rounded-t-lg whitespace-nowrap transition ${
              tab === t ? "text-brand-400 border-b-2 border-brand-500 bg-surface-850/60" : "text-slate-500 hover:text-slate-300"
            }`}>{t}</button>
        ))}
      </div>

      {!generated && project.status !== "failed" ? (
        <EmptyState text="Agents are still working — artifacts will appear here as they are produced." />
      ) : (
        <div>
          {tab === "Overview" && <OverviewTab project={project} />}
          {tab === "Architecture" && <ArchitectureTab project={project} />}
          {tab === "Database" && <DatabaseTab project={project} />}
          {tab === "API" && <ApiTab project={project} />}
          {tab === "UI/UX" && <UiUxTab project={project} />}
          {tab === "Files" && <FilesTab project={project} />}
          {tab === "Tests" && <TestsTab project={project} />}
          {tab === "Security" && <SecurityTab project={project} />}
          {tab === "Quality" && <QualityTab project={project} />}
          {tab === "Docs" && <DocsTab project={project} />}
          {tab === "Deploy" && <DeployTab project={project} />}
          {tab === "Versions" && <VersionsTab project={project} />}
          {tab === "Chat" && <ChatTab project={project} />}
          {tab === "Trace" && <TraceTab project={project} />}
          {tab === "Migrate" && <MigrateTab project={project} />}
          {tab === "Export" && <ExportTab project={project} />}
        </div>
      )}
    </div>
  );
}

/* -------- existing tabs (kept, lightly restyled) -------- */

function OverviewTab({ project }: { project: Project }) {
  const spec = project.specification;
  if (!spec?.app_type) return <EmptyState text="Specification not available yet." />;
  return (
    <div>
      <Section title="Summary"><p className="text-slate-400 text-sm leading-relaxed">{spec.summary}</p></Section>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Section title={`User Roles (${spec.users.length})`}>
          <div className="flex flex-wrap gap-2">{spec.users.map((u) => <Badge key={u} color="bg-brand-500/15 text-brand-400">{u}</Badge>)}</div>
        </Section>
        <Section title={`Entities (${spec.entities.length})`}>
          <div className="flex flex-wrap gap-2">{spec.entities.map((e) => <Badge key={e.name} color="bg-emerald-500/15 text-emerald-400">{e.name}</Badge>)}</div>
        </Section>
      </div>
      <Section title={`Features (${spec.features.length})`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {spec.features.map((f) => <div key={f} className="bg-surface-850/60 border border-surface-800 rounded-lg px-3 py-2 text-sm text-slate-300">{f}</div>)}
        </div>
      </Section>
      <Section title="Security Design">
        <div className="bg-surface-850/60 border border-surface-800 rounded-lg p-4 text-sm space-y-1.5">
          <div><span className="text-slate-500">Authentication:</span> <span className="text-slate-300">{spec.security.authentication}</span></div>
          <div><span className="text-slate-500">Authorization:</span> <span className="text-slate-300">{spec.security.authorization}</span></div>
        </div>
      </Section>
      {project.modifications.length > 0 && (
        <Section title={`Modification History (${project.modifications.length})`}>
          <div className="space-y-2">
            {project.modifications.map((m, i) => (
              <div key={i} className="bg-surface-850/60 border border-surface-800 rounded-lg p-3 text-sm">
                <span className="text-purple-400 font-medium">“{m.instruction}”</span>
                <span className="text-slate-500 ml-2 text-xs">intent: {m.analysis.intent}
                  {m.analysis.new_entities.length > 0 && ` · added: ${m.analysis.new_entities.join(", ")}`}
                  {m.analysis.removed_entities.length > 0 && ` · removed: ${m.analysis.removed_entities.join(", ")}`}
                </span>
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}

function ArchitectureTab({ project }: { project: Project }) {
  const arch = project.architecture;
  if (!arch?.style) return <EmptyState text="Architecture not designed yet." />;
  return (
    <div>
      <Section title={`Style: ${arch.style}`}><p className="text-slate-400 text-sm leading-relaxed">{arch.rationale}</p></Section>
      <Section title="System Diagram"><MermaidDiagram chart={arch.diagram} /></Section>
      <Section title="Multi-Agent Development Pipeline"><MermaidDiagram chart={arch.pipeline_diagram ?? ""} /></Section>
      <Section title="Layers">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm"><thead><tr className="text-left text-slate-500 border-b border-surface-800">
            <th className="py-2 pr-4 font-medium">Layer</th><th className="py-2 pr-4 font-medium">Technology</th><th className="py-2 font-medium">Responsibility</th>
          </tr></thead><tbody>
            {arch.layers.map((l) => (
              <tr key={l.name} className="border-b border-surface-800/50">
                <td className="py-2 pr-4 text-slate-200 font-medium">{l.name}</td>
                <td className="py-2 pr-4 text-brand-400 font-mono text-xs">{l.technology}</td>
                <td className="py-2 text-slate-400">{l.responsibility}</td>
              </tr>
            ))}
          </tbody></table>
        </div>
      </Section>
    </div>
  );
}

function DatabaseTab({ project }: { project: Project }) {
  const schema = project.database_schema;
  if (!schema?.entities) return <EmptyState text="Database schema not designed yet." />;
  return (
    <div>
      <Section title="ER Diagram"><MermaidDiagram chart={schema.er_diagram} /></Section>
      <Section title={`Tables (${schema.entities.length})`}>
        <div className="space-y-4">
          {schema.entities.map((ent) => (
            <div key={ent.name} className="bg-surface-850/60 border border-surface-800 rounded-lg overflow-hidden">
              <div className="px-4 py-2 bg-surface-800/50 flex items-center gap-3">
                <span className="font-semibold text-slate-200 text-sm">{ent.name}</span>
                <span className="text-xs text-slate-500 font-mono">{ent.table}</span>
              </div>
              <table className="min-w-full text-xs"><tbody>
                {ent.fields.map((f) => (
                  <tr key={f.name} className="border-t border-surface-800/50">
                    <td className="px-4 py-1.5 font-mono text-slate-300">{f.name}</td>
                    <td className="px-4 py-1.5 font-mono text-brand-400">{f.type}</td>
                    <td className="px-4 py-1.5 text-slate-500">
                      {f.primary_key && <Badge color="bg-amber-500/15 text-amber-400">PK</Badge>}
                      {f.type === "fk" && <Badge color="bg-purple-500/15 text-purple-400">FK→{f.ref}</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody></table>
            </div>
          ))}
        </div>
      </Section>
      <Section title="SQL DDL"><pre className="code max-h-96 overflow-y-auto">{schema.sql}</pre></Section>
    </div>
  );
}

function ApiTab({ project }: { project: Project }) {
  const contract = project.api_contract;
  if (!contract?.endpoints) return <EmptyState text="API contract not designed yet." />;
  const byResource = new Map<string, typeof contract.endpoints>();
  for (const ep of contract.endpoints) byResource.set(ep.resource, [...(byResource.get(ep.resource) ?? []), ep]);
  return (
    <div>
      <Section title={`REST Endpoints (${contract.endpoints.length})`}>
        <div className="space-y-4">
          {[...byResource.entries()].map(([resource, eps]) => (
            <div key={resource}>
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">{resource}</h4>
              <div className="space-y-1">
                {eps.map((ep, i) => (
                  <div key={i} className="flex items-center gap-3 bg-surface-850/60 border border-surface-800 rounded-lg px-3 py-2">
                    <Badge color={METHOD_COLORS[ep.method] ?? "bg-slate-500/15 text-slate-400"}>{ep.method}</Badge>
                    <code className="text-sm text-slate-200 font-mono">{ep.path}</code>
                    <span className="text-xs text-slate-500 ml-auto hidden sm:block">{ep.summary}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}

function UiUxTab({ project }: { project: Project }) {
  const design = project.ui_design;
  if (!design?.pages) return <EmptyState text="UI design not available yet." />;
  return (
    <Section title={`Pages (${design.pages.length})`}>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {design.pages.map((p) => (
          <div key={p.name} className="bg-surface-850/60 border border-surface-800 rounded-lg p-4">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-200 text-sm">{p.name}</span>
              <Badge color={p.public ? "bg-emerald-500/15 text-emerald-400" : "bg-amber-500/15 text-amber-400"}>{p.public ? "public" : "protected"}</Badge>
            </div>
            <code className="text-xs text-brand-400 block mt-1">{p.path}</code>
            <p className="text-xs text-slate-500 mt-2">{p.description}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

function FilesTab({ project }: { project: Project }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [content, setContent] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const open = async (path: string) => {
    setSelected(path); setLoading(true);
    try { const resp = await api.fileContent(project.id, path); setContent(resp.content); }
    catch (err) { setContent(`Error: ${err instanceof Error ? err.message : "failed to load"}`); }
    finally { setLoading(false); }
  };
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="bg-surface-850/60 border border-surface-800 rounded-lg p-2 max-h-[32rem] overflow-y-auto">
        {project.file_structure.map((path) => (
          <button key={path} onClick={() => open(path)}
            className={`block w-full text-left text-xs font-mono px-2.5 py-1.5 rounded truncate transition ${selected === path ? "bg-brand-600/20 text-brand-300" : "text-slate-400 hover:bg-surface-800"}`}>{path}</button>
        ))}
      </div>
      <div className="lg:col-span-2">
        {selected ? (<div><div className="text-xs text-slate-500 font-mono mb-2">{selected}</div>{loading ? <div className="text-slate-500 text-sm">Loading…</div> : <pre className="code max-h-[30rem] overflow-auto">{content}</pre>}</div>)
          : <EmptyState text="Select a file to view its generated content." />}
      </div>
    </div>
  );
}

function TestsTab({ project }: { project: Project }) {
  const tests = project.tests; const validation = project.validation;
  if (!tests?.files) return <EmptyState text="Tests not generated yet." />;
  const result = tests.result ?? {};
  const stages = validation?.history?.[validation.history.length - 1]?.report?.stages ?? {};
  return (
    <div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <StatCard label="Test Files" value={String(tests.files.length)} />
        <StatCard label="Passed" value={String(result.passed ?? 0)} accent="text-emerald-400" />
        <StatCard label="Failed" value={String(result.failed ?? 0)} accent="text-red-400" />
        <StatCard label="Debug Iterations" value={String(validation?.iterations ?? 0)} />
      </div>
      <Section title="Validation Pipeline">
        <div className="space-y-1.5">
          {Object.entries(stages).map(([stage, s]) => (
            <div key={stage} className="flex items-center gap-3 bg-surface-850/60 border border-surface-800 rounded-lg px-3 py-2 text-sm">
              <span>{s.status === "passed" ? "✅" : s.status === "failed" ? "❌" : "⏭️"}</span>
              <span className="text-slate-200 font-medium capitalize">{stage.replace("_", " ")}</span>
              <span className="text-slate-500 text-xs ml-auto">{s.detail}</span>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}

function SecurityTab({ project }: { project: Project }) {
  const sec = project.security;
  if (!sec?.score && sec?.score !== 0) return <EmptyState text="Security analysis not run yet." />;
  const color = sec.score >= 90 ? "text-emerald-400" : sec.score >= 75 ? "text-amber-400" : "text-red-400";
  return (
    <div>
      <div className="flex items-center gap-6 mb-6">
        <div className={`text-5xl font-bold ${color}`}>{sec.score}<span className="text-lg text-slate-500">/100</span></div>
        <div><Badge color="bg-brand-500/15 text-brand-400">Grade {sec.grade}</Badge>
          <p className="text-sm text-slate-400 mt-2">{sec.summary}</p></div>
      </div>
      {sec.findings.length > 0 && (
        <Section title={`Findings (${sec.findings.length})`}>
          <div className="space-y-2">{sec.findings.map((f, i) => (
            <div key={i} className="bg-surface-850/60 border border-surface-800 rounded-lg p-3">
              <Badge color={f.severity === "critical" ? "bg-red-500/15 text-red-400" : "bg-amber-500/15 text-amber-400"}>{f.severity}</Badge>
              <span className="text-sm text-slate-200 font-medium ml-2">{f.category.replace(/_/g, " ")}</span>
              <p className="text-xs text-slate-400 mt-1.5">{f.detail}</p>
              <p className="text-xs text-emerald-400 mt-1">💡 {f.fix}</p>
            </div>
          ))}</div>
        </Section>
      )}
    </div>
  );
}

function DocsTab({ project }: { project: Project }) {
  const docs = project.documentation;
  const [selected, setSelected] = useState<string>(Object.keys(docs || {})[0] ?? "");
  if (!docs || Object.keys(docs).length === 0) return <EmptyState text="Documentation not generated yet." />;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
      <div className="space-y-1">{Object.keys(docs).map((name) => (
        <button key={name} onClick={() => setSelected(name)}
          className={`block w-full text-left text-xs font-mono px-3 py-2 rounded-lg transition ${selected === name ? "bg-brand-600/20 text-brand-300" : "text-slate-400 hover:bg-surface-800"}`}>{name}</button>
      ))}</div>
      <div className="lg:col-span-3"><pre className="code max-h-[34rem] overflow-auto whitespace-pre-wrap">{docs[selected]}</pre></div>
    </div>
  );
}

function DeployTab({ project }: { project: Project }) {
  const deploy = project.deployment;
  if (!deploy?.files) return <EmptyState text="Deployment config not generated yet." />;
  return (
    <div>
      <Section title="Deployment Targets"><div className="flex flex-wrap gap-2">{deploy.targets.map((t) => <Badge key={t} color="bg-emerald-500/15 text-emerald-400">{t}</Badge>)}</div></Section>
      <Section title="Generated Configuration Files"><div className="space-y-1">{deploy.files.map((f) => <code key={f} className="block text-xs font-mono text-slate-400">{f}</code>)}</div></Section>
      <Section title="Quick Start"><pre className="code">{`docker compose up --build\n# API → http://localhost:8000/docs\n# Frontend → http://localhost:5173`}</pre></Section>
    </div>
  );
}

/* -------- NEW extreme-level tabs -------- */

function QualityTab({ project }: { project: Project }) {
  const [report, setReport] = useState<QualityReport | null>(project.quality as QualityReport || null);
  const [loading, setLoading] = useState(false);
  const run = async () => { setLoading(true); try { setReport(await api.quality(project.id)); } finally { setLoading(false); } };
  useEffect(() => { if (!report) run(); }, []);
  if (!report) return <EmptyState text={loading ? "Running quality gates…" : "No quality report yet."} />;
  const color = report.score >= 90 ? "text-emerald-400" : report.score >= 75 ? "text-amber-400" : "text-red-400";
  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-6">
          <div className={`text-5xl font-bold ${color}`}>{report.score}<span className="text-lg text-slate-500">/100</span></div>
          <div><Badge color="bg-brand-500/15 text-brand-400">Grade {report.grade}</Badge>
            <p className="text-sm text-slate-400 mt-2">{report.summary}</p></div>
        </div>
        <button onClick={run} disabled={loading} className="btn-glow text-sm">{loading ? "Running…" : "↻ Re-run gates"}</button>
      </div>
      <Section title={`Checks (${report.checks.length})`}>
        <div className="space-y-2">{report.checks.map((c, i) => (
          <div key={i} className="flex items-center gap-3 bg-surface-850/60 border border-surface-800 rounded-lg px-3 py-2 text-sm">
            <span>{c.passed ? "✅" : "⚠️"}</span>
            <span className="text-slate-200 font-medium">{c.name}</span>
            <span className="text-slate-500 text-xs ml-auto">{c.detail}</span>
          </div>
        ))}</div>
      </Section>
    </div>
  );
}

function VersionsTab({ project }: { project: Project }) {
  const [versions, setVersions] = useState<VersionMeta[]>([]);
  const [diff, setDiff] = useState<VersionDiff | null>(null);
  const [a, setA] = useState("current");
  const [b, setB] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () => api.listVersions(project.id).then(setVersions).catch(() => undefined);
  useEffect(() => { load(); }, [project.id]);
  const snapshot = async () => { setBusy(true); try { await api.createVersion(project.id); load(); } finally { setBusy(false); } };
  const doDiff = async () => { if (!b) return; setBusy(true); try { setDiff(await api.diffVersions(project.id, a, b)); } finally { setBusy(false); } };
  const rollback = async (vid: string) => { if (!confirm(`Rollback to ${vid}? Current state will be snapshotted first.`)) return; setBusy(true); try { await api.rollbackVersion(project.id, vid); window.location.reload(); } finally { setBusy(false); } };
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-slate-400">Time-travel: snapshot, compare, and rollback generated states.</p>
        <button onClick={snapshot} disabled={busy} className="btn-glow text-sm">📸 Snapshot now</button>
      </div>
      <div className="flex gap-2 items-end mb-4 flex-wrap">
        <label className="text-xs text-slate-400">From<select className="ml-2 px-2 py-1.5 text-sm" value={a} onChange={(e) => setA(e.target.value)}>
          <option value="current">current</option>{versions.map(v => <option key={v.id} value={v.id}>{v.id}</option>)}
        </select></label>
        <label className="text-xs text-slate-400">To<select className="ml-2 px-2 py-1.5 text-sm" value={b} onChange={(e) => setB(e.target.value)}>
          <option value="">select…</option><option value="current">current</option>{versions.map(v => <option key={v.id} value={v.id}>{v.id}</option>)}
        </select></label>
        <button onClick={doDiff} disabled={!b || busy} className="bg-surface-800 text-slate-200 text-sm px-3 py-1.5 rounded-lg">Compare</button>
      </div>
      {diff && (
        <Section title={`Diff: ${diff.a} → ${diff.b} (${diff.changed} changed)`}>
          <div className="space-y-3 max-h-[24rem] overflow-auto">
            {diff.changes.length === 0 && <p className="text-slate-500 text-sm">No differences.</p>}
            {diff.changes.map((c, i) => (
              <div key={i} className="bg-surface-850/60 border border-surface-800 rounded-lg p-3">
                <div className="flex items-center gap-2 mb-2">
                  <Badge color={c.status === "added" ? "bg-emerald-500/15 text-emerald-400" : c.status === "removed" ? "bg-red-500/15 text-red-400" : "bg-amber-500/15 text-amber-400"}>{c.status}</Badge>
                  <code className="text-xs text-slate-300">{c.path}</code>
                </div>
                {c.diff && <pre className="code text-xs max-h-48 overflow-auto">{c.diff}</pre>}
              </div>
            ))}
          </div>
        </Section>
      )}
      <Section title={`Snapshots (${versions.length})`}>
        {versions.length === 0 ? <p className="text-slate-500 text-sm">No snapshots yet — one is created automatically after each generation/modification.</p> : (
          <div className="space-y-2">
            {versions.map((v) => (
              <div key={v.id} className="flex items-center justify-between bg-surface-850/60 border border-surface-800 rounded-lg px-3 py-2">
                <div>
                  <code className="text-brand-400 text-xs">{v.id}</code>
                  <span className="text-slate-400 text-xs ml-3">{v.reason}</span>
                  <span className="text-slate-600 text-xs ml-3">{new Date(v.created_at * 1000).toLocaleString()}</span>
                </div>
                <button onClick={() => rollback(v.id)} disabled={busy} className="text-xs text-amber-400 hover:text-amber-300">↩ Rollback</button>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}

function ChatTab({ project }: { project: Project }) {
  const [messages, setMessages] = useState<{ role: "user" | "assistant"; text: string }[]>([
    { role: "assistant", text: `Ask me anything about **${project.name}** — spec, API endpoints, database schema, tests, security, deployment, or where something lives in the code.` }
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    const msg = input.trim(); if (!msg || busy) return;
    setMessages((m) => [...m, { role: "user", text: msg }]); setInput(""); setBusy(true);
    try {
      const res: ChatResponse = await api.chat(project.id, msg);
      setMessages((m) => [...m, { role: "assistant", text: res.answer + (res.citations?.length ? `\n\n_Sources: ${res.citations.slice(0,3).map(c=>c.source).join(", ")}_` : "") }]);
    } catch (e) { setMessages((m) => [...m, { role: "assistant", text: `Error: ${e instanceof Error ? e.message : "failed"}` }]); }
    finally { setBusy(false); }
  };
  return (
    <div>
      <p className="text-sm text-slate-400 mb-3">Project Chat — offline RAG over spec, schema, API, code, tests, security & docs. No external API required.</p>
      <div className="bg-surface-850/40 border border-surface-800 rounded-xl p-4 h-[28rem] overflow-y-auto space-y-3 mb-3">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] rounded-xl px-4 py-2.5 text-sm whitespace-pre-wrap ${m.role === "user" ? "bg-brand-600/30 text-slate-100" : "bg-surface-800 text-slate-300"}`}>{m.text}</div>
          </div>
        ))}
        {busy && <div className="text-slate-500 text-sm">Thinking…</div>}
      </div>
      <div className="flex gap-2">
        <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()}
          placeholder="e.g. Why might login return 401? Which table stores orders?" className="flex-1 rounded-lg px-4 py-2.5 text-sm" />
        <button onClick={send} disabled={busy || !input.trim()} className="btn-glow px-5">Send</button>
      </div>
    </div>
  );
}

function TraceTab({ project }: { project: Project }) {
  const [trace, setTrace] = useState<TraceReport | null>(project.observability as TraceReport || null);
  const [loading, setLoading] = useState(false);
  const run = async () => { setLoading(true); try { setTrace(await api.trace(project.id)); } finally { setLoading(false); } };
  useEffect(() => { if (!trace) run(); }, []);
  if (!trace) return <EmptyState text={loading ? "Building trace…" : "No trace yet."} />;
  const maxDur = Math.max(0.1, ...trace.spans.map(s => s.duration_s || 0));
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div className="flex gap-4 text-sm text-slate-400">
          <span>{trace.agent_count} agents</span><span>{trace.event_count} events</span>
          <span>~{trace.est_tokens} est. tokens</span><span>${trace.est_cost_usd.toFixed(2)} cost ({trace.mode})</span>
        </div>
        <button onClick={run} disabled={loading} className="text-sm px-3 py-1.5 rounded-lg border border-surface-700 text-slate-300">↻ Refresh</button>
      </div>
      <p className="text-xs text-slate-500 mb-4">{trace.note}</p>
      <Section title="Agent timing waterfall">
        <div className="space-y-2">
          {trace.spans.map((s, i) => (
            <div key={i} className="flex items-center gap-3 text-sm">
              <div className="w-48 truncate text-slate-300">{s.agent}</div>
              <div className="flex-1 h-5 bg-surface-800 rounded overflow-hidden">
                <div className={`h-full rounded ${s.errors ? "bg-red-500/60" : "bg-brand-500/60"}`}
                  style={{ width: `${Math.max(4, ((s.duration_s || 0) / maxDur) * 100)}%` }} />
              </div>
              <div className="w-24 text-right text-xs text-slate-500">{s.duration_s != null ? `${s.duration_s}s` : "—"} · {s.events} ev</div>
            </div>
          ))}
          {trace.spans.length === 0 && <p className="text-slate-500 text-sm">No agent spans recorded yet (run a generation to populate).</p>}
        </div>
      </Section>
    </div>
  );
}

function MigrateTab({ project }: { project: Project }) {
  const [instruction, setInstruction] = useState("");
  const [result, setResult] = useState<MigrationResult | null>(project.migrations?.[project.migrations.length - 1] || null);
  const [busy, setBusy] = useState(false);
  const run = async () => { if (!instruction.trim()) return; setBusy(true); try { setResult(await api.migrate(project.id, instruction.trim())); } finally { setBusy(false); } };
  return (
    <div>
      <p className="text-sm text-slate-400 mb-3">Natural-language migrations — describe a schema change, get migration SQL and an action plan. Then use ✨ Apply to regenerate code end-to-end.</p>
      <div className="flex gap-2 mb-4">
        <input value={instruction} onChange={(e) => setInstruction(e.target.value)} onKeyDown={(e) => e.key === "Enter" && run()}
          placeholder='e.g. "rename price to unit_price in Product" or "add column discount to orders"' className="flex-1 rounded-lg px-4 py-2.5 text-sm" />
        <button onClick={run} disabled={busy || !instruction.trim()} className="btn-glow px-5">{busy ? "Analyzing…" : "Generate SQL"}</button>
      </div>
      {result && (
        <div className="space-y-4">
          <Section title={`Actions (${result.actions.length}) — ${result.safe ? "safe" : "review carefully"}`}>
            <div className="space-y-1">{result.actions.map((a, i) => (
              <div key={i} className="text-sm text-slate-300"><Badge color="bg-brand-500/15 text-brand-400">{a.type}</Badge> <span className="ml-2 font-mono text-xs text-slate-400">{JSON.stringify(a)}</span></div>
            ))}</div>
          </Section>
          <Section title="Migration SQL"><pre className="code">{result.sql}</pre></Section>
          <p className="text-xs text-slate-500">{result.note}</p>
        </div>
      )}
    </div>
  );
}

function ExportTab({ project }: { project: Project }) {
  const [result, setResult] = useState<ExportResult | null>((project.export_info as ExportResult) || null);
  const [busy, setBusy] = useState(false);
  const [plugins, setPlugins] = useState<PluginInfo[]>([]);
  const [evalRes, setEvalRes] = useState<EvalResult | null>(null);
  const [deploy, setDeploy] = useState<any>(null);
  useEffect(() => { api.plugins().then(setPlugins).catch(() => undefined); api.deployGuide(project.id).then(setDeploy).catch(() => undefined); }, [project.id]);
  const doExport = async (tryGithub: boolean) => {
    setBusy(true);
    try { setResult(await api.exportProject(project.id, { create_bundle: true, try_github: tryGithub })); }
    finally { setBusy(false); }
  };
  const runEval = async () => { setBusy(true); try { setEvalRes(await api.eval()); } finally { setBusy(false); } };
  return (
    <div className="space-y-8">
      <Section title="Git / GitHub Export">
        <p className="text-sm text-slate-400 mb-3">Create a local git repo in the generated project and produce a portable <code>.bundle</code>. Optionally push via GitHub CLI if installed &amp; authenticated (free).</p>
        <div className="flex gap-2 mb-3">
          <button onClick={() => doExport(false)} disabled={busy} className="btn-glow text-sm">📦 Create git bundle</button>
          <button onClick={() => doExport(true)} disabled={busy} className="bg-surface-800 text-slate-200 text-sm px-4 py-2 rounded-lg border border-surface-700">Push via gh (if available)</button>
          {result?.bundle && <a href={api.bundleUrl(project.id)} className="bg-emerald-600 text-white text-sm px-4 py-2 rounded-lg">⬇ Download bundle</a>}
        </div>
        {result && (
          <div className="space-y-1">{result.steps.map((s, i) => (
            <div key={i} className="text-xs font-mono text-slate-400"><span className={s.code === 0 ? "text-emerald-400" : "text-amber-400"}>{s.code === 0 ? "✓" : "!"}</span> {s.step}: {s.out.slice(0,160)}</div>
          ))}</div>
        )}
      </Section>

      <Section title="Deploy automation (guided, free tiers)">
        {deploy ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {deploy.targets.map((t: any) => (
              <div key={t.name} className="bg-surface-850/60 border border-surface-800 rounded-lg p-4">
                <div className="font-medium text-slate-200 text-sm mb-2">{t.name}</div>
                <ol className="list-decimal ml-4 text-xs text-slate-400 space-y-1">{t.steps.map((s: string, i: number) => <li key={i}>{s}</li>)}</ol>
                {t.note && <p className="text-xs text-amber-400 mt-2">{t.note}</p>}
              </div>
            ))}
          </div>
        ) : <p className="text-slate-500 text-sm">Loading deploy guide…</p>}
      </Section>

      <Section title="Plugin / Agent SDK">
        <p className="text-sm text-slate-400 mb-2">Extend the pipeline by dropping <code>.py</code> plugins into the <code>plugins/</code> folder (contract: AGENT_NAME, STAGE, run(ctx)).</p>
        {plugins.length === 0 ? <p className="text-slate-500 text-sm">No plugins found. A README with the contract was created in <code>plugins/</code>.</p> : (
          <div className="flex flex-wrap gap-2">{plugins.map(p => <Badge key={p.name} color="bg-purple-500/15 text-purple-400">{p.name}</Badge>)}</div>
        )}
      </Section>

      <Section title="Evaluation Harness">
        <p className="text-sm text-slate-400 mb-3">Score generated projects against quality checks (spec, API, DB, frontend, backend, tests, validation, security).</p>
        <button onClick={runEval} disabled={busy} className="bg-surface-800 text-slate-200 text-sm px-4 py-2 rounded-lg border border-surface-700 mb-3">Run evaluation</button>
        {evalRes && (
          <div>
            <div className="text-sm text-slate-300 mb-2">{evalRes.summary}</div>
            <div className="space-y-1">{evalRes.results.map(r => (
              <div key={r.project_id} className="flex items-center gap-3 text-sm bg-surface-850/60 border border-surface-800 rounded-lg px-3 py-2">
                <span className="text-slate-200">{r.name}</span>
                <span className="text-slate-500 text-xs">{r.project_id}</span>
                <span className="ml-auto font-semibold text-brand-400">{r.score}/100</span>
                <span className="text-xs text-slate-500">{r.passed}/{r.total} checks</span>
              </div>
            ))}</div>
          </div>
        )}
      </Section>
    </div>
  );
}
