import { useCallback, useEffect, useRef, useState } from "react";
import { api, subscribeEvents } from "./api";
import NewProject from "./components/NewProject";
import PipelineConsole from "./components/PipelineConsole";
import ProjectView from "./components/ProjectView";
import type { PipelineEvent, PreviewInfo, Project, ProjectSummary, ServerConfig } from "./types";

export default function App() {
  const [config, setConfig] = useState<ServerConfig | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [events, setEvents] = useState<PipelineEvent[]>([]);
  const [preview, setPreview] = useState<PreviewInfo | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "updated" | "name" | "status">("newest");
  const [statusFilter, setStatusFilter] = useState<"all" | "generated" | "generating" | "failed" | "archived">("all");
  const [tagFilter, setTagFilter] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [stats, setStats] = useState<any>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ------------------------------------------------------------ data loading
  const refreshProjects = useCallback(async () => {
    try {
      const list = await api.listProjects();
      setProjects(list);
      api.stats().then(setStats).catch(() => null);
    } catch {
      /* backend not ready */
    }
  }, []);

  useEffect(() => {
    api.config().then(setConfig).catch(() => setConfig(null));
    refreshProjects();
    api.stats().then(setStats).catch(() => null);
  }, [refreshProjects]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); searchRef.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const loadProject = useCallback(async (id: string) => {
    try {
      const p = await api.getProject(id);
      setProject(p);
      return p;
    } catch {
      return null;
    }
  }, []);

  // Poll while the pipeline is running so artifact tabs fill in live.
  useEffect(() => {
    if (pollRef.current) clearInterval(pollRef.current);
    if (!selectedId) return;
    pollRef.current = setInterval(async () => {
      const p = await loadProject(selectedId);
      if (p && (p.status === "generated" || p.status === "failed")) {
        refreshProjects();
      }
    }, 2500);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [selectedId, loadProject, refreshProjects]);

  // Live agent events over WebSocket.
  useEffect(() => {
    if (!selectedId) return;
    setEvents([]);
    const unsubscribe = subscribeEvents(
      selectedId,
      (ev) => {
        setEvents((prev) => [...prev.slice(-400), ev]);
        if (ev.agent === "Project Manager Agent" && ev.status === "finished") {
          loadProject(selectedId);
          refreshProjects();
          setBusy(false);
        }
      },
    );
    return unsubscribe;
  }, [selectedId, loadProject, refreshProjects]);

  // -------------------------------------------------------------- selections
  const select = async (id: string | null) => {
    setSelectedId(id);
    setPreview(null);
    setError("");
    if (id) {
      await loadProject(id);
      api.previewStatus(id).then(setPreview).catch(() => setPreview(null));
    } else {
      setProject(null);
    }
  };

  // ---------------------------------------------------------------- actions
  const create = async (requirement: string, name: string) => {
    setCreating(true);
    setError("");
    try {
      const resp = await api.createProject(requirement, name || undefined);
      await refreshProjects();
      await select(resp.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create project");
    } finally {
      setCreating(false);
    }
  };

  const modify = async (instruction: string) => {
    if (!selectedId) return;
    setBusy(true);
    try {
      await api.modifyProject(selectedId, instruction);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Modification failed");
      setBusy(false);
    }
  };

  const startPreview = async () => {
    if (!selectedId) return;
    try {
      setPreview(await api.startPreview(selectedId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Preview failed");
    }
  };

  const stopPreview = async () => {
    if (!selectedId) return;
    await api.stopPreview(selectedId).catch(() => undefined);
    setPreview(null);
  };

  const remove = async (id: string) => {
    if (!window.confirm("Delete this project and its generated code?")) return;
    await api.deleteProject(id).catch(() => undefined);
    if (selectedId === id) select(null);
    refreshProjects();
  };

  const rename = async (id: string, current: string) => {
    const name = window.prompt("Rename project", current);
    if (!name || !name.trim() || name.trim() === current) return;
    try {
      await api.renameProject(id, name.trim());
      await refreshProjects();
      if (selectedId === id) await loadProject(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rename failed");
    }
  };

  const duplicate = async (id: string) => {
    try {
      const d = await api.duplicateProject(id);
      await refreshProjects();
      await select(d.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Duplicate failed");
    }
  };

  const patchProject = async (id: string, data: any) => {
    try { await api.updateProject(id, data); await refreshProjects(); if (selectedId === id) await loadProject(id); }
    catch (err) { setError(err instanceof Error ? err.message : "Update failed"); }
  };
  const togglePin = (p: ProjectSummary) => patchProject(p.id, { pinned: !p.pinned });
  const toggleArchive = (p: ProjectSummary) => patchProject(p.id, { archived: !p.archived });
  const editTags = async (p: ProjectSummary) => {
    const val = window.prompt("Tags (comma-separated)", (p.tags || []).join(", "));
    if (val === null) return;
    const tags = val.split(",").map(s => s.trim()).filter(Boolean);
    await patchProject(p.id, { tags });
  };
  const editNotes = async (p: ProjectSummary) => {
    const val = window.prompt("Project notes", p.notes || "");
    if (val === null) return;
    await patchProject(p.id, { notes: val });
  };
  const copyText = async (label: string, value: string) => {
    try { await navigator.clipboard.writeText(value); setError(""); } catch { window.prompt(label, value); }
  };
  const bulkDelete = async () => {
    const ids = Object.keys(selectedIds).filter(id => selectedIds[id]);
    if (ids.length === 0) return;
    if (!window.confirm(`Delete ${ids.length} selected project(s)?`)) return;
    try { await api.bulkDelete(ids); setSelectedIds({}); if (selectedId && ids.includes(selectedId)) select(null); await refreshProjects(); }
    catch (err) { setError(err instanceof Error ? err.message : "Bulk delete failed"); }
  };
  const exportMetadata = async (id: string) => {
    try {
      const m = await api.metadata(id);
      const blob = new Blob([JSON.stringify(m, null, 2)], { type: "application/json" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${id}-metadata.json`; a.click(); URL.revokeObjectURL(a.href);
    } catch (err) { setError(err instanceof Error ? err.message : "Export failed"); }
  };

  // ------------------------------------------------------------------ render
  return (
    <div className="min-h-screen flex flex-col">
      {/* top bar */}
      <header className="border-b border-gold-500/10 bg-navy-900/70 backdrop-blur-xl sticky top-0 z-20">
        <div className="max-w-[1600px] mx-auto px-5 h-14 flex items-center gap-3">
          <button onClick={() => select(null)} className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-base shadow-lg"
                  style={{ background: "linear-gradient(135deg,#4f46e5,#7c3aed)" }}>
              ⚡
            </span>
            <span className="font-bold text-lg gradient-text">QuantBuild</span>
          </button>
          <span className="text-xs text-white/80 hidden sm:block">
            AI-Powered Full-Stack Architecture Designer &amp; App Builder
          </span>
          <div className="ml-auto flex items-center gap-3">
            {config ? (
              <span
                className={`text-xs px-2.5 py-1 rounded-full font-mono ${
                  config.llm_online
                    ? "bg-gold-500/15 text-gold-400"
                    : "bg-gold-500/15 text-gold-400"
                }`}
                title={`Engine: ${config.llm_model} · provider: ${config.llm_provider}`}
              >
                {config.llm_online
                  ? `● Online · ${config.llm_provider} AI`
                  : "● Online · Heuristic AI (ready)"}
              </span>
            ) : (
              <span className="text-xs px-2.5 py-1 rounded-full font-mono bg-slate-500/15 text-white">
                ● Connecting…
              </span>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1 max-w-[1600px] mx-auto w-full px-5 py-6 flex gap-6">
        {/* sidebar */}
        <aside className="w-72 shrink-0 hidden md:block">
          <button onClick={() => select(null)} className="btn-glow w-full mb-3">+ New Application</button>

          <div className="flex items-center justify-between mb-2">
            <div className="text-xs text-slate-300 uppercase tracking-wide">Projects ({projects.length})</div>
            <div className="flex gap-2">
              <button onClick={refreshProjects} className="text-xs text-slate-300 hover:text-white" title="Refresh">↻</button>
              <button onClick={bulkDelete} className="text-xs text-red-400 hover:text-red-300" title="Delete selected">🗑</button>
            </div>
          </div>

          <div className="flex gap-2 mb-2">
            <input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search (Ctrl+K)..." className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-navy-850/70 border border-gold-500/10 text-sm text-white placeholder:text-slate-300 outline-none focus:border-gold-400/60" />
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as any)} className="px-2 py-2 rounded-lg bg-navy-850/70 border border-gold-500/10 text-xs text-white/80">
              <option value="newest">Newest</option>
              <option value="updated">Updated</option>
              <option value="name">Name</option>
              <option value="status">Status</option>
            </select>
          </div>

          <div className="flex flex-wrap gap-1 mb-2">
            {(["all","generated","generating","failed","archived"] as const).map(f => (
              <button key={f} onClick={() => setStatusFilter(f)} className={`text-[10px] px-2 py-1 rounded-full border ${statusFilter===f?"bg-red-600/20 border-red-500/50 text-gold-300":"bg-navy-850/50 border-gold-500/10 text-slate-300 hover:text-white"}`}>{f}</button>
            ))}
          </div>
          <div className="flex gap-2 mb-3">
            <input value={tagFilter} onChange={(e)=>setTagFilter(e.target.value)} placeholder="Filter tag..." className="flex-1 px-2 py-1.5 rounded-lg bg-navy-850/70 border border-gold-500/10 text-xs text-white" />
            <label className="text-[11px] text-slate-300 flex items-center gap-1"><input type="checkbox" checked={showArchived} onChange={e=>setShowArchived(e.target.checked)} /> Archived</label>
          </div>

          <div className="space-y-1.5 max-h-[calc(100vh-320px)] overflow-auto pr-1">
            {(() => {
              const q = query.trim().toLowerCase();
              const tf = tagFilter.trim().toLowerCase();
              const filtered = projects.filter((p) => {
                if (!showArchived && p.archived && statusFilter !== "archived") return false;
                if (statusFilter === "archived" && !p.archived) return false;
                if (statusFilter === "generated" && p.status !== "generated") return false;
                if (statusFilter === "failed" && p.status !== "failed") return false;
                if (statusFilter === "generating" && !["generating","modifying","created"].includes(p.status)) return false;
                if (tf && !(p.tags||[]).some(t => t.toLowerCase().includes(tf))) return false;
                if (q && ![p.name,p.app_type,p.status,p.id,p.requirement||"",...(p.tags||[]),p.notes||""].join(" ").toLowerCase().includes(q)) return false;
                return true;
              });
              const sorted = [...filtered].sort((a,b) => {
                if (sortBy === "name") return a.name.localeCompare(b.name);
                if (sortBy === "status") return a.status.localeCompare(b.status);
                if (sortBy === "updated") return (b.updated_at||b.created_at||0)-(a.updated_at||a.created_at||0);
                return (b.created_at||0)-(a.created_at||0);
              });
              if (projects.length === 0) return <p className="text-xs text-slate-300 px-1">No projects yet — describe an app to begin.</p>;
              if (sorted.length === 0) return <p className="text-xs text-slate-300 px-1">No projects match filters.</p>;
              return sorted.map((p) => (
              <div key={p.id} className={`group rounded-xl border px-3 py-2.5 cursor-pointer transition glass-panel-hover ${selectedId===p.id?"border-red-500/50 bg-red-600/10":"border-gold-500/10 bg-navy-850/50 hover:border-red-500/30"}`} onClick={() => select(p.id)}>
                <div className="flex items-center gap-2">
                  <input type="checkbox" checked={!!selectedIds[p.id]} onClick={(e)=>e.stopPropagation()} onChange={(e)=>setSelectedIds(s=>({...s,[p.id]:e.target.checked}))} />
                  <span className="text-sm font-medium text-white truncate flex-1">{p.pinned ? "📌 " : ""}{p.name}</span>
                </div>
                <div className="text-xs text-slate-300 truncate mt-0.5">{p.app_type || "—"}</div>
                <div className="flex flex-wrap gap-1 mt-1">{(p.tags||[]).slice(0,3).map(tg => <span key={tg} className="text-[10px] px-1.5 py-0.5 rounded bg-navy-800 text-gold-300">{tg}</span>)}</div>
                <div className="flex items-center justify-between mt-1">
                  <span className={`text-xs ${p.status==="generated"?"text-gold-400":p.status==="failed"?"text-red-400":"text-red-400"}`}>{p.status}{p.archived?" · archived":""}</span>
                  <span className="text-[10px] text-slate-300">{new Date((p.updated_at||p.created_at||0)*1000).toLocaleDateString()}</span>
                </div>
                <div className="flex gap-1 mt-2 opacity-0 group-hover:opacity-100 transition flex-wrap">
                  <button onClick={(e)=>{e.stopPropagation();togglePin(p);}} className="text-[10px] px-1.5 py-0.5 rounded bg-navy-800 text-white/80" title="Pin/unpin">Pin</button>
                  <button onClick={(e)=>{e.stopPropagation();toggleArchive(p);}} className="text-[10px] px-1.5 py-0.5 rounded bg-navy-800 text-white/80" title="Archive">{p.archived?"Unarchive":"Archive"}</button>
                  <button onClick={(e)=>{e.stopPropagation();editTags(p);}} className="text-[10px] px-1.5 py-0.5 rounded bg-navy-800 text-white/80">Tags</button>
                  <button onClick={(e)=>{e.stopPropagation();editNotes(p);}} className="text-[10px] px-1.5 py-0.5 rounded bg-navy-800 text-white/80">Notes</button>
                  <button onClick={(e)=>{e.stopPropagation();duplicate(p.id);}} className="text-[10px] px-1.5 py-0.5 rounded bg-navy-800 text-white/80">Copy</button>
                  <button onClick={(e)=>{e.stopPropagation();rename(p.id,p.name);}} className="text-[10px] px-1.5 py-0.5 rounded bg-navy-800 text-white/80">Rename</button>
                  <button onClick={(e)=>{e.stopPropagation();copyText("Project ID", p.id);}} className="text-[10px] px-1.5 py-0.5 rounded bg-navy-800 text-white/80">ID</button>
                  <button onClick={(e)=>{e.stopPropagation();copyText("Preview URL", `${location.origin}/preview/${p.id}`);}} className="text-[10px] px-1.5 py-0.5 rounded bg-navy-800 text-white/80">Link</button>
                  <button onClick={(e)=>{e.stopPropagation();exportMetadata(p.id);}} className="text-[10px] px-1.5 py-0.5 rounded bg-navy-800 text-white/80">JSON</button>
                  <button onClick={(e)=>{e.stopPropagation();remove(p.id);}} className="text-[10px] px-1.5 py-0.5 rounded bg-red-900/40 text-red-300">Del</button>
                </div>
              </div>
              ));
            })()}
          </div>
        </aside>

        {/* main */}
        <main className="flex-1 min-w-0">
          {error && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm rounded-lg px-4 py-3 mb-4">
              {error}
              <button onClick={() => setError("")} className="ml-3 text-red-300">✕</button>
            </div>
          )}

                    {!selectedId ? (
            <div className="space-y-6">
              {/* COMMAND HERO + 10 TILES */}
              <div className="relative overflow-hidden rounded-2xl border border-gold-500/15 bg-gradient-to-br from-navy-900/95 via-navy-850/85 to-black/70 p-6 rise-in stat-glow">
                <div className="absolute inset-0 hero-grid opacity-30 pointer-events-none"></div>
                <div className="absolute -top-24 -right-20 w-80 h-80 bg-red-600/20 rounded-full blur-3xl pointer-events-none"></div>
                <div className="absolute -bottom-20 -left-16 w-72 h-72 bg-gold-500/10 rounded-full blur-3xl pointer-events-none"></div>
                <div className="relative">
                  <div className="flex flex-col xl:flex-row xl:items-end xl:justify-between gap-4 mb-6">
                    <div>
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-gold-500/20 bg-black/20 text-[11px] uppercase tracking-[0.25em] text-gold-300 mb-3">
                        <span className="w-1.5 h-1.5 rounded-full bg-gold-400 dot-pulse"></span> QuantBuild Command Center
                      </div>
                      <h1 className="text-3xl md:text-5xl font-bold text-white leading-tight">Build <span className="gradient-text">production-grade apps</span><br/><span className="text-white/90">with an AI agent pipeline</span></h1>
                      <p className="text-slate-300 mt-3 max-w-3xl">Plan, generate, test, preview, version, and export full-stack applications from one professional control surface.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button onClick={() => { refreshProjects(); api.stats().then(setStats).catch(()=>null); }} className="px-4 py-2 rounded-lg border border-gold-500/20 bg-navy-850/70 text-white/80 hover:text-white hover:border-red-500/50">Refresh</button>
                      <button onClick={() => window.open("/docs", "_blank")} className="px-4 py-2 rounded-lg border border-gold-500/20 bg-navy-850/70 text-white/80 hover:text-white hover:border-red-500/50">API Docs</button>
                      <button onClick={() => select(null)} className="btn-glow">New Build</button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                    {[
                      { k:"Total Projects", v: stats?.total ?? projects.length, icon:"📁", c:"from-red-600/25 to-navy-900/40", t:"text-white", sub:"workspace" },
                      { k:"Generated", v: stats?.generated ?? projects.filter(p=>p.status==="generated").length, icon:"✅", c:"from-gold-500/20 to-navy-900/40", t:"text-gold-300", sub:"ready to run" },
                      { k:"In Progress", v: stats?.in_progress ?? projects.filter(p=>["generating","modifying","created"].includes(p.status)).length, icon:"⚙️", c:"from-red-500/20 to-navy-900/40", t:"text-red-300", sub:"active pipelines" },
                      { k:"Failed", v: stats?.failed ?? projects.filter(p=>p.status==="failed").length, icon:"⚠️", c:"from-red-700/20 to-black/30", t:"text-red-300", sub:"needs attention" },
                      { k:"Pinned", v: stats?.pinned ?? projects.filter(p=>p.pinned).length, icon:"📌", c:"from-gold-500/15 to-navy-900/40", t:"text-gold-300", sub:"favorites" },
                      { k:"Archived", v: stats?.archived ?? projects.filter(p=>p.archived).length, icon:"🗄️", c:"from-navy-800/80 to-black/30", t:"text-white/80", sub:"hidden" },
                      { k:"Templates", v: 8, icon:"🧩", c:"from-gold-500/15 to-red-500/10", t:"text-gold-300", sub:"instant builds" },
                      { k:"AI Agents", v: 12, icon:"🤖", c:"from-red-500/15 to-navy-900/40", t:"text-white", sub:"orchestrated" },
                      { k:"Engine", v: (config?.llm_online ? "Online" : "Ready"), icon:"⚡", c:"from-gold-500/20 to-red-500/10", t:"text-gold-300", sub: config?.llm_provider || "heuristic" },
                      { k:"Localhost", v: "8001", icon:"🌐", c:"from-red-500/20 to-gold-500/10", t:"text-white", sub:"local runtime" },
                    ].map((tile) => (
                        <div key={tile.k} className={`group relative overflow-hidden rounded-xl border border-gold-500/10 bg-gradient-to-br ${tile.c} p-4 hover:border-red-500/40 transition-all duration-200 hover:-translate-y-0.5`}>
                          <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition bg-[radial-gradient(circle_at_top,rgba(250,204,21,0.12),transparent_55%)]"></div>
                          <div className="relative">
                            <div className="flex items-center justify-between mb-2"><span className="text-lg">{tile.icon}</span><span className="text-[10px] uppercase tracking-wide text-slate-300">{tile.k}</span></div>
                            <div className={`text-2xl font-bold ${tile.t}`}>{tile.v}</div>
                            <div className="text-[11px] text-slate-400 mt-1">{tile.sub}</div>
                          </div>
                        </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* OPS ROW */}
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                <div className="glass-panel rounded-xl p-5 xl:col-span-1">
                  <div className="flex items-center justify-between mb-4"><h3 className="text-sm font-semibold text-white uppercase tracking-wide">System Health</h3><span className="text-[11px] text-gold-300">live</span></div>
                  {[
                    { label: "API Server", value: config ? "Operational" : "Connecting", pct: config ? 100 : 35, color: "bg-gold-400" },
                    { label: "AI Engine", value: config?.llm_online ? config.llm_provider : "Heuristic Ready", pct: 100, color: "bg-red-500" },
                    { label: "Project Store", value: `${projects.length} projects`, pct: Math.min(100, projects.length * 8), color: "bg-gold-400" },
                    { label: "Generated Success", value: `${stats?.generated ?? 0}/${stats?.total ?? projects.length}`, pct: (stats?.total||projects.length)?Math.round(((stats?.generated ?? projects.filter(p=>p.status==='generated').length)/(stats?.total||projects.length))*100):0, color: "bg-red-500" },
                  ].map(row => (
                    <div key={row.label} className="mb-4 last:mb-0">
                      <div className="flex justify-between text-xs mb-1"><span className="text-slate-300">{row.label}</span><span className="text-white/80">{row.value}</span></div>
                      <div className="h-2 rounded-full bg-black/30 overflow-hidden border border-gold-500/10"><div className={`h-full ${row.color}`} style={{width:`${row.pct}%`}}></div></div>
                    </div>
                  ))}
                </div>

                <div className="glass-panel rounded-xl p-5 xl:col-span-1">
                  <div className="flex items-center justify-between mb-4"><h3 className="text-sm font-semibold text-white uppercase tracking-wide">Activity Feed</h3><span className="text-[11px] text-slate-300">recent</span></div>
                  <div className="space-y-3 max-h-[260px] overflow-auto pr-1">
                    {[...projects].sort((a,b)=>(b.updated_at||b.created_at||0)-(a.updated_at||a.created_at||0)).slice(0,7).map(p => (
                      <div key={p.id} className="flex gap-3 items-start border-b border-gold-500/10 pb-3 last:border-0 last:pb-0">
                        <div className={`mt-1 w-2 h-2 rounded-full ${p.status==='generated'?'bg-gold-400':p.status==='failed'?'bg-red-500':'bg-red-400'}`}></div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm text-white truncate">{p.name}</div>
                          <div className="text-xs text-slate-300 truncate">{p.status} · {p.app_type || 'Application'}</div>
                        </div>
                        <div className="text-[10px] text-slate-400 whitespace-nowrap">{new Date((p.updated_at||p.created_at||0)*1000).toLocaleDateString()}</div>
                      </div>
                    ))}
                    {projects.length === 0 && <div className="text-sm text-slate-400">No activity yet.</div>}
                  </div>
                </div>

                <div className="glass-panel rounded-xl p-5 xl:col-span-1">
                  <div className="flex items-center justify-between mb-4"><h3 className="text-sm font-semibold text-white uppercase tracking-wide">Quick Actions</h3><span className="text-[11px] text-slate-300">control</span></div>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { label:"New Project", action:() => select(null) },
                      { label:"Refresh Data", action:() => { refreshProjects(); api.stats().then(setStats).catch(()=>null); } },
                      { label:"API Docs", action:() => window.open('/docs','_blank') },
                      { label:"Templates", action:() => document.querySelector('textarea')?.scrollIntoView({behavior:'smooth',block:'center'}) },
                      { label:"Filter Generated", action:() => setStatusFilter('generated') },
                      { label:"Filter Failed", action:() => setStatusFilter('failed') },
                      { label:"Show Archived", action:() => { setStatusFilter('archived'); setShowArchived(true); } },
                      { label:"Clear Filters", action:() => { setQuery(''); setTagFilter(''); setStatusFilter('all'); setShowArchived(false); } },
                    ].map(a => (
                      <button key={a.label} onClick={a.action} className="text-left px-3 py-2 rounded-lg border border-gold-500/10 bg-navy-850/60 hover:bg-red-600/10 hover:border-red-500/30 text-xs text-white/80 hover:text-white transition">{a.label}</button>
                    ))}
                  </div>
                  <div className="mt-4 p-3 rounded-lg bg-black/20 border border-gold-500/10">
                    <div className="text-[11px] uppercase tracking-wide text-gold-300 mb-1">Runtime</div>
                    <div className="text-sm text-white">Local: http://localhost:8001</div>
                    <div className="text-xs text-slate-300 mt-1">Engine: {config?.llm_online ? `${config.llm_provider} AI` : 'Heuristic AI (ready)'}</div>
                  </div>
                </div>
              </div>

              <NewProject onSubmit={create} busy={creating} />

              {projects.length > 0 && (
                <div className="rise-in" style={{ animationDelay: "0.08s" }}>
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-sm font-semibold text-white/80 uppercase tracking-wide">Readymade & Recent Projects</h2>
                    <span className="text-xs text-white/80">Click to open</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {[...projects].sort((a,b)=>(b.updated_at||b.created_at||0)-(a.updated_at||a.created_at||0)).slice(0,9).map((p) => (
                      <button key={p.id} onClick={() => select(p.id)} className="text-left glass-panel glass-panel-hover rounded-xl p-4 group">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-white truncate group-hover:text-white">{p.pinned ? "📌 " : ""}{p.name}</div>
                            <div className="text-xs text-white/80 truncate mt-0.5">{p.app_type || "Application"}</div>
                          </div>
                          <span className={`shrink-0 text-[10px] px-2 py-1 rounded-full ${p.status==="generated"?"bg-gold-500/15 text-gold-400":p.status==="failed"?"bg-red-500/15 text-red-400":"bg-red-500/15 text-gold-300"}`}>{p.status}</span>
                        </div>
                        <div className="text-xs text-white/80 mt-3 line-clamp-2">{p.requirement || "No requirement summary"}</div>
                        <div className="flex flex-wrap gap-1 mt-2">{(p.tags||[]).slice(0,3).map(tg => <span key={tg} className="text-[10px] px-1.5 py-0.5 rounded bg-navy-800 text-gold-300">{tg}</span>)}</div>
                        <div className="mt-3 flex items-center justify-between text-[11px] text-white/80">
                          <span>{p.updated_at ? new Date((p.updated_at||p.created_at)*1000).toLocaleString() : ""}</span>
                          <span className="text-gold-300 opacity-0 group-hover:opacity-100 transition">Open →</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {project && (project.status === "generating" || project.status === "modifying" || events.length > 0) && (
                <div className="glass-panel rounded-xl p-4">
                  <div className="text-xs text-gold-300/80 uppercase tracking-wide mb-3 flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-brand-400 dot-pulse" />
                    Multi-Agent Pipeline — live
                  </div>
                  <PipelineConsole events={events} />
                </div>
              )}
              {project ? (
                <ProjectView
                  project={project}
                  preview={preview}
                  onModify={modify}
                  onPreviewStart={startPreview}
                  onPreviewStop={stopPreview}
                  busy={busy || project.status === "modifying"}
                />
              ) : (
                <div className="text-white/80 text-sm">Loading project...</div>
              )}
            </div>
          )}
        </main>
      </div>

      <footer className="border-t border-gold-500/10 py-4 text-center text-xs text-white">
        QuantBuild — Requirement → Architecture → Database → API → Code → Test → Debug → Secure → Deploy
      </footer>
    </div>
  );
}