"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/client";
import { Layers, Loader2, Sparkles, RotateCcw } from "lucide-react";

function FlashcardsPageInner() {
  const sp = useSearchParams();
  const [docs, setDocs] = useState<any[]>([]);
  const [documentId, setDocumentId] = useState(sp.get("documentId") || "");
  const [setData, setSetData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState<Record<string, boolean>>({});

  useEffect(()=>{ api<any>("/api/documents").then(d=>setDocs((d.documents||[]).filter((x:any)=>x.status==="ready"))); }, []);
  useEffect(()=>{ if(documentId) api<any>(`/api/generate/flashcards?documentId=${documentId}`).then(r=>{ if(r.flashcards?.[0]) { setSetData(r.flashcards[0]); setIndex(0); setFlipped(false);} }).catch(()=>{}); }, [documentId]);

  const gen = async () => { if(!documentId) return alert("Select a document first."); setLoading(true); try { const r = await api<any>("/api/generate/flashcards", {method:"POST", body: JSON.stringify({documentId})}); setSetData(r.flashcards); setIndex(0); setFlipped(false); setKnown({}); } catch(e:any){ alert(e.message);} finally{ setLoading(false);} };
  const card = setData?.cards?.[index];
  const knownCount = Object.values(known).filter(Boolean).length;

  return (
    <div className="space-y-5">
      <div className="glass rounded-3xl p-6">
        <h1 className="text-2xl md:text-3xl font-extrabold flex items-center gap-2"><Layers className="w-7 h-7 text-violet-300"/> Flashcards</h1>
        <p className="text-slate-400 mt-1">Auto-generate flashcards from your document and test your recall.</p>
        <div className="mt-4 flex flex-col sm:flex-row gap-3">
          <select className="select" value={documentId} onChange={e=>{setDocumentId(e.target.value); setSetData(null);}}>
            <option value="">Select a document...</option>
            {docs.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <button onClick={gen} disabled={loading||!documentId} className="btn-primary inline-flex items-center gap-2 shrink-0">{loading?<Loader2 className="w-4 h-4 animate-spin"/>:<Sparkles className="w-4 h-4"/>} Generate Flashcards</button>
        </div>
      </div>

      {setData && card && (
        <div className="glass rounded-3xl p-6">
          <div className="flex items-center justify-between mb-4 text-sm text-slate-400">
            <span>Card {index+1} of {setData.cards.length}</span>
            <span className="text-emerald-300">Known: {knownCount}/{setData.cards.length}</span>
          </div>
          <button onClick={()=>setFlipped(f=>!f)} className="w-full min-h-[260px] rounded-2xl border border-purple-400/20 bg-gradient-to-br from-purple-500/10 via-transparent to-pink-500/10 p-8 text-left hover:border-purple-400/40 transition">
            <div className="text-xs uppercase tracking-wide text-slate-400 mb-3">{flipped ? "Answer" : "Question"} • click to flip</div>
            <p className="text-xl md:text-2xl font-semibold leading-relaxed">{flipped ? card.back : card.front}</p>
            <p className="mt-6 text-xs text-slate-500">Topic: {card.topic}</p>
          </button>
          <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
            <button className="btn-secondary" onClick={()=>{ setIndex(i=>Math.max(0,i-1)); setFlipped(false); }}>Previous</button>
            <div className="flex gap-2">
              <button className="btn-secondary !border-red-400/30 hover:!bg-red-500/10" onClick={()=>{ setKnown(k=>({...k,[card.id]:false})); setIndex(i=>Math.min(setData.cards.length-1,i+1)); setFlipped(false); }}>Still learning</button>
              <button className="btn-secondary !border-emerald-400/30 hover:!bg-emerald-500/10" onClick={()=>{ setKnown(k=>({...k,[card.id]:true})); setIndex(i=>Math.min(setData.cards.length-1,i+1)); setFlipped(false); }}>I know this</button>
            </div>
            <button className="btn-primary" onClick={()=>{ setIndex(i=>Math.min(setData.cards.length-1,i+1)); setFlipped(false); }}>Next</button>
          </div>
          <div className="mt-4 flex justify-end">
            <button className="text-sm text-slate-400 hover:text-white inline-flex items-center gap-1" onClick={()=>{setIndex(0); setFlipped(false); setKnown({});}}><RotateCcw className="w-4 h-4"/> Restart</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function FlashcardsPage() {
  return <Suspense fallback={<div className="p-8 text-slate-400">Loading...</div>}><FlashcardsPageInner /></Suspense>;
}
