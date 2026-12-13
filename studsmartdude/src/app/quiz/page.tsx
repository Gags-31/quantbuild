"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/client";
import { Loader2, Trophy, Sparkles } from "lucide-react";

function QuizPageInner() {
  const sp = useSearchParams();
  const [docs, setDocs] = useState<any[]>([]);
  const [documentId, setDocumentId] = useState(sp.get("documentId") || "");
  const [quiz, setQuiz] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [answers, setAnswers] = useState<Record<string,string>>({});
  const [idx, setIdx] = useState(0);
  const [result, setResult] = useState<any>(null);

  useEffect(()=>{ api<any>("/api/documents").then(d=>setDocs((d.documents||[]).filter((x:any)=>x.status==="ready"))); }, []);
  useEffect(()=>{ if(documentId) { api<any>(`/api/generate/quiz?documentId=${documentId}`).then(r=>{ if(r.quizzes?.[0]) setQuiz(r.quizzes[0]); }).catch(()=>{}); } }, [documentId]);

  const gen = async () => { if(!documentId) return alert("Select a document first."); setLoading(true); setResult(null); setAnswers({}); setIdx(0); try { const r = await api<any>("/api/generate/quiz", {method:"POST", body: JSON.stringify({documentId})}); setQuiz(r.quiz);} catch(e:any){ alert(e.message);} finally{ setLoading(false);} };
  const submit = async () => { if(!quiz) return; const r = await api<any>("/api/generate/quiz/submit", {method:"POST", body: JSON.stringify({quizId: quiz.id, answers})}); setResult(r); };
  const q = quiz?.questions?.[idx];

  return (
    <div className="space-y-5">
      <div className="glass rounded-3xl p-6">
        <h1 className="text-2xl md:text-3xl font-extrabold flex items-center gap-2"><Trophy className="w-7 h-7 text-amber-300"/> Quiz Arena</h1>
        <p className="text-slate-400 mt-1">Generate a 15-question quiz from any uploaded document. Questions come only from the selected document.</p>
        <div className="mt-4 flex flex-col sm:flex-row gap-3">
          <select className="select" value={documentId} onChange={e=>{setDocumentId(e.target.value); setQuiz(null); setResult(null);}}>
            <option value="">Select a document...</option>
            {docs.map(d=><option key={d.id} value={d.id}>{d.name} ({d.subject})</option>)}
          </select>
          <button onClick={gen} disabled={loading || !documentId} className="btn-primary inline-flex items-center gap-2 shrink-0">
            {loading ? <Loader2 className="w-4 h-4 animate-spin"/> : <Sparkles className="w-4 h-4"/>} {quiz ? "New 15-Question Quiz" : "Challenge Me!"}
          </button>
        </div>
      </div>

      {quiz && !result && q && (
        <div className="glass rounded-3xl p-6">
          <div className="flex items-center justify-between mb-3 text-sm text-slate-300">
            <span>Question {idx+1} of {quiz.questions.length} <span className="text-slate-500">(exactly 15)</span></span>
            <span>{Object.keys(answers).length} answered</span>
          </div>
          <div className="h-2 rounded-full bg-white/10 mb-5 overflow-hidden"><div className="h-full bg-gradient-to-r from-purple-500 to-pink-500" style={{width:`${((idx+1)/quiz.questions.length)*100}%`}}/></div>
          <div className="flex gap-2 mb-3"><span className="badge badge-blue">{q.topic}</span><span className="badge badge-purple">{q.difficulty}</span></div>
          <p className="text-lg font-semibold mb-4">{q.question}</p>
          <div className="space-y-2">
            {q.options.map((o:any)=> (
              <button key={o.id} onClick={()=>setAnswers(a=>({...a,[q.id]:o.id}))} className={`w-full text-left p-3 rounded-xl border transition ${answers[q.id]===o.id ? "border-purple-400 bg-purple-500/15" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"}`}>
                <span className="font-semibold text-purple-200 mr-2">{o.id}.</span>{o.text}
              </button>
            ))}
          </div>
          <div className="flex justify-between mt-6">
            <button className="btn-secondary" disabled={idx===0} onClick={()=>setIdx(i=>i-1)}>Previous</button>
            {idx < quiz.questions.length-1 ? <button className="btn-primary" onClick={()=>setIdx(i=>i+1)}>Next</button> : <button className="btn-primary" onClick={submit}>Submit Quiz</button>}
          </div>
          <div className="mt-5 flex flex-wrap gap-2">{quiz.questions.map((qq:any,i:number)=>(<button key={qq.id} onClick={()=>setIdx(i)} className={`w-8 h-8 rounded-lg text-xs border ${i===idx?"bg-purple-500/30 border-purple-400":"bg-white/5 border-white/10"}`}>{i+1}</button>))}</div>
        </div>
      )}

      {result && quiz && (
        <div className="space-y-5">
          <div className="glass rounded-3xl p-6 text-center">
            <div className="text-4xl font-extrabold gradient-text">{result.percentage}%</div>
            <p className="text-xl font-bold mt-2">{result.score} / {result.total} correct</p>
            <p className="text-slate-400 mt-2">{result.percentage>=80?"Excellent! You're in great shape.":result.percentage>=50?"Good progress — review the explanations below.":"Keep going — review the answers and try again. You've got this."}</p>
            <div className="mt-4 flex justify-center gap-3"><button className="btn-secondary" onClick={()=>{setResult(null); setIdx(0);}}>Review</button><button className="btn-primary" onClick={gen}>New Quiz</button></div>
          </div>
          <div className="glass rounded-3xl p-6 space-y-3">
            <h3 className="font-bold">Answer Review</h3>
            {quiz.questions.map((q:any,i:number)=>{ const r = result.results.find((x:any)=>x.questionId===q.id); const correct=r?.correct; return (
              <div key={q.id} className={`p-4 rounded-2xl border ${correct?"bg-emerald-500/5 border-emerald-500/20":"bg-red-500/5 border-red-500/20"}`}>
                <div className="flex gap-2 mb-1"><span className={`badge ${correct?"badge-green":"badge-red"}`}>{correct?"Correct":"Incorrect"}</span><span className="text-xs text-slate-400">{q.topic}</span></div>
                <p className="font-medium">{i+1}. {q.question}</p>
                <p className="text-sm text-slate-300 mt-1">Your answer: {q.options.find((o:any)=>o.id===r?.selected)?.text || "Not answered"}</p>
                <p className="text-sm text-emerald-200">Correct: {q.options.find((o:any)=>o.id===q.correctOptionId)?.text}</p>
                <p className="text-sm text-slate-400 mt-1">{q.explanation}</p>
              </div>
            );})}
          </div>
        </div>
      )}
    </div>
  );
}

export default function QuizPage() {
  return <Suspense fallback={<div className="p-8 text-slate-400 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin"/> Loading quiz...</div>}><QuizPageInner /></Suspense>;
}
