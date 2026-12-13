"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, FileText, Brain, Trophy, Headphones, Palette, Layers,
  Timer, Settings, Sparkles, Menu, X, GraduationCap, Moon, Sun, ChevronRight
} from "lucide-react";

type SettingsState = {
  theme: "dark" | "light";
  fontSize: "small" | "medium" | "large" | "xlarge";
  dyslexiaFont: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  focusDefaultMinutes: 25;
  animationIntensity: "full" | "low" | "off";
};

const defaultSettings: SettingsState = {
  theme: "dark",
  fontSize: "medium",
  dyslexiaFont: false,
  reducedMotion: false,
  highContrast: false,
  focusDefaultMinutes: 25,
  animationIntensity: "full",
};

type AppContextType = {
  settings: SettingsState;
  setSettings: (s: Partial<SettingsState>) => void;
  aiLabel: string;
  aiConfigured: boolean;
  refreshKey: number;
  bumpRefresh: () => void;
};

const AppContext = createContext<AppContextType | null>(null);
export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppShell");
  return ctx;
}

const nav = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/documents", label: "My Documents", icon: FileText },
  { href: "/questions", label: "VTU Questions", icon: Brain },
  { href: "/quiz", label: "Quiz Arena", icon: Trophy },
  { href: "/podcast", label: "Listen & Learn", icon: Headphones },
  { href: "/rainbow", label: "Rainbow Notes", icon: Palette },
  { href: "/flashcards", label: "Flashcards", icon: Layers },
  { href: "/focus", label: "Focus Mode", icon: Timer },
  { href: "/settings", label: "Settings", icon: Settings },
];

