"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/client";
import { Brain, Loader2, Sparkles, Wand2 } from "lucide-react";

function QuestionsPageInner() {
  const sp = useSearchParams();
  const [docs, setDocs] = useState<any[]>([]);
  const [documentId, setDocumentId] = useState(sp.get("documentId") || "");
  const [form, setForm] = useState({ subject: "", subjectCode: "", semester: "", module: "", difficulty: "mixed", marks2: 5, marks5: 5, marks10: 3 });
  const [loading, setLoading] = useState(false);
  const [setData, setSetData] = useState<any>(null);
  const [answerLoading, setAnswerLoading] = useState<string | null>(null);
  const [answer, setAnswer] = useState<any>(null);

  useEffect(()=>{ api<any>("/api/documents").then(d=>setDocs((d.documents||[]).filter((x:any)=>x.status==="ready"))); }, []);
  useEffect(()=>{ const doc = docs.find(d=>d.id===documentId); if(doc && !form.subject) setForm(f=>({...f, subject: doc.subject||""})); }, [documentId, docs]);

  const generate = async () => {
    if(!documentId) return alert("Select a document first.");
    setLoading(true);
    try {
      const r = await api<any>("/api/generate/questions", { method:"POST", body: JSON.stringify({ documentId, ...form, counts: { marks2:Number(form.marks2), marks5:Number(form.marks5), marks10:Number(form.marks10) } }) });
      setSetData(r.questionSet);
    } catch(e:any){ alert(e.message); } finally { setLoading(false); }
  };

  const genAnswer = async (q: any) => {
    setAnswerLoading(q.id);
    try {
      const r = await api<any>("/api/generate/answer", { method:"POST", body: JSON.stringify({ documentId, question: q.question, length: q.marks===2?"2m":q.marks===5?"5m":"10m", mode:"normal", questionSetId: setData?.id, questionId: q.id }) });
      setAnswer(r.answer);
    } catch(e:any){ alert(e.message); } finally { setAnswerLoading(null); }
  };

  return (
    <div className="space-y-5">
      <div className="glass rounded-3xl p-6">
        <h1 className="text-2xl md:text-3xl font-extrabold flex items-center gap-2"><Brain className="w-7 h-7 text-pink-300"/> Predict My VTU Exam Questions</h1>
        <p className="text-slate-400 mt-1">AI-generated <span className="text-amber-300">practice predictions</span> based on your uploaded material. Not guaranteed real exam questions.</p>
        <div className="grid md:grid-cols-3 gap-3 mt-4">
          <div className="md:col-span-3">
            <label className="text-sm text-slate-300">Document</label>
            <select className="select mt-1" value={documentId} onChange={e=>setDocumentId(e.target.value)}>
              <option value="">Select a document...</option>
              {docs.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div><label className="text-sm text-slate-300">Subject</label><input className="input mt-1" value={form.subject} onChange={e=>setForm({...form,subject:e.target.value})} /></div>
          <div><label className="text-sm text-slate-300">Subject code</label><input className="input mt-1" value={form.subjectCode} onChange={e=>setForm({...form,subjectCode:e.target.value})} /></div>
          <div><label className="text-sm text-slate-300">Module / Scope</label><input className="input mt-1" value={form.module} onChange={e=>setForm({...form,module:e.target.value})} placeholder="Module 1 / Whole syllabus" /></div>
          <div><label className="text-sm text-slate-300">2-marks</label><input className="input mt-1" type="number" value={form.marks2} onChange={e=>setForm({...form,marks2:Number(e.target.value)})} /></div>
          <div><label className="text-sm text-slate-300">5-marks</label><input className="input mt-1" type="number" value={form.marks5} onChange={e=>setForm({...form,marks5:Number(e.target.value)})} /></div>
          <div><label className="text-sm text-slate-300">10-marks</label><input className="input mt-1" type="number" value={form.marks10} onChange={e=>setForm({...form,marks10:Number(e.target.value)})} /></div>
        </div>
        <button onClick={generate} disabled={loading || !documentId} className="btn-primary mt-4 inline-flex items-center gap-2">
          {loading ? <Loader2 className="w-4 h-4 animate-spin"/> : <Sparkles className="w-4 h-4"/>} Generate Questions
        </button>
      </div>

      {setData && (
        <div className="glass rounded-3xl p-6 space-y-3">
          <h2 className="font-bold text-lg">Predicted Questions ({setData.questions.length})</h2>
          {setData.questions.map((q:any,i:number)=>(
            <div key={q.id} className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
              <div className="flex gap-2 mb-2 flex-wrap"><span className="badge badge-purple">{q.marks} marks</span><span className="badge badge-blue">{q.kind}</span><span className="badge badge-pink">{q.importance}</span></div>
              <p className="font-medium">{i+1}. {q.question}</p>
              <button onClick={()=>genAnswer(q)} className="btn-secondary !py-1.5 !px-3 text-xs mt-3 inline-flex items-center gap-1">
                {answerLoading===q.id ? <Loader2 className="w-3 h-3 animate-spin"/> : <Wand2 className="w-3 h-3"/>} Generate Answer
              </button>
            </div>
          ))}
        </div>
      )}

      {answer && (
        <div className="glass rounded-3xl p-6 space-y-3">
          <h2 className="font-bold text-lg">Answer</h2>
          <p className="text-slate-400 text-sm">{answer.question}</p>
          <div><h4 className="font-semibold text-purple-200">Introduction</h4><p className="text-slate-200">{answer.introduction}</p></div>
          <div><h4 className="font-semibold text-cyan-200">Explanation</h4><p className="text-slate-200 whitespace-pre-wrap">{answer.explanation}</p></div>
          {answer.points?.length>0 && <div><h4 className="font-semibold text-emerald-200">Key Points</h4><ul className="list-disc pl-5 text-slate-200">{answer.points.map((p:string,i:number)=><li key={i}>{p}</li>)}</ul></div>}
          {answer.example && <div><h4 className="font-semibold text-orange-200">Example</h4><p className="text-slate-200">{answer.example}</p></div>}
          <div><h4 className="font-semibold text-yellow-200">Conclusion</h4><p className="text-slate-200">{answer.conclusion}</p></div>
          {answer.sourceRefs?.length>0 && <p className="text-xs text-slate-500">Sources: {answer.sourceRefs.join(" • ")}</p>}
        </div>
      )}
    </div>
  );
}

export default function QuestionsPage() {
  return <Suspense fallback={<div className="p-8 text-slate-400">Loading...</div>}><QuestionsPageInner /></Suspense>;
}
