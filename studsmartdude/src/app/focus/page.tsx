"use client";
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/AppShell";
import { Timer, Play, Pause, RotateCcw, Coffee, Brain, CheckCircle2 } from "lucide-react";

export default function FocusPage() {
  const { settings, setSettings } = useApp();
  const [minutes, setMinutes] = useState(settings.focusDefaultMinutes || 25);
  const [secondsLeft, setSecondsLeft] = useState((settings.focusDefaultMinutes || 25) * 60);
  const [running, setRunning] = useState(false);
  const [mode, setMode] = useState<"focus" | "break">("focus");
  const [sessions, setSessions] = useState(0);
  const intervalRef = useRef<any>(null);

  useEffect(() => { setSecondsLeft(minutes * 60); }, [minutes]);

  useEffect(() => {
    if (!running) return;
    intervalRef.current = setInterval(() => {
      setSecondsLeft(s => {
        if (s <= 1) {
          clearInterval(intervalRef.current);
          setRunning(false);
          if (mode === "focus") {
            setSessions(n => n + 1);
            // award xp
            fetch("/api/progress", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ addXp: 20, studyMinutes: minutes, task: `focus-${new Date().toISOString().slice(0,10)}-${minutes}` }) }).catch(()=>{});
            setMode("break");
            setMinutes(5);
            return 5 * 60;
          } else {
            setMode("focus");
            setMinutes(settings.focusDefaultMinutes || 25);
            return (settings.focusDefaultMinutes || 25) * 60;
          }
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(intervalRef.current);
  }, [running, mode]);

  const total = minutes * 60;
  const progressPct = total > 0 ? ((total - secondsLeft) / total) * 100 : 0;
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");
  const radius = 88;
  const circ = 2 * Math.PI * radius;
  const dash = (progressPct / 100) * circ;

  const setPreset = (m: number) => { setRunning(false); setMode("focus"); setMinutes(m); setSecondsLeft(m*60); setSettings({ focusDefaultMinutes: m as any }); };

  return (
    <div className="space-y-5">
      <div className="glass rounded-3xl p-6">
        <h1 className="text-2xl md:text-3xl font-extrabold flex items-center gap-2"><Timer className="w-7 h-7 text-purple-300"/> Focus Mode</h1>
        <p className="text-slate-400 mt-1">A calm, distraction-free study timer. Pick a session length and focus on one thing at a time.</p>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <div className="glass rounded-3xl p-8 flex flex-col items-center justify-center">
          <div className="mb-4 flex gap-2">
            {[15,25,45].map(m => (
              <button key={m} onClick={()=>setPreset(m)} className={`px-4 py-2 rounded-xl text-sm font-semibold border transition ${minutes===m && mode==="focus" ? "bg-purple-500/20 border-purple-400/40 text-white" : "bg-white/5 border-white/10 text-slate-300"}`}>{m} min</button>
            ))}
            <button onClick={()=>{ setRunning(false); setMode("break"); setMinutes(5); setSecondsLeft(5*60); }} className={`px-4 py-2 rounded-xl text-sm font-semibold border transition ${mode==="break" ? "bg-cyan-500/20 border-cyan-400/40 text-white" : "bg-white/5 border-white/10 text-slate-300"}`}>Break</button>
          </div>

          <div className="relative w-56 h-56 my-4">
            <svg viewBox="0 0 200 200" className="w-full h-full -rotate-90">
              <circle cx="100" cy="100" r={radius} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="10" />
              <circle cx="100" cy="100" r={radius} fill="none" stroke="url(#g1)" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${dash} ${circ-dash}`} />
              <defs>
                <linearGradient id="g1" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#A855F7" />
                  <stop offset="100%" stopColor="#EC4899" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="text-4xl font-extrabold tracking-tight">{mm}:{ss}</div>
              <div className="text-sm text-slate-400 mt-1">{mode === "focus" ? "Focus time" : "Break time"}</div>
            </div>
          </div>

          <div className="flex gap-3">
            <button onClick={()=>setRunning(r=>!r)} className="btn-primary inline-flex items-center gap-2">
              {running ? <Pause className="w-4 h-4"/> : <Play className="w-4 h-4"/>} {running ? "Pause" : "Start"}
            </button>
            <button onClick={()=>{ setRunning(false); setSecondsLeft(minutes*60); }} className="btn-secondary inline-flex items-center gap-2"><RotateCcw className="w-4 h-4"/> Reset</button>
          </div>
          <p className="text-sm text-slate-400 mt-4">Sessions completed today: <span className="text-white font-semibold">{sessions}</span></p>
        </div>

        <div className="space-y-4">
          <div className="glass rounded-3xl p-6">
            <h3 className="font-bold mb-3 flex items-center gap-2"><Brain className="w-5 h-5 text-pink-300"/> How to use Focus Mode</h3>
            <ul className="space-y-2 text-sm text-slate-300">
              <li className="flex gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-300 mt-0.5 shrink-0"/> Pick one small task (e.g., "revise Module 1 definitions").</li>
              <li className="flex gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-300 mt-0.5 shrink-0"/> Start a 25-minute focus session.</li>
              <li className="flex gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-300 mt-0.5 shrink-0"/> When the timer ends, take a 5-minute break.</li>
              <li className="flex gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-300 mt-0.5 shrink-0"/> Repeat. Small steps beat cramming.</li>
            </ul>
          </div>
          <div className="glass rounded-3xl p-6">
            <h3 className="font-bold mb-3 flex items-center gap-2"><Coffee className="w-5 h-5 text-amber-300"/> Gentle reminders</h3>
            <p className="text-sm text-slate-300">It's okay to go slow. Progress counts even when it's small. If you feel overwhelmed, switch to a 15-minute session and study just one topic.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