function fontSizePx(size: SettingsState["fontSize"]) {
  switch (size) {
    case "small": return "15px";
    case "large": return "18px";
    case "xlarge": return "20px";
    default: return "16px";
  }
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [settings, setSettingsState] = useState<SettingsState>(defaultSettings);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [aiLabel, setAiLabel] = useState("Checking AI mode...");
  const [aiConfigured, setAiConfigured] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("ssd_settings");
      if (raw) setSettingsState({ ...defaultSettings, ...JSON.parse(raw) });
    } catch {}
  }, []);

  useEffect(() => {
    try { localStorage.setItem("ssd_settings", JSON.stringify(settings)); } catch {}
    const root = document.documentElement;
    const body = document.body;
    root.classList.toggle("light", settings.theme === "light");
    root.classList.toggle("dark", settings.theme !== "light");
    body.classList.toggle("dyslexia-font", settings.dyslexiaFont);
    body.classList.toggle("reduced-motion", settings.reducedMotion || settings.animationIntensity === "off");
    body.classList.toggle("high-contrast", settings.highContrast);
    root.style.fontSize = fontSizePx(settings.fontSize);
  }, [settings]);

  useEffect(() => {
    fetch("/api/config").then(r => r.json()).then(d => {
      setAiLabel(d?.ai?.label || "Offline mode");
      setAiConfigured(!!d?.ai?.configured);
    }).catch(() => { setAiLabel("Offline mode"); setAiConfigured(false); });
  }, []);

  useEffect(() => { setMobileOpen(false); }, [pathname]);

  const setSettings = (patch: Partial<SettingsState>) => setSettingsState(prev => ({ ...prev, ...patch }));
  const value = useMemo(() => ({ settings, setSettings, aiLabel, aiConfigured, refreshKey, bumpRefresh: () => setRefreshKey(k=>k+1) }), [settings, aiLabel, aiConfigured, refreshKey]);

  return (
    <AppContext.Provider value={value}>
      <div className="min-h-screen relative">
        <div className="app-bg" />
        {/* floating blobs */}
        {settings.animationIntensity !== "off" && !settings.reducedMotion && (
          <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
            <div className="absolute top-20 left-[10%] w-72 h-72 rounded-full bg-purple-500/10 blur-3xl animate-float" />
            <div className="absolute top-40 right-[10%] w-80 h-80 rounded-full bg-cyan-400/10 blur-3xl animate-float-slow" />
            <div className="absolute bottom-20 left-[30%] w-96 h-96 rounded-full bg-pink-500/10 blur-3xl animate-float" />
          </div>
        )}

        <div className="flex min-h-screen">
          {/* Sidebar */}
          <aside className={`desktop-only w-[270px] shrink-0 p-4 sticky top-0 h-screen`}>
            <div className="glass rounded-3xl h-full p-4 flex flex-col overflow-y-auto scrollbar-thin">
              <Link href="/" className="flex items-center gap-3 px-2 py-3 mb-4">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-purple-500 via-pink-500 to-cyan-400 flex items-center justify-center shadow-glow">
                  <GraduationCap className="w-6 h-6 text-white" />
                </div>
                <div>
                  <div className="font-extrabold text-lg leading-tight gradient-text">StudSmartDude</div>
                  <div className="text-[11px] text-slate-400">Learn smarter. Score better.</div>
                </div>
              </Link>

              <nav className="space-y-1 flex-1">
                {nav.map((item) => {
                  const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
                  const Icon = item.icon;
                  return (
                    <Link key={item.href} href={item.href}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all group ${active ? "bg-gradient-to-r from-purple-500/20 to-pink-500/20 text-white border border-purple-500/30" : "text-slate-300 hover:bg-white/5 hover:text-white border border-transparent"}`}>
                      <Icon className={`w-5 h-5 ${active ? "text-purple-300" : "text-slate-400 group-hover:text-purple-300"}`} />
                      <span className="font-medium text-sm">{item.label}</span>
                      {active && <ChevronRight className="w-4 h-4 ml-auto text-purple-300" />}
                    </Link>
                  );
                })}
              </nav>

              <div className="mt-4 p-3 rounded-2xl bg-white/5 border border-white/10">
                <div className="flex items-center gap-2 text-xs text-slate-300 mb-1">
                  <Sparkles className="w-3.5 h-3.5 text-yellow-300" />
                  <span className="font-semibold">AI Mode</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">{aiLabel}</p>
                {!aiConfigured && <p className="text-[11px] text-amber-300/90 mt-1">Tip: add an API key in .env.local for richer answers.</p>}
              </div>
            </div>
          </aside>

          {/* Main */}
          <div className="flex-1 min-w-0">
            {/* Top bar */}
            <header className="sticky top-0 z-30 px-4 md:px-6 py-3">
              <div className="glass rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button className="mobile-only p-2 rounded-xl bg-white/5 border border-white/10" onClick={() => setMobileOpen(v=>!v)} aria-label="Open menu">
                    {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                  </button>
                  <div className="mobile-only flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
                      <GraduationCap className="w-4 h-4 text-white" />
                    </div>
                    <span className="font-bold gradient-text">StudSmartDude</span>
                  </div>
                  <div className="desktop-only">
                    <p className="text-sm text-slate-400">Your AI-powered VTU study workspace</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs text-slate-300">
                    <span className={`w-2 h-2 rounded-full ${aiConfigured ? "bg-emerald-400" : "bg-amber-400"}`} />
                    {aiConfigured ? "AI connected" : "Grounded offline mode"}
                  </div>
                  <button
                    onClick={() => setSettings({ theme: settings.theme === "dark" ? "light" : "dark" })}
                    className="p-2.5 rounded-xl bg-white/5 border border-white/10 hover:border-purple-400/40 transition"
                    aria-label="Toggle theme"
                    title="Toggle theme"
                  >
                    {settings.theme === "dark" ? <Sun className="w-4 h-4 text-yellow-300" /> : <Moon className="w-4 h-4 text-purple-600" />}
                  </button>
                  <Link href="/focus" className="btn-primary !py-2 !px-3 text-sm hidden sm:inline-flex items-center gap-2">
                    <Timer className="w-4 h-4" /> Focus
                  </Link>
                </div>
              </div>

              {/* Mobile menu */}
              {mobileOpen && (
                <div className="mobile-only mt-2 glass rounded-2xl p-3">
                  <div className="grid grid-cols-2 gap-2">
                    {nav.map((item) => {
                      const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
                      const Icon = item.icon;
                      return (
                        <Link key={item.href} href={item.href}
                          className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm ${active ? "bg-purple-500/20 text-white border border-purple-500/30" : "bg-white/5 text-slate-300 border border-white/5"}`}>
                          <Icon className="w-4 h-4" />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </header>

            <main className="px-4 md:px-6 pb-24 md:pb-8">
              {children}
            </main>
          </div>
        </div>

        {/* Mobile bottom nav */}
        <nav className="mobile-only fixed bottom-0 left-0 right-0 z-40 p-2">
          <div className="glass rounded-2xl px-2 py-2 flex justify-around items-center">
            {[
              { href: "/", icon: LayoutDashboard, label: "Home" },
              { href: "/documents", icon: FileText, label: "Docs" },
              { href: "/quiz", icon: Trophy, label: "Quiz" },
              { href: "/podcast", icon: Headphones, label: "Audio" },
              { href: "/focus", icon: Timer, label: "Focus" },
            ].map(item => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link key={item.href} href={item.href} className={`flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl ${active ? "text-purple-300" : "text-slate-400"}`}>
                  <Icon className="w-5 h-5" />
                  <span className="text-[10px]">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </AppContext.Provider>
  );
}
