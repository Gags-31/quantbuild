"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { api, formatDate } from "@/lib/client";
import { Loader2, BookOpen, Brain, MessageSquare, Trophy, Headphones, Palette, Layers, Sparkles, Send, FileText, Wand2, ChevronDown, ChevronUp, Volume2 } from "lucide-react";

type Tab = "overview" | "questions" | "answers" | "quiz" | "podcast" | "visual" | "flashcards" | "chat";

const tabs: { id: Tab; label: string; icon: any }[] = [
  { id: "overview", label: "Overview", icon: BookOpen },
  { id: "questions", label: "Important Questions", icon: Brain },
  { id: "answers", label: "Answers", icon: Wand2 },
  { id: "quiz", label: "Quiz", icon: Trophy },
  { id: "podcast", label: "Podcast", icon: Headphones },
  { id: "visual", label: "Visual Notes", icon: Palette },
  { id: "flashcards", label: "Flashcards", icon: Layers },
  { id: "chat", label: "Ask Document", icon: MessageSquare },
];

function DocumentWorkspaceInner() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const id = params.id;
  const [tab, setTab] = useState<Tab>((searchParams.get("tab") as Tab) || "overview");
  const [doc, setDoc] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // questions
  const [qLoading, setQLoading] = useState(false);
  const [qSet, setQSet] = useState<any>(null);
  const [qForm, setQForm] = useState({ subject: "", subjectCode: "", semester: "", module: "", difficulty: "mixed", marks2: 5, marks5: 5, marks10: 3 });

  // answer
  const [aLoading, setALoading] = useState(false);
  const [answer, setAnswer] = useState<any>(null);
  const [answerQ, setAnswerQ] = useState("");
  const [answerLen, setAnswerLen] = useState("5m");
  const [answerMode, setAnswerMode] = useState("normal");

  // quiz
  const [quizLoading, setQuizLoading] = useState(false);
  const [quiz, setQuiz] = useState<any>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizResult, setQuizResult] = useState<any>(null);

  // podcast
  const [podLoading, setPodLoading] = useState(false);
  const [podcast, setPodcast] = useState<any>(null);
  const [podMode, setPodMode] = useState<"solo"|"two-person">("solo");
  const [podStyle, setPodStyle] = useState<"full"|"quick">("full");
  const [speaking, setSpeaking] = useState(false);

  // visual
  const [visLoading, setVisLoading] = useState(false);
  const [visual, setVisual] = useState<any>(null);

  // flashcards
  const [fcLoading, setFcLoading] = useState(false);
  const [fcSet, setFcSet] = useState<any>(null);
  const [fcIndex, setFcIndex] = useState(0);
  const [fcFlipped, setFcFlipped] = useState(false);

  // chat
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chat, setChat] = useState<{role:"user"|"assistant";content:string; sourceRefs?:string[]}[]>([]);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const d = await api<{document:any}>(`/api/documents/${id}`);
        setDoc(d.document);
        setQForm(f => ({ ...f, subject: d.document.subject || "" }));
        // load existing artifacts
        const [qs, qz, pods, vis, fcs] = await Promise.all([
          api<any>(`/api/generate/questions?documentId=${id}`).catch(()=>({questionSets:[]})),
          api<any>(`/api/generate/quiz?documentId=${id}`).catch(()=>({quizzes:[]})),
          api<any>(`/api/generate/podcast?documentId=${id}`).catch(()=>({podcasts:[]})),
          api<any>(`/api/generate/visual?documentId=${id}`).catch(()=>({visuals:[]})),
          api<any>(`/api/generate/flashcards?documentId=${id}`).catch(()=>({flashcards:[]})),
        ]);
        if (qs.questionSets?.[0]) setQSet(qs.questionSets[0]);
        if (qz.quizzes?.[0]) { setQuiz(qz.quizzes[0]); }
        if (pods.podcasts?.[0]) setPodcast(pods.podcasts[0]);
        if (vis.visuals?.[0]) setVisual(vis.visuals[0]);
        if (fcs.flashcards?.[0]) setFcSet(fcs.flashcards[0]);
      } catch (e: any) { setError(e.message); }
      finally { setLoading(false); }
    })();
  }, [id]);

  const genQuestions = async () => {
    setQLoading(true);
    try {
      const r = await api<any>("/api/generate/questions", { method: "POST", body: JSON.stringify({ documentId: id, ...qForm, counts: { marks2: Number(qForm.marks2), marks5: Number(qForm.marks5), marks10: Number(qForm.marks10) } }) });
      setQSet(r.questionSet);
    } catch (e: any) { alert(e.message); } finally { setQLoading(false); }
  };

  const genAnswer = async (question: string, length?: string, mode?: string, qMeta?: {questionSetId?:string; questionId?:string}) => {
    setALoading(true); setAnswerQ(question);
    try {
      const r = await api<any>("/api/generate/answer", { method: "POST", body: JSON.stringify({ documentId: id, question, length: length || answerLen, mode: mode || answerMode, ...(qMeta||{}) }) });
      setAnswer(r.answer);
      setTab("answers");
    } catch (e: any) { alert(e.message); } finally { setALoading(false); }
  };

  const genQuiz = async () => {
    setQuizLoading(true); setQuizResult(null); setQuizAnswers({}); setQuizIdx(0);
    try {
      const r = await api<any>("/api/generate/quiz", { method: "POST", body: JSON.stringify({ documentId: id }) });
      setQuiz(r.quiz);
    } catch (e: any) { alert(e.message); } finally { setQuizLoading(false); }
  };

  const submitQuiz = async () => {
    if (!quiz) return;
    try {
      const r = await api<any>("/api/generate/quiz/submit", { method: "POST", body: JSON.stringify({ quizId: quiz.id, answers: quizAnswers }) });
      setQuizResult(r);
    } catch (e: any) { alert(e.message); }
  };

  const genPodcast = async () => {
    setPodLoading(true);
    try {
      const r = await api<any>("/api/generate/podcast", { method: "POST", body: JSON.stringify({ documentId: id, mode: podMode, style: podStyle }) });
      setPodcast(r.podcast);
    } catch (e: any) { alert(e.message); } finally { setPodLoading(false); }
  };

  const speakPodcast = () => {
    if (!podcast) return;
    if (speaking) { window.speechSynthesis.cancel(); setSpeaking(false); return; }
    const text = podcast.segments.map((s:any)=>s.text).join(" ");
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
  };

  const genVisual = async () => {
    setVisLoading(true);
    try {
      const r = await api<any>("/api/generate/visual", { method: "POST", body: JSON.stringify({ documentId: id, topic: doc?.name }) });
      setVisual(r.visual);
    } catch (e: any) { alert(e.message); } finally { setVisLoading(false); }
  };

  const genFlashcards = async () => {
    setFcLoading(true);
    try {
      const r = await api<any>("/api/generate/flashcards", { method: "POST", body: JSON.stringify({ documentId: id }) });
      setFcSet(r.flashcards); setFcIndex(0); setFcFlipped(false);
    } catch (e: any) { alert(e.message); } finally { setFcLoading(false); }
  };

  const sendChat = async () => {
    if (!chatInput.trim() || chatLoading) return;
    const msg = chatInput.trim();
    setChatInput("");
    const next = [...chat, { role: "user" as const, content: msg }];
    setChat(next);
    setChatLoading(true);
    try {
      const r = await api<any>("/api/chat", { method: "POST", body: JSON.stringify({ documentId: id, message: msg, history: next.slice(-8) }) });
      setChat(c => [...c, { role: "assistant", content: r.answer, sourceRefs: r.sourceRefs }]);
    } catch (e: any) {
      setChat(c => [...c, { role: "assistant", content: `Error: ${e.message}` }]);
    } finally { setChatLoading(false); }
  };

  if (loading) return <div className="py-20 text-center text-slate-400 flex items-center justify-center gap-2"><Loader2 className="w-5 h-5 animate-spin" /> Loading document workspace...</div>;
  if (error || !doc) return <div className="glass rounded-2xl p-6 text-red-200">{error || "Document not found."} <Link href="/documents" className="text-purple-300 underline ml-2">Back to documents</Link></div>;

  const quizQ = quiz?.questions?.[quizIdx];

  return (
    <div className="space-y-5">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-3xl p-5 md:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="badge badge-purple uppercase">{doc.fileType}</span>
              <span className="badge badge-blue">{doc.subject}</span>
              {doc.status === "ready" ? <span className="badge badge-green">Ready</span> : <span className="badge badge-yellow">{doc.status}</span>}
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold">{doc.name}</h1>
            <p className="text-slate-400 text-sm mt-1">{formatDate(doc.uploadedAt)} • {doc.pageCount ? `${doc.pageCount} pages` : "Pages N/A"} • {doc.wordCount?.toLocaleString?.() || 0} words • {doc.sectionCount || 0} sections</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => { setTab("questions"); }} className="btn-secondary !py-2 !px-3 text-sm"><Brain className="w-4 h-4 inline mr-1"/>Questions</button>
            <button onClick={() => { setTab("quiz"); if (!quiz) genQuiz(); }} className="btn-primary !py-2 !px-3 text-sm"><Trophy className="w-4 h-4 inline mr-1"/>Challenge Me!</button>
          </div>
        </div>

        <div className="mt-5 flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
          {tabs.map(t => { const Icon = t.icon; const active = tab === t.id; return (
            <button key={t.id} onClick={() => setTab(t.id)} className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm whitespace-nowrap border transition ${active ? "bg-purple-500/20 border-purple-500/40 text-white" : "bg-white/5 border-white/5 text-slate-300 hover:bg-white/10"}`}>
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          ); })}
        </div>
      </motion.div>

      {/* OVERVIEW */}
      {tab === "overview" && (
        <div className="grid lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 glass rounded-3xl p-6">
            <h2 className="text-xl font-bold mb-3 flex items-center gap-2"><FileText className="w-5 h-5 text-purple-300" /> Document Overview</h2>
            <p className="text-slate-300 mb-4">This document is processed and ready. Use the tabs to generate VTU-style questions, answers, a 15-question quiz, podcast notes, visual notes, or flashcards.</p>
            <div className="bg-white/5 rounded-2xl p-4 border border-white/10">
              <h3 className="font-semibold mb-2 text-sm text-slate-200">Extracted text preview</h3>
              <pre className="whitespace-pre-wrap text-sm text-slate-300 font-sans leading-relaxed max-h-96 overflow-auto scrollbar-thin">{doc.textPreview || "No preview available."}</pre>
            </div>
          </div>
          <div className="space-y-4">
            <div className="glass rounded-3xl p-5">
              <h3 className="font-bold mb-3">What do you want to do?</h3>
              <div className="space-y-2">
                <button onClick={() => setTab("questions")} className="w-full btn-secondary !justify-start flex items-center gap-2 text-sm"><Brain className="w-4 h-4 text-pink-300"/> Predict VTU Questions</button>
                <button onClick={() => { setTab("quiz"); if (!quiz) genQuiz(); }} className="w-full btn-secondary !justify-start flex items-center gap-2 text-sm"><Trophy className="w-4 h-4 text-amber-300"/> Take 15-Question Quiz</button>
                <button onClick={() => { setTab("podcast"); }} className="w-full btn-secondary !justify-start flex items-center gap-2 text-sm"><Headphones className="w-4 h-4 text-cyan-300"/> Listen to Podcast Notes</button>
                <button onClick={() => { setTab("visual"); if(!visual) genVisual(); }} className="w-full btn-secondary !justify-start flex items-center gap-2 text-sm"><Palette className="w-4 h-4 text-emerald-300"/> Rainbow Visual Notes</button>
                <button onClick={() => { setTab("flashcards"); if(!fcSet) genFlashcards(); }} className="w-full btn-secondary !justify-start flex items-center gap-2 text-sm"><Layers className="w-4 h-4 text-violet-300"/> Flashcards</button>
              </div>
            </div>
            <div className="glass rounded-3xl p-5">
              <h3 className="font-bold mb-2">Study tip</h3>
              <p className="text-sm text-slate-300">Start with <span className="text-purple-300 font-medium">Important Questions</span>, then read the answers, take the quiz, and finish with a quick podcast revision.</p>
            </div>
          </div>
        </div>
      )}

      {/* QUESTIONS */}
      {tab === "questions" && (
        <div className="space-y-5">
          <div className="glass rounded-3xl p-6">
            <h2 className="text-xl font-bold mb-1 flex items-center gap-2"><Brain className="w-5 h-5 text-pink-300" /> Predict My VTU Exam Questions</h2>
            <p className="text-sm text-slate-400 mb-4">AI-generated <span className="text-amber-300">practice predictions</span> based on your document. Not guaranteed real exam questions.</p>
            <div className="grid md:grid-cols-3 gap-3">
              <div><label className="text-sm text-slate-300">Subject</label><input className="input mt-1" value={qForm.subject} onChange={e=>setQForm({...qForm, subject:e.target.value})} placeholder="e.g. DBMS" /></div>
              <div><label className="text-sm text-slate-300">Subject code</label><input className="input mt-1" value={qForm.subjectCode} onChange={e=>setQForm({...qForm, subjectCode:e.target.value})} placeholder="e.g. 18CS53" /></div>
              <div><label className="text-sm text-slate-300">Semester</label><input className="input mt-1" value={qForm.semester} onChange={e=>setQForm({...qForm, semester:e.target.value})} placeholder="e.g. 5" /></div>
              <div><label className="text-sm text-slate-300">Module / Scope</label><input className="input mt-1" value={qForm.module} onChange={e=>setQForm({...qForm, module:e.target.value})} placeholder="e.g. Module 1 or Whole syllabus" /></div>
              <div><label className="text-sm text-slate-300">Difficulty</label>
                <select className="select mt-1" value={qForm.difficulty} onChange={e=>setQForm({...qForm, difficulty:e.target.value})}>
                  <option value="mixed">Mixed</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div><label className="text-sm text-slate-300">2-marks</label><input type="number" min={0} max={20} className="input mt-1" value={qForm.marks2} onChange={e=>setQForm({...qForm, marks2:Number(e.target.value)})} /></div>
                <div><label className="text-sm text-slate-300">5-marks</label><input type="number" min={0} max={20} className="input mt-1" value={qForm.marks5} onChange={e=>setQForm({...qForm, marks5:Number(e.target.value)})} /></div>
                <div><label className="text-sm text-slate-300">10-marks</label><input type="number" min={0} max={10} className="input mt-1" value={qForm.marks10} onChange={e=>setQForm({...qForm, marks10:Number(e.target.value)})} /></div>
              </div>
            </div>
            <button onClick={genQuestions} disabled={qLoading} className="btn-primary mt-4 inline-flex items-center gap-2">
              {qLoading ? <Loader2 className="w-4 h-4 animate-spin"/> : <Sparkles className="w-4 h-4" />} {qLoading ? "Generating questions..." : "Generate VTU Questions"}
            </button>
          </div>

          {qSet && (
            <div className="glass rounded-3xl p-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <h3 className="font-bold text-lg">Predicted Questions ({qSet.questions.length})</h3>
                <span className="text-xs text-slate-400">Subject: {qSet.subject} {qSet.subjectCode ? `• ${qSet.subjectCode}` : ""}</span>
              </div>
              <div className="space-y-3">
                {qSet.questions.map((q: any, i: number) => (
                  <div key={q.id} className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <span className="badge badge-purple">{q.marks} marks</span>
                      <span className="badge badge-blue">{q.kind}</span>
                      <span className={`badge ${q.importance === "high" ? "badge-pink" : q.importance === "medium" ? "badge-yellow" : "badge-green"}`}>{q.importance} priority</span>
                      {q.topic && <span className="text-xs text-slate-400">Topic: {q.topic}</span>}
                    </div>
                    <p className="font-medium">{i + 1}. {q.question}</p>
                    {q.sourceRef && <p className="text-xs text-slate-500 mt-1">Source: {q.sourceRef}</p>}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button onClick={() => genAnswer(q.question, q.marks === 2 ? "2m" : q.marks === 5 ? "5m" : "10m", "normal", { questionSetId: qSet.id, questionId: q.id })} className="btn-secondary !py-1.5 !px-3 text-xs">
                        {aLoading && answerQ === q.question ? "Generating..." : "Generate Answer"}
                      </button>
                    </div>
                    {q.answer && (
                      <div className="mt-3 p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20 text-sm text-slate-200">
                        <p className="font-semibold text-emerald-300 mb-1">Saved answer preview</p>
                        <p className="line-clamp-3">{q.answer.introduction}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ANSWERS */}
      {tab === "answers" && (
        <div className="space-y-5">
          <div className="glass rounded-3xl p-6">
            <h2 className="text-xl font-bold mb-3 flex items-center gap-2"><Wand2 className="w-5 h-5 text-purple-300" /> AI Answer Generator</h2>
            <p className="text-sm text-slate-400 mb-4">Generate a structured, document-grounded answer.</p>
            <label className="text-sm text-slate-300">Question</label>
            <textarea className="textarea mt-1" value={answerQ} onChange={e=>setAnswerQ(e.target.value)} placeholder="Type or pick a question..." />
            <div className="grid sm:grid-cols-2 gap-3 mt-3">
              <div>
                <label className="text-sm text-slate-300">Answer length</label>
                <select className="select mt-1" value={answerLen} onChange={e=>setAnswerLen(e.target.value)}>
                  <option value="quick">Quick Revision</option>
                  <option value="2m">2 Marks</option>
                  <option value="5m">5 Marks</option>
                  <option value="10m">10 Marks</option>
                  <option value="detailed">Detailed Explanation</option>
                </select>
              </div>
              <div>
                <label className="text-sm text-slate-300">Mode</label>
                <select className="select mt-1" value={answerMode} onChange={e=>setAnswerMode(e.target.value)}>
                  <option value="normal">Normal (Exam-ready)</option>
                  <option value="eli5">Explain Like I'm a Beginner</option>
                  <option value="simplify">Simplify This Answer</option>
                  <option value="examples">Give Real-World Examples</option>
                </select>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 mt-4">
              <button disabled={aLoading || !answerQ.trim()} onClick={() => genAnswer(answerQ, answerLen, answerMode)} className="btn-primary inline-flex items-center gap-2">
                {aLoading ? <Loader2 className="w-4 h-4 animate-spin"/> : <Sparkles className="w-4 h-4" />} Generate Answer
              </button>
              {answer && (
                <button className="btn-secondary inline-flex items-center gap-2" onClick={() => {
                  const text = `${answer.question}\n\nIntroduction:\n${answer.introduction}\n\nExplanation:\n${answer.explanation}\n\nKey Points:\n${(answer.points||[]).map((p:string,i:number)=>`${i+1}. ${p}`).join("\n")}\n\nConclusion:\n${answer.conclusion}`;
                  const u = new SpeechSynthesisUtterance(text);
                  window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
                }}><Volume2 className="w-4 h-4"/> Read Aloud</button>
              )}
            </div>
          </div>

          {answer && (
            <div className="glass rounded-3xl p-6 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="badge badge-purple">{answer.length}</span>
                {answer.grounded ? <span className="badge badge-green">Document-grounded</span> : <span className="badge badge-yellow">Limited source info</span>}
              </div>
              <h3 className="text-lg font-bold">{answer.question}</h3>
              <div>
                <h4 className="font-semibold text-purple-200 mb-1">Introduction</h4>
                <p className="text-slate-200 leading-relaxed">{answer.introduction}</p>
              </div>
              <div>
                <h4 className="font-semibold text-cyan-200 mb-1">Explanation</h4>
                <p className="text-slate-200 leading-relaxed whitespace-pre-wrap">{answer.explanation}</p>
              </div>
              {answer.points?.length > 0 && (
                <div>
                  <h4 className="font-semibold text-emerald-200 mb-1">Key Points</h4>
                  <ul className="list-disc pl-5 space-y-1 text-slate-200">{answer.points.map((p: string, i: number) => <li key={i}>{p}</li>)}</ul>
                </div>
              )}
              {answer.steps?.length > 0 && (
                <div>
                  <h4 className="font-semibold text-blue-200 mb-1">Steps / Working</h4>
                  <ol className="list-decimal pl-5 space-y-1 text-slate-200">{answer.steps.map((p: string, i: number) => <li key={i}>{p}</li>)}</ol>
                </div>
              )}
              {answer.example && <div><h4 className="font-semibold text-orange-200 mb-1">Example</h4><p className="text-slate-200">{answer.example}</p></div>}
              {answer.diagram && <div><h4 className="font-semibold text-pink-200 mb-1">Diagram / Flow (text)</h4><pre className="whitespace-pre-wrap bg-white/5 p-3 rounded-xl text-sm text-slate-200 border border-white/10">{answer.diagram}</pre></div>}
              {answer.advantages?.length > 0 && <div><h4 className="font-semibold text-green-200 mb-1">Advantages</h4><ul className="list-disc pl-5 text-slate-200">{answer.advantages.map((p:string,i:number)=><li key={i}>{p}</li>)}</ul></div>}
              {answer.disadvantages?.length > 0 && <div><h4 className="font-semibold text-red-200 mb-1">Disadvantages</h4><ul className="list-disc pl-5 text-slate-200">{answer.disadvantages.map((p:string,i:number)=><li key={i}>{p}</li>)}</ul></div>}
              <div><h4 className="font-semibold text-yellow-200 mb-1">Conclusion</h4><p className="text-slate-200">{answer.conclusion}</p></div>
              {answer.keywords?.length > 0 && (
                <div>
                  <h4 className="font-semibold text-slate-200 mb-2">Important Keywords</h4>
                  <div className="flex flex-wrap gap-2">{answer.keywords.map((k:string,i:number)=><span key={i} className="badge badge-yellow">{k}</span>)}</div>
                </div>
              )}
              {answer.examTip && <div className="p-3 rounded-xl bg-pink-500/10 border border-pink-500/20 text-sm"><span className="font-semibold text-pink-200">Exam tip:</span> <span className="text-slate-200">{answer.examTip}</span></div>}
              {answer.sourceRefs?.length > 0 && <div className="text-xs text-slate-400">Sources: {answer.sourceRefs.join(" • ")}</div>}
            </div>
          )}
        </div>
      )}

      {/* QUIZ */}
      {tab === "quiz" && (
        <div className="space-y-5">
          <div className="glass rounded-3xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold flex items-center gap-2"><Trophy className="w-5 h-5 text-amber-300" /> Document Quiz (15 Questions)</h2>
                <p className="text-sm text-slate-400 mt-1">Generated from this document only. Exactly 15 questions per quiz.</p>
              </div>
              <button onClick={genQuiz} disabled={quizLoading} className="btn-primary inline-flex items-center gap-2">
                {quizLoading ? <Loader2 className="w-4 h-4 animate-spin"/> : <Sparkles className="w-4 h-4" />} {quiz ? "Generate New Quiz" : "Challenge Me!"}
              </button>
            </div>
          </div>

          {quiz && !quizResult && (
            <div className="glass rounded-3xl p-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="text-sm text-slate-300">Question <span className="text-white font-semibold">{quizIdx + 1}</span> of {quiz.questions.length}</div>
                <div className="text-sm text-slate-400">{Math.round(((quizIdx + 1) / quiz.questions.length) * 100)}%</div>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden mb-5">
                <div className="h-full bg-gradient-to-r from-purple-500 via-pink-500 to-cyan-400" style={{ width: `${((quizIdx + 1) / quiz.questions.length) * 100}%` }} />
              </div>
              {quizQ && (
                <div>
                  <div className="flex flex-wrap gap-2 mb-3">
                    <span className="badge badge-blue">{quizQ.topic}</span>
                    <span className={`badge ${quizQ.difficulty === 'easy' ? 'badge-green' : quizQ.difficulty === 'medium' ? 'badge-yellow' : 'badge-pink'}`}>{quizQ.difficulty}</span>
                    <span className="badge badge-purple">{quizQ.format}</span>
                  </div>
                  <p className="text-lg font-semibold mb-4">{quizQ.question}</p>
                  <div className="space-y-2">
                    {quizQ.options.map((opt: any) => {
                      const selected = quizAnswers[quizQ.id] === opt.id;
                      return (
                        <button key={opt.id} onClick={() => setQuizAnswers(a => ({ ...a, [quizQ.id]: opt.id }))}
                          className={`w-full text-left p-3 rounded-xl border transition ${selected ? "border-purple-400 bg-purple-500/15" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"}`}>
                          <span className="font-semibold text-purple-200 mr-2">{opt.id}.</span>{opt.text}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between gap-3 mt-6">
                    <button onClick={() => setQuizIdx(i => Math.max(0, i - 1))} disabled={quizIdx === 0} className="btn-secondary !py-2 !px-4 text-sm">Previous</button>
                    {quizIdx < quiz.questions.length - 1 ? (
                      <button onClick={() => setQuizIdx(i => Math.min(quiz.questions.length - 1, i + 1))} className="btn-primary !py-2 !px-4 text-sm">Next</button>
                    ) : (
                      <button onClick={submitQuiz} className="btn-primary !py-2 !px-4 text-sm">Submit Quiz</button>
                    )}
                  </div>
                </div>
              )}
              <div className="mt-6 flex flex-wrap gap-2">
                {quiz.questions.map((q: any, i: number) => (
                  <button key={q.id} onClick={() => setQuizIdx(i)} className={`w-8 h-8 rounded-lg text-xs font-semibold border ${i === quizIdx ? "bg-purple-500/30 border-purple-400" : quizAnswers[q.id] ? "bg-emerald-500/15 border-emerald-400/30 text-emerald-200" : "bg-white/5 border-white/10 text-slate-400"}`}>{i+1}</button>
                ))}
              </div>
            </div>
          )}

          {quizResult && quiz && (
            <div className="space-y-5">
              <div className="glass rounded-3xl p-6 text-center">
                <div className="inline-flex items-center justify-center w-28 h-28 rounded-full bg-gradient-to-br from-purple-500/20 to-pink-500/20 border border-purple-400/30 mb-4">
                  <div>
                    <div className="text-3xl font-extrabold gradient-text">{quizResult.percentage}%</div>
                    <div className="text-xs text-slate-400">Score</div>
                  </div>
                </div>
                <h3 className="text-2xl font-bold">{quizResult.score} / {quizResult.total} correct</h3>
                <p className="text-slate-400 mt-2">
                  {quizResult.percentage >= 80 ? "Awesome work! You're exam-ready on most of this." : quizResult.percentage >= 50 ? "Good effort! A little revision will make this strong." : "Nice try — this is a great starting point. Review the explanations and try again."}
                </p>
                <div className="flex flex-wrap justify-center gap-3 mt-5">
                  <button onClick={() => { setQuizResult(null); setQuizAnswers({}); setQuizIdx(0); }} className="btn-secondary">Review / Retake Answers</button>
                  <button onClick={genQuiz} className="btn-primary">Generate Another Quiz</button>
                </div>
              </div>

              <div className="glass rounded-3xl p-6">
                <h3 className="font-bold text-lg mb-4">Review Answers</h3>
                <div className="space-y-3">
                  {quiz.questions.map((q: any, i: number) => {
                    const r = quizResult.results.find((x:any)=>x.questionId===q.id);
                    const selected = r?.selected;
                    const correct = r?.correct;
                    return (
                      <div key={q.id} className={`p-4 rounded-2xl border ${correct ? "bg-emerald-500/5 border-emerald-500/20" : "bg-red-500/5 border-red-500/20"}`}>
                        <div className="flex items-center gap-2 mb-2">
                          <span className={`badge ${correct ? "badge-green" : "badge-red"}`}>{correct ? "Correct" : "Incorrect"}</span>
                          <span className="text-xs text-slate-400">{q.topic}</span>
                        </div>
                        <p className="font-medium">{i+1}. {q.question}</p>
                        <p className="text-sm mt-2 text-slate-300"><span className="text-slate-400">Your answer:</span> {q.options.find((o:any)=>o.id===selected)?.text || "Not answered"}</p>
                        <p className="text-sm text-emerald-200"><span className="text-slate-400">Correct answer:</span> {q.options.find((o:any)=>o.id===q.correctOptionId)?.text}</p>
                        <p className="text-sm text-slate-400 mt-2">{q.explanation}</p>
                        {q.sourceRef && <p className="text-xs text-slate-500 mt-1">Source: {q.sourceRef}</p>}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* PODCAST */}
      {tab === "podcast" && (
        <div className="space-y-5">
          <div className="glass rounded-3xl p-6">
            <h2 className="text-xl font-bold flex items-center gap-2"><Headphones className="w-5 h-5 text-cyan-300" /> Listen & Learn (Podcast Notes)</h2>
            <p className="text-sm text-slate-400 mt-1 mb-4">Turn this document into a natural educational podcast script. Uses your browser's speech for playback (no key needed).</p>
            <div className="flex flex-wrap gap-3">
              <div>
                <label className="text-sm text-slate-300">Mode</label>
                <select className="select mt-1" value={podMode} onChange={e=>setPodMode(e.target.value as any)}>
                  <option value="solo">Solo Tutor</option>
                  <option value="two-person">Two-Person Podcast</option>
                </select>
              </div>
              <div>
                <label className="text-sm text-slate-300">Length</label>
                <select className="select mt-1" value={podStyle} onChange={e=>setPodStyle(e.target.value as any)}>
                  <option value="full">Full Podcast</option>
                  <option value="quick">Quick Revision</option>
                </select>
              </div>
            </div>
            <button onClick={genPodcast} disabled={podLoading} className="btn-primary mt-4 inline-flex items-center gap-2">
              {podLoading ? <Loader2 className="w-4 h-4 animate-spin"/> : <Headphones className="w-4 h-4" />} {podcast ? "Regenerate Podcast" : "Generate Podcast"}
            </button>
          </div>

          {podcast && (
            <div className="glass rounded-3xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="font-bold text-lg">{podcast.title}</h3>
                  <p className="text-sm text-slate-400">{podcast.mode} • ~{podcast.durationEstimateMinutes} min • {podcast.segments.length} segments</p>
                </div>
                <button onClick={speakPodcast} className="btn-secondary inline-flex items-center gap-2">
                  <Volume2 className="w-4 h-4" /> {speaking ? "Stop" : "Play (Browser TTS)"}
                </button>
              </div>
              <div className="space-y-3 max-h-[500px] overflow-auto pr-1 scrollbar-thin">
                {podcast.segments.map((s: any, i: number) => (
                  <div key={s.id || i} className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`badge ${s.speaker === 'A' ? 'badge-purple' : s.speaker === 'B' ? 'badge-blue' : 'badge-green'}`}>{s.speaker === 'A' ? 'Host A' : s.speaker === 'B' ? 'Host B' : 'Tutor'}</span>
                      <span className="text-xs text-slate-400">{s.chapter}</span>
                    </div>
                    <p className="text-slate-200 text-sm leading-relaxed">{s.text}</p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-500 mt-4">Tip: for higher-quality downloadable audio, configure a TTS provider in .env.local. Browser TTS works offline and is used by default.</p>
            </div>
          )}
        </div>
      )}

      {/* VISUAL */}
      {tab === "visual" && (
        <div className="space-y-5">
          <div className="glass rounded-3xl p-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold flex items-center gap-2"><Palette className="w-5 h-5 text-emerald-300" /> Rainbow Learning Studio</h2>
              <p className="text-sm text-slate-400 mt-1">Colour-coded notes, mind map, flowchart, and quick summary.</p>
            </div>
            <button onClick={genVisual} disabled={visLoading} className="btn-primary inline-flex items-center gap-2">
              {visLoading ? <Loader2 className="w-4 h-4 animate-spin"/> : <Sparkles className="w-4 h-4" />} {visual ? "Regenerate" : "Generate Visual Notes"}
            </button>
          </div>

          {visual && (
            <div className="space-y-5">
              <div className="grid md:grid-cols-2 gap-4">
                {visual.sections.map((s: any) => {
                  const colorMap: any = { purple:"border-purple-400/30 bg-purple-500/10", blue:"border-cyan-400/30 bg-cyan-500/10", green:"border-emerald-400/30 bg-emerald-500/10", orange:"border-orange-400/30 bg-orange-500/10", pink:"border-pink-400/30 bg-pink-500/10", yellow:"border-yellow-400/30 bg-yellow-500/10", red:"border-red-400/30 bg-red-500/10" };
                  const titleMap: any = { purple:"text-purple-200", blue:"text-cyan-200", green:"text-emerald-200", orange:"text-orange-200", pink:"text-pink-200", yellow:"text-yellow-200", red:"text-red-200" };
                  return (
                    <div key={s.id} className={`rounded-2xl p-5 border ${colorMap[s.color] || colorMap.purple}`}>
                      <h3 className={`font-bold mb-2 ${titleMap[s.color] || "text-white"}`}>{s.title}</h3>
                      <ul className="space-y-1.5 text-sm text-slate-200">
                        {s.points.map((p: string, i: number) => <li key={i} className="flex gap-2"><span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-current opacity-70 shrink-0"/> <span>{p}</span></li>)}
                      </ul>
                      {s.examTip && <p className="mt-3 text-xs text-slate-300"><span className="font-semibold">Exam tip:</span> {s.examTip}</p>}
                    </div>
                  );
                })}
              </div>

              <div className="grid lg:grid-cols-2 gap-5">
                <div className="glass rounded-3xl p-6">
                  <h3 className="font-bold mb-3 text-cyan-200">Mind Map</h3>
                  <MindMap node={visual.mindMap} />
                </div>
                <div className="glass rounded-3xl p-6">
                  <h3 className="font-bold mb-3 text-pink-200">Flowchart / Steps</h3>
                  <div className="space-y-3">
                    {visual.flowchart.map((f: any, i: number) => (
                      <div key={f.id || i} className="flex gap-3">
                        <div className="flex flex-col items-center">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-xs font-bold">{i+1}</div>
                          {i < visual.flowchart.length - 1 && <div className="w-px flex-1 bg-purple-400/30 my-1" />}
                        </div>
                        <div className="pb-3">
                          <div className="font-medium text-sm">{f.label}</div>
                          {f.detail && <div className="text-xs text-slate-400 mt-0.5">{f.detail}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {visual.quickSummary?.length > 0 && (
                <div className="glass rounded-3xl p-6">
                  <h3 className="font-bold mb-3 text-yellow-200">Quick Summary</h3>
                  <ul className="grid md:grid-cols-2 gap-2">
                    {visual.quickSummary.map((p: string, i: number) => <li key={i} className="text-sm text-slate-200 bg-white/5 rounded-xl p-3 border border-white/5">{p}</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* FLASHCARDS */}
      {tab === "flashcards" && (
        <div className="space-y-5">
          <div className="glass rounded-3xl p-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold flex items-center gap-2"><Layers className="w-5 h-5 text-violet-300" /> Flashcards</h2>
              <p className="text-sm text-slate-400 mt-1">Quick recall cards generated from your document.</p>
            </div>
            <button onClick={genFlashcards} disabled={fcLoading} className="btn-primary inline-flex items-center gap-2">
              {fcLoading ? <Loader2 className="w-4 h-4 animate-spin"/> : <Sparkles className="w-4 h-4" />} {fcSet ? "Regenerate" : "Generate Flashcards"}
            </button>
          </div>
          {fcSet && fcSet.cards?.length > 0 && (
            <div className="glass rounded-3xl p-6">
              <div className="text-sm text-slate-400 mb-3">Card {fcIndex + 1} of {fcSet.cards.length}</div>
              <button onClick={() => setFcFlipped(f=>!f)} className="w-full min-h-[220px] rounded-2xl border border-purple-400/20 bg-gradient-to-br from-purple-500/10 to-pink-500/10 p-8 text-left hover:border-purple-400/40 transition">
                <div className="text-xs uppercase tracking-wide text-slate-400 mb-3">{fcFlipped ? "Answer" : "Question"} • click to flip</div>
                <p className="text-xl font-semibold leading-relaxed">{fcFlipped ? fcSet.cards[fcIndex].back : fcSet.cards[fcIndex].front}</p>
                <p className="mt-4 text-xs text-slate-500">Topic: {fcSet.cards[fcIndex].topic}</p>
              </button>
              <div className="flex items-center justify-between mt-4">
                <button className="btn-secondary !py-2 !px-4" onClick={() => { setFcIndex(i => Math.max(0, i-1)); setFcFlipped(false); }}>Previous</button>
                <button className="btn-primary !py-2 !px-4" onClick={() => { setFcIndex(i => Math.min(fcSet.cards.length-1, i+1)); setFcFlipped(false); }}>Next</button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* CHAT */}
      {tab === "chat" && (
        <div className="glass rounded-3xl p-6">
          <h2 className="text-xl font-bold flex items-center gap-2 mb-1"><MessageSquare className="w-5 h-5 text-cyan-300" /> Ask Your Document</h2>
          <p className="text-sm text-slate-400 mb-4">Ask questions and get answers grounded in this document.</p>
          <div className="space-y-3 max-h-[420px] overflow-auto pr-1 scrollbar-thin mb-4">
            {chat.length === 0 && <div className="text-sm text-slate-400 bg-white/5 border border-white/10 rounded-2xl p-4">Try: "Explain the main concept in simple terms" or "Give me 5 important exam points from this document."</div>}
            {chat.map((m, i) => (
              <div key={i} className={`p-3 rounded-2xl text-sm ${m.role === "user" ? "bg-purple-500/15 border border-purple-400/20 ml-8" : "bg-white/5 border border-white/10 mr-8"}`}>
                <div className="text-[11px] text-slate-400 mb-1">{m.role === "user" ? "You" : "StudSmartDude"}</div>
                <div className="whitespace-pre-wrap leading-relaxed">{m.content}</div>
                {m.sourceRefs && m.sourceRefs.length > 0 && <div className="text-[11px] text-slate-500 mt-2">Sources: {m.sourceRefs.join(", ")}</div>}
              </div>
            ))}
            {chatLoading && <div className="text-sm text-slate-400 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin"/> Thinking...</div>}
          </div>
          <div className="flex gap-2">
            <input className="input" value={chatInput} onChange={e=>setChatInput(e.target.value)} placeholder="Ask about this document..." onKeyDown={e=>{ if(e.key==="Enter") sendChat(); }} />
            <button onClick={sendChat} disabled={chatLoading} className="btn-primary !px-4"><Send className="w-4 h-4" /></button>
          </div>
        </div>
      )}
    </div>
  );
}

function MindMap({ node, depth = 0 }: { node: any; depth?: number }) {
  if (!node) return null;
  const colors = ["border-purple-400/40 bg-purple-500/10", "border-cyan-400/40 bg-cyan-500/10", "border-pink-400/40 bg-pink-500/10", "border-emerald-400/40 bg-emerald-500/10"];
  return (
    <div className={depth === 0 ? "" : "ml-4 mt-2 pl-3 border-l border-white/10"}>
      <div className={`inline-block px-3 py-1.5 rounded-xl border text-sm ${colors[depth % colors.length]}`}>{node.label}</div>
      {node.children && node.children.length > 0 && (
        <div className="mt-1 space-y-1">
          {node.children.map((c: any, i: number) => <MindMap key={i} node={c} depth={depth + 1} />)}
        </div>
      )}
    </div>
  );
}

export default function DocumentWorkspace() {
  return <Suspense fallback={<div className="p-8 text-slate-400 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin"/> Loading workspace...</div>}><DocumentWorkspaceInner /></Suspense>;
} 