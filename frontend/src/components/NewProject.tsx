import { useEffect, useState } from "react";
import { api } from "../api";
import type { ProjectTemplate } from "../types";

const EXAMPLES = [
  { label: "🛒 E-Commerce", text: "Build an e-commerce platform where customers can browse products, add items to a cart, make payments and track their orders." },
  { label: "🏥 Healthcare", text: "Create an online healthcare appointment platform where patients can register, search doctors, view available slots and book appointments." },
  { label: "📚 Learning", text: "Build an online learning platform where instructors publish courses with lessons and students enroll, track progress and leave reviews." },
  { label: "✅ Tasks", text: "Create a project management tool where teams organize projects, assign tasks with due dates and priorities, and comment on progress." },
  { label: "🎟️ Events", text: "Build an event ticketing platform where organizers create events and attendees browse events, book tickets and pay online." },
];

export default function NewProject({
  onSubmit,
  busy,
}: {
  onSubmit: (requirement: string, name: string) => void;
  busy: boolean;
}) {
  const [requirement, setRequirement] = useState("");
  const [name, setName] = useState("");
  const [templates, setTemplates] = useState<ProjectTemplate[]>([]);
  const [showWizard, setShowWizard] = useState(false);
  const [wiz, setWiz] = useState({ domain: "SaaS", roles: "User, Admin", entities: "Projects, Tasks", features: "Authentication, Dashboard, CRUD", extra: "" });

  useEffect(() => {
    api.templates().then(setTemplates).catch(() => undefined);
  }, []);

  const canSubmit = requirement.trim().length >= 10 && !busy;

  const compose = async () => {
    try {
      const r = await api.composeRequirement({
        domain: wiz.domain,
        roles: wiz.roles.split(",").map((s) => s.trim()).filter(Boolean),
        entities: wiz.entities.split(",").map((s) => s.trim()).filter(Boolean),
        features: wiz.features.split(",").map((s) => s.trim()).filter(Boolean),
        extra: wiz.extra,
      });
      setRequirement(r.requirement);
      setShowWizard(false);
    } catch {
      const text = `Build a ${wiz.domain} application. Roles: ${wiz.roles}. Entities: ${wiz.entities}. Features: ${wiz.features}. ${wiz.extra}`.trim();
      setRequirement(text);
      setShowWizard(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="text-center mb-8 rise-in">
        <h1 className="text-4xl md:text-5xl font-bold gradient-text">Describe the application.</h1>
        <p className="text-slate-400 mt-3 text-lg">QuantBuild designs, builds, tests and evolves it — end to end.</p>
      </div>

      <div className="glass-panel rounded-xl p-5 shadow-xl rise-in" style={{ animationDelay: "0.05s" }}>
        <textarea
          value={requirement}
          onChange={(e) => setRequirement(e.target.value)}
          rows={4}
          placeholder="e.g. Build an e-commerce platform where customers can browse products, add items to a cart, make payments and track their orders."
          className="w-full rounded-lg p-4 text-slate-200 placeholder-slate-600 resize-none"
        />
        <div className="flex items-center gap-3 mt-4 flex-wrap">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Project name (optional)"
            className="flex-1 min-w-[200px] rounded-lg px-4 py-2.5 text-sm"
          />
          <button onClick={() => setShowWizard((v) => !v)} className="text-sm px-4 py-2.5 rounded-lg border border-surface-700 text-slate-300 hover:border-brand-500/50">
            🧭 Prompt Wizard
          </button>
          <button
            onClick={() => canSubmit && onSubmit(requirement.trim(), name.trim())}
            disabled={!canSubmit}
            className="btn-glow disabled:opacity-40 disabled:cursor-not-allowed px-6"
          >
            {busy ? "Starting…" : "⚡ Build Application"}
          </button>
        </div>

        {showWizard && (
          <div className="mt-4 p-4 rounded-lg border border-brand-500/20 bg-brand-500/5 space-y-3">
            <div className="text-sm font-semibold text-brand-300">Prompt Wizard — compose a precise requirement</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs text-slate-400">Domain / App type
                <input className="w-full mt-1 px-3 py-2 text-sm" value={wiz.domain} onChange={(e) => setWiz({ ...wiz, domain: e.target.value })} />
              </label>
              <label className="text-xs text-slate-400">Roles (comma-separated)
                <input className="w-full mt-1 px-3 py-2 text-sm" value={wiz.roles} onChange={(e) => setWiz({ ...wiz, roles: e.target.value })} />
              </label>
              <label className="text-xs text-slate-400">Core entities
                <input className="w-full mt-1 px-3 py-2 text-sm" value={wiz.entities} onChange={(e) => setWiz({ ...wiz, entities: e.target.value })} />
              </label>
              <label className="text-xs text-slate-400">Key features
                <input className="w-full mt-1 px-3 py-2 text-sm" value={wiz.features} onChange={(e) => setWiz({ ...wiz, features: e.target.value })} />
              </label>
            </div>
            <label className="text-xs text-slate-400 block">Extra details
              <input className="w-full mt-1 px-3 py-2 text-sm" value={wiz.extra} onChange={(e) => setWiz({ ...wiz, extra: e.target.value })} placeholder="e.g. include CSV export and analytics charts" />
            </label>
            <button onClick={compose} className="btn-glow text-sm">Compose requirement →</button>
          </div>
        )}
      </div>

      <div className="mt-5">
        <p className="text-center text-xs text-slate-500 mb-2">Click any quick-start to generate that website instantly</p>
        <div className="flex flex-wrap gap-2 justify-center">
          {EXAMPLES.map((ex) => (
            <button
              key={ex.label}
              disabled={busy}
              onClick={() => { if (!busy) onSubmit(ex.text, ex.label.replace(/^[^\s]+\s/, "")); }}
              className="text-xs bg-surface-850/60 hover:bg-brand-600/20 border border-surface-800 hover:border-brand-500/50 text-slate-300 hover:text-white rounded-full px-3.5 py-1.5 transition disabled:opacity-40"
              title="Click to generate this website"
            >
              {ex.label}
            </button>
          ))}
        </div>
      </div>

      {templates.length > 0 && (
        <div className="mt-8">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide">Template Gallery</h2>
            <span className="text-xs text-slate-500">Select a template to build it instantly</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {templates.map((t) => (
              <button
                key={t.id}
                disabled={busy}
                onClick={() => { if (!busy) onSubmit(t.requirement, t.name); }}
                className="text-left glass-panel glass-panel-hover p-4 rounded-xl disabled:opacity-40 group"
                title="Click to generate this website"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-brand-400">{t.category}</span>
                  <span className="text-[10px] text-emerald-400 opacity-0 group-hover:opacity-100 transition">⚡ Build →</span>
                </div>
                <div className="text-sm font-semibold text-slate-200">{t.name}</div>
                <div className="text-xs text-slate-500 mt-1 line-clamp-2">{t.description}</div>
                <div className="flex flex-wrap gap-1 mt-2">
                  {t.features.slice(0, 3).map((f) => (
                    <span key={f} className="text-[10px] px-1.5 py-0.5 rounded bg-surface-800 text-slate-400">{f}</span>
                  ))}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-10 text-center">
        {[
          ["🤖", "12 AI Agents", "orchestrated pipeline"],
          ["🧬", "Self-Healing", "test → debug → retry loop"],
          ["📊", "Quality Gates", "security, a11y, trace"],
          ["🕰️", "Time Travel", "versions, diff, rollback"],
          ["💬", "Project Chat", "RAG over all artifacts"],
          ["📦", "Git Export", "bundle / GitHub ready"],
          ["🚀", "Deploy-Ready", "Docker, Render, Cloudflare"],
          ["🧩", "Plugin SDK", "extend with custom agents"],
        ].map(([icon, title, sub]) => (
          <div key={title} className="glass-panel rounded-lg p-4">
            <div className="text-2xl">{icon}</div>
            <div className="text-sm font-medium text-slate-200 mt-1">{title}</div>
            <div className="text-xs text-slate-500">{sub}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
