"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Upload, Brain, BookOpen, Trophy, Headphones, Palette, FileText, Sparkles,
  Clock, ArrowRight, Trash2, Loader2, CheckCircle2, AlertCircle, Flame, Star, Zap, Plus
} from "lucide-react";
import { api, formatDate, formatBytes } from "@/lib/client";
import { useApp } from "@/components/AppShell";

type Doc = {
  id: string; name: string; originalName: string; subject: string; fileType: string; size: number;
  uploadedAt: string; status: string; error?: string; pageCount?: number; wordCount: number;
  progress: number; progressStep: string; questionSetIds: string[]; quizIds: string[]; podcastIds: string[];
};

export default function DashboardPage() {
  const { bumpRefresh } = useApp();
  const [docs, setDocs] = useState<Doc[]>([]);
  const [progress, setProgress] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [subject, setSubject] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    try {
      const [d, p] = await Promise.all([
        api<{ documents: Doc[] }>("/api/documents"),
        api<{ progress: any }>("/api/progress"),
      ]);
      setDocs(d.documents || []);
      setProgress(p.progress || null);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setUploadMsg(null);
    let ok = 0; let lastErr = "";
    for (const file of Array.from(files)) {
      try {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("subject", subject || "General");
        await api("/api/documents", { method: "POST", body: fd });
        ok++;
      } catch (e: any) {
        lastErr = e.message || "Upload failed";
      }
    }
    setUploading(false);
    if (ok > 0) {
      setUploadMsg({ type: "ok", text: `${ok} document${ok > 1 ? "s" : ""} uploaded and processed. Ready to study!` });
      setSubject("");
      bumpRefresh();
      load();
    } else {
      setUploadMsg({ type: "err", text: lastErr || "Upload failed." });
    }
    if (inputRef.current) inputRef.current.value = "";
  };

  const deleteDoc = async (id: string) => {
    if (!confirm("Delete this document and its generated content?")) return;
    try {
      await api(`/api/documents/${id}`, { method: "DELETE" });
      setDocs(d => d.filter(x => x.id !== id));
      bumpRefresh();
    } catch (e: any) {
      alert(e.message);
    }
  };

  const stats = [
    { label: "Documents", value: docs.length, icon: FileText, color: "from-purple-500 to-pink-500" },
    { label: "XP Earned", value: progress?.xp ?? 0, icon: Star, color: "from-yellow-400 to-orange-500" },
    { label: "Study Streak", value: `${progress?.streakDays ?? 0} days`, icon: Flame, color: "from-orange-500 to-pink-500" },
    { label: "Quizzes Taken", value: progress?.quizzesTaken ?? 0, icon: Trophy, color: "from-cyan-400 to-blue-500" },
  ];

  const quickActions = [
    { href: "/documents", label: "Upload Material", desc: "Add PDF, DOCX, PPTX, TXT", icon: Upload, grad: "from-purple-500 to-indigo-500" },
    { href: "/questions", label: "VTU Questions", desc: "Predict exam-style questions", icon: Brain, grad: "from-pink-500 to-rose-500" },
    { href: "/quiz", label: "Take a Quiz", desc: "15 questions from your doc", icon: Trophy, grad: "from-amber-400 to-orange-500" },
    { href: "/podcast", label: "Podcast Notes", desc: "Listen and revise", icon: Headphones, grad: "from-cyan-400 to-blue-500" },
    { href: "/rainbow", label: "Rainbow Notes", desc: "Colourful visual learning", icon: Palette, grad: "from-emerald-400 to-teal-500" },
    { href: "/focus", label: "Focus Mode", desc: "Pomodoro study timer", icon: Clock, grad: "from-violet-500 to-purple-500" },
  ];

  return (
    <div className="space-y-6">
      {/* Hero */}
      <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-3xl p-6 md:p-8 relative overflow-hidden">
        <div className="absolute -top-20 -right-20 w-72 h-72 rounded-full bg-gradient-to-br from-purple-500/20 to-pink-500/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 left-20 w-60 h-60 rounded-full bg-cyan-400/10 blur-3xl pointer-events-none" />
        <div className="relative">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs text-purple-200 mb-4">
            <Sparkles className="w-3.5 h-3.5 text-yellow-300" />
            AI-powered study workspace • No signup needed
          </div>
          <h1 className="text-3xl md:text-5xl font-extrabold leading-tight">
            Hey, Ready to Make <span className="rainbow-text">Studying Easier?</span>
          </h1>
          <p className="mt-3 text-slate-300 text-base md:text-lg max-w-2xl">
            Your AI study buddy is ready. Let's turn your notes into knowledge — VTU-style questions, clear answers, quizzes, podcasts, and colourful visual notes.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button onClick={() => inputRef.current?.click()} className="btn-primary inline-flex items-center gap-2">
              <Upload className="w-4 h-4" /> Upload Study Material
            </button>
            <Link href="/questions" className="btn-secondary inline-flex items-center gap-2">
              <Brain className="w-4 h-4" /> Generate VTU Questions
            </Link>
          </div>
        </div>
      </motion.section>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s, i) => {
          const Icon = s.icon;
          return (
            <motion.div key={s.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
              className="glass rounded-2xl p-4 glass-hover">
              <div className="flex items-center justify-between mb-3">
                <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${s.color} flex items-center justify-center`}>
                  <Icon className="w-5 h-5 text-white" />
                </div>
              </div>
              <div className="text-2xl font-bold">{s.value}</div>
              <div className="text-sm text-slate-400">{s.label}</div>
            </motion.div>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Upload */}
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="lg:col-span-2 glass rounded-3xl p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-xl font-bold flex items-center gap-2"><Upload className="w-5 h-5 text-purple-300" /> Upload Study Material</h2>
              <p className="text-sm text-slate-400 mt-1">PDF, DOCX, PPTX, or TXT. We'll extract and understand it for you.</p>
            </div>
          </div>

          <div className="mb-4">
            <label className="block text-sm text-slate-300 mb-1.5">Subject name (optional)</label>
            <input className="input" placeholder="e.g. Operating Systems, DBMS, CN..." value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>

          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); handleUpload(e.dataTransfer.files); }}
            className={`rounded-2xl border-2 border-dashed p-8 text-center transition-all ${dragOver ? "border-purple-400 bg-purple-500/10" : "border-white/15 bg-white/[0.02] hover:border-purple-400/40"}`}
          >
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-500/20 to-pink-500/20 flex items-center justify-center mx-auto mb-4 border border-purple-400/20">
              {uploading ? <Loader2 className="w-7 h-7 text-purple-300 animate-spin" /> : <Upload className="w-7 h-7 text-purple-300" />}
            </div>
            <p className="font-semibold text-lg">{uploading ? "Processing your document..." : "Drag & drop your files here"}</p>
            <p className="text-sm text-slate-400 mt-1">or click to browse • multiple files supported</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {["PDF", "DOCX", "PPTX", "TXT"].map(t => <span key={t} className="badge badge-purple">{t}</span>)}
            </div>
            <button onClick={() => inputRef.current?.click()} disabled={uploading} className="btn-primary mt-5 inline-flex items-center gap-2">
              <Plus className="w-4 h-4" /> {uploading ? "Processing..." : "Choose Files"}
            </button>
            <input ref={inputRef} type="file" className="hidden" multiple accept=".pdf,.docx,.pptx,.txt" onChange={(e) => handleUpload(e.target.files)} />
          </div>

          {uploadMsg && (
            <div className={`mt-4 p-3 rounded-xl text-sm flex items-start gap-2 ${uploadMsg.type === "ok" ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-200" : "bg-red-500/10 border border-red-500/20 text-red-200"}`}>
              {uploadMsg.type === "ok" ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />}
              <span>{uploadMsg.text}</span>
            </div>
          )}
        </motion.section>

        {/* Quick actions */}
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-3xl p-6">
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2"><Zap className="w-5 h-5 text-yellow-300" /> Quick Actions</h2>
          <div className="space-y-3">
            {quickActions.map((a) => {
              const Icon = a.icon;
              return (
                <Link key={a.href} href={a.href} className="flex items-center gap-3 p-3 rounded-2xl bg-white/[0.03] border border-white/5 hover:border-purple-400/30 hover:bg-white/[0.06] transition group">
                  <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${a.grad} flex items-center justify-center shrink-0`}>
                    <Icon className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-sm">{a.label}</div>
                    <div className="text-xs text-slate-400 truncate">{a.desc}</div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-purple-300 transition" />
                </Link>
              );
            })}
          </div>
        </motion.section>
      </div>

      {/* Recent documents */}
      <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-3xl p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2"><FileText className="w-5 h-5 text-cyan-300" /> My Documents</h2>
            <p className="text-sm text-slate-400 mt-1">Your uploaded study materials. Open one to generate questions, quizzes, podcasts, and more.</p>
          </div>
          <Link href="/documents" className="text-sm text-purple-300 hover:text-purple-200 font-medium">View all →</Link>
        </div>

        {loading ? (
          <div className="py-10 text-center text-slate-400 flex items-center justify-center gap-2"><Loader2 className="w-5 h-5 animate-spin" /> Loading your workspace...</div>
        ) : docs.length === 0 ? (
          <div className="py-10 text-center">
            <div className="w-16 h-16 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mx-auto mb-4">
              <BookOpen className="w-8 h-8 text-slate-400" />
            </div>
            <p className="font-semibold">No documents yet</p>
            <p className="text-sm text-slate-400 mt-1 max-w-md mx-auto">Upload your first PDF, DOCX, PPTX, or TXT and StudSmartDude will turn it into questions, quizzes, and notes.</p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
            {docs.slice(0, 6).map((doc) => (
              <div key={doc.id} className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 hover:border-purple-400/30 transition group">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="badge badge-purple uppercase">{doc.fileType}</span>
                      {doc.status === "ready" && <span className="badge badge-green">Ready</span>}
                      {doc.status === "processing" && <span className="badge badge-yellow">Processing</span>}
                      {doc.status === "error" && <span className="badge badge-red">Error</span>}
                    </div>
                    <h3 className="font-semibold truncate" title={doc.name}>{doc.name}</h3>
                    <p className="text-xs text-slate-400 mt-1">{doc.subject} • {formatDate(doc.uploadedAt)}</p>
                  </div>
                  <button onClick={() => deleteDoc(doc.id)} className="p-2 rounded-lg hover:bg-red-500/10 text-slate-500 hover:text-red-300 transition" title="Delete document">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-400">
                  <span>{doc.pageCount ? `${doc.pageCount} pages` : "Pages: N/A"}</span>
                  <span>•</span>
                  <span>{doc.wordCount?.toLocaleString?.() || 0} words</span>
                </div>
                {doc.status === "processing" && (
                  <div className="mt-3">
                    <div className="h-2 rounded-full bg-white/10 overflow-hidden"><div className="h-full bg-gradient-to-r from-purple-500 to-pink-500" style={{ width: `${doc.progress || 20}%` }} /></div>
                    <p className="text-xs text-slate-400 mt-1">{doc.progressStep}</p>
                  </div>
                )}
                {doc.status === "error" && <p className="mt-3 text-xs text-red-300">{doc.error}</p>}
                <div className="mt-4 flex gap-2">
                  <Link href={`/document/${doc.id}`} className="btn-primary !py-2 !px-3 text-sm flex-1 text-center">
                    Open Workspace
                  </Link>
                  <Link href={`/quiz?documentId=${doc.id}`} className="btn-secondary !py-2 !px-3 text-sm" title="Quiz">
                    <Trophy className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </motion.section>
    </div>
  );
}
