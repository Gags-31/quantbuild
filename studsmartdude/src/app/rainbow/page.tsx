"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/client";
import { Palette, Loader2, Sparkles } from "lucide-react";

function RainbowPageInner() {
  const sp = useSearchParams();
  const [docs, setDocs] = useState<any[]>([]);
  const [documentId, setDocumentId] = useState(sp.get("documentId") || "");
  const [visual, setVisual] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(()=>{ api<any>("/api/documents").then(d=>setDocs((d.documents||[]).filter((x:any)=>x.status==="ready"))); }, []);
  useEffect(()=>{ if(documentId) api<any>(`/api/generate/visual?documentId=${documentId}`).then(r=>{ if(r.visuals?.[0]) setVisual(r.visuals[0]); }).catch(()=>{}); }, [documentId]);
  const gen = async () => { if(!documentId) return alert("Select a document first."); setLoading(true); try { const r = await api<any>("/api/generate/visual", {method:"POST", body: JSON.stringify({documentId})}); setVisual(r.visual);} catch(e:any){ alert(e.message);} finally{ setLoading(false);} };
  const colorMap:any = { purple:"border-purple-400/30 bg-purple-500/10", blue:"border-cyan-400/30 bg-cyan-500/10", green:"border-emerald-400/30 bg-emerald-500/10", orange:"border-orange-400/30 bg-orange-500/10", pink:"border-pink-400/30 bg-pink-500/10", yellow:"border-yellow-400/30 bg-yellow-500/10", red:"border-red-400/30 bg-red-500/10" };
  const titleMap:any = { purple:"text-purple-200", blue:"text-cyan-200", green:"text-emerald-200", orange:"text-orange-200", pink:"text-pink-200", yellow:"text-yellow-200", red:"text-red-200" };

  return (
    <div className="space-y-5">
      <div className="glass rounded-3xl p-6">
        <h1 className="text-2xl md:text-3xl font-extrabold flex items-center gap-2"><Palette className="w-7 h-7 text-emerald-300"/> Rainbow Learning Studio</h1>
        <p className="text-slate-400 mt-1">Turn complex topics into colourful, structured visual notes.</p>
        <div className="mt-4 flex flex-col sm:flex-row gap-3">
          <select className="select" value={documentId} onChange={e=>{setDocumentId(e.target.value); setVisual(null);}}>
            <option value="">Select a document...</option>
            {docs.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <button onClick={gen} disabled={loading||!documentId} className="btn-primary inline-flex items-center gap-2 shrink-0">{loading?<Loader2 className="w-4 h-4 animate-spin"/>:<Sparkles className="w-4 h-4"/>} Generate Visual Notes</button>
        </div>
      </div>
      {visual && (
        <div className="space-y-5">
          <div className="grid md:grid-cols-2 gap-4">
            {visual.sections.map((s:any)=> (
              <div key={s.id} className={`rounded-2xl p-5 border ${colorMap[s.color]||colorMap.purple}`}>
                <h3 className={`font-bold mb-2 ${titleMap[s.color]||"text-white"}`}>{s.title}</h3>
                <ul className="space-y-1.5 text-sm text-slate-200">{s.points.map((p:string,i:number)=><li key={i} className="flex gap-2"><span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-current opacity-70 shrink-0"/><span>{p}</span></li>)}</ul>
                {s.examTip && <p className="mt-3 text-xs text-slate-300"><span className="font-semibold">Exam tip:</span> {s.examTip}</p>}
              </div>
            ))}
          </div>
          <div className="glass rounded-3xl p-6">
            <h3 className="font-bold text-pink-200 mb-3">Flowchart</h3>
            <div className="space-y-3">{(visual.flowchart||[]).map((f:any,i:number)=>(<div key={i} className="flex gap-3"><div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-xs font-bold shrink-0">{i+1}</div><div><div className="font-medium text-sm">{f.label}</div>{f.detail && <div className="text-xs text-slate-400">{f.detail}</div>}</div></div>))}</div>
          </div>
          {visual.quickSummary?.length>0 && <div className="glass rounded-3xl p-6"><h3 className="font-bold text-yellow-200 mb-3">Quick Summary</h3><ul className="grid md:grid-cols-2 gap-2">{visual.quickSummary.map((p:string,i:number)=><li key={i} className="text-sm text-slate-200 bg-white/5 rounded-xl p-3 border border-white/5">{p}</li>)}</ul></div>}
        </div>
      )}
    </div>
  );
}

export default function RainbowPage() {
  return <Suspense fallback={<div className="p-8 text-slate-400">Loading...</div>}><RainbowPageInner /></Suspense>;
}
