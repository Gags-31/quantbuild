"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/client";
import { Headphones, Loader2, Volume2, Pause, Play } from "lucide-react";

function PodcastPageInner() {
  const sp = useSearchParams();
  const [docs, setDocs] = useState<any[]>([]);
  const [documentId, setDocumentId] = useState(sp.get("documentId") || "");
  const [podcast, setPodcast] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"solo"|"two-person">("solo");
  const [style, setStyle] = useState<"full"|"quick">("full");
  const [speaking, setSpeaking] = useState(false);
  const [rate, setRate] = useState(1);

  useEffect(()=>{ api<any>("/api/documents").then(d=>setDocs((d.documents||[]).filter((x:any)=>x.status==="ready"))); }, []);
  useEffect(()=>{ if(documentId) api<any>(`/api/generate/podcast?documentId=${documentId}`).then(r=>{ if(r.podcasts?.[0]) setPodcast(r.podcasts[0]); }).catch(()=>{}); }, [documentId]);

  const gen = async () => { if(!documentId) return alert("Select a document first."); setLoading(true); try { const r = await api<any>("/api/generate/podcast", {method:"POST", body: JSON.stringify({documentId, mode, style})}); setPodcast(r.podcast);} catch(e:any){ alert(e.message);} finally{ setLoading(false);} };
  const play = () => {
    if (!podcast) return;
    if (speaking) { window.speechSynthesis.cancel(); setSpeaking(false); return; }
    const u = new SpeechSynthesisUtterance(podcast.segments.map((s:any)=>`${s.speaker === "A" ? "Host A" : s.speaker === "B" ? "Host B" : "Tutor"}: ${s.text}`).join(". "));
    u.rate = rate; u.onend=()=>setSpeaking(false); u.onerror=()=>setSpeaking(false);
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); setSpeaking(true);
  };

  return (
    <div className="space-y-5">
      <div className="glass rounded-3xl p-6">
        <h1 className="text-2xl md:text-3xl font-extrabold flex items-center gap-2"><Headphones className="w-7 h-7 text-cyan-300"/> Listen & Learn</h1>
        <p className="text-slate-400 mt-1">Convert your notes into podcast-style revision. Playback uses browser TTS (works without API keys).</p>
        <div className="grid md:grid-cols-4 gap-3 mt-4">
          <div className="md:col-span-2"><label className="text-sm text-slate-300">Document</label><select className="select mt-1" value={documentId} onChange={e=>{setDocumentId(e.target.value); setPodcast(null);}}><option value="">Select a document...</option>{docs.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
          <div><label className="text-sm text-slate-300">Mode</label><select className="select mt-1" value={mode} onChange={e=>setMode(e.target.value as any)}><option value="solo">Solo Tutor</option><option value="two-person">Two-Person Podcast</option></select></div>
          <div><label className="text-sm text-slate-300">Length</label><select className="select mt-1" value={style} onChange={e=>setStyle(e.target.value as any)}><option value="full">Full</option><option value="quick">Quick Revision</option></select></div>
        </div>
        <div className="flex flex-wrap gap-3 mt-4 items-center">
          <button onClick={gen} disabled={loading||!documentId} className="btn-primary inline-flex items-center gap-2">{loading?<Loader2 className="w-4 h-4 animate-spin"/>:<Headphones className="w-4 h-4"/>} Generate Podcast</button>
          <label className="text-sm text-slate-300 flex items-center gap-2">Speed
            <select className="select !w-auto !py-2" value={rate} onChange={e=>setRate(Number(e.target.value))}>
              {[0.75,1,1.25,1.5,2].map(r=><option key={r} value={r}>{r}x</option>)}
            </select>
          </label>
        </div>
      </div>
      {podcast && (
        <div className="glass rounded-3xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div><h2 className="font-bold text-lg">{podcast.title}</h2><p className="text-sm text-slate-400">~{podcast.durationEstimateMinutes} min • {podcast.segments.length} segments</p></div>
            <button onClick={play} className="btn-secondary inline-flex items-center gap-2">{speaking ? <Pause className="w-4 h-4"/> : <Play className="w-4 h-4"/>} {speaking ? "Stop" : "Play"}</button>
          </div>
          <div className="space-y-3">
            {podcast.segments.map((s:any,i:number)=>(
              <div key={s.id||i} className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
                <div className="flex gap-2 mb-1"><span className={`badge ${s.speaker==='A'?'badge-purple':s.speaker==='B'?'badge-blue':'badge-green'}`}>{s.speaker==='A'?'Host A':s.speaker==='B'?'Host B':'Tutor'}</span><span className="text-xs text-slate-400">{s.chapter}</span></div>
                <p className="text-sm text-slate-200 leading-relaxed">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function PodcastPage() {
  return <Suspense fallback={<div className="p-8 text-slate-400">Loading...</div>}><PodcastPageInner /></Suspense>;
}
