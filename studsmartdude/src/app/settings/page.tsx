"use client";
import { useApp } from "@/components/AppShell";
import { Settings, Shield, Palette, Type, Eye, Sparkles } from "lucide-react";

export default function SettingsPage() {
  const { settings, setSettings, aiLabel, aiConfigured } = useApp();

  return (
    <div className="space-y-5">
      <div className="glass rounded-3xl p-6">
        <h1 className="text-2xl md:text-3xl font-extrabold flex items-center gap-2"><Settings className="w-7 h-7 text-purple-300"/> Settings</h1>
        <p className="text-slate-400 mt-1">Make StudSmartDude comfortable for you. All preferences are saved in your browser.</p>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <div className="glass rounded-3xl p-6 space-y-4">
          <h2 className="font-bold flex items-center gap-2"><Palette className="w-5 h-5 text-pink-300"/> Appearance</h2>
          <div className="flex items-center justify-between gap-4">
            <div><div className="font-medium">Theme</div><div className="text-sm text-slate-400">Dark or light mode</div></div>
            <select className="select !w-auto" value={settings.theme} onChange={e=>setSettings({ theme: e.target.value as any })}>
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </select>
          </div>
          <div className="flex items-center justify-between gap-4">
            <div><div className="font-medium">Animation intensity</div><div className="text-sm text-slate-400">Reduce motion if it feels distracting</div></div>
            <select className="select !w-auto" value={settings.animationIntensity} onChange={e=>setSettings({ animationIntensity: e.target.value as any })}>
              <option value="full">Full</option>
              <option value="low">Low</option>
              <option value="off">Off</option>
            </select>
          </div>
          <div className="flex items-center justify-between gap-4">
            <div><div className="font-medium">Reduced motion</div><div className="text-sm text-slate-400">Minimizes animations/transitions</div></div>
            <Toggle checked={settings.reducedMotion} onChange={v=>setSettings({ reducedMotion: v })} />
          </div>
          <div className="flex items-center justify-between gap-4">
            <div><div className="font-medium">High contrast</div><div className="text-sm text-slate-400">Improves readability</div></div>
            <Toggle checked={settings.highContrast} onChange={v=>setSettings({ highContrast: v })} />
          </div>
        </div>

        <div className="glass rounded-3xl p-6 space-y-4">
          <h2 className="font-bold flex items-center gap-2"><Type className="w-5 h-5 text-cyan-300"/> Reading & Accessibility</h2>
          <div className="flex items-center justify-between gap-4">
            <div><div className="font-medium">Font size</div><div className="text-sm text-slate-400">Make text easier to read</div></div>
            <select className="select !w-auto" value={settings.fontSize} onChange={e=>setSettings({ fontSize: e.target.value as any })}>
              <option value="small">Small</option>
              <option value="medium">Medium</option>
              <option value="large">Large</option>
              <option value="xlarge">Extra large</option>
            </select>
          </div>
          <div className="flex items-center justify-between gap-4">
            <div><div className="font-medium">Dyslexia-friendly font</div><div className="text-sm text-slate-400">Uses a simpler font with more spacing</div></div>
            <Toggle checked={settings.dyslexiaFont} onChange={v=>setSettings({ dyslexiaFont: v })} />
          </div>
          <div className="flex items-center justify-between gap-4">
            <div><div className="font-medium">Default focus session</div><div className="text-sm text-slate-400">Used by Focus Mode</div></div>
            <select className="select !w-auto" value={settings.focusDefaultMinutes} onChange={e=>setSettings({ focusDefaultMinutes: Number(e.target.value) as any })}>
              <option value={15}>15 minutes</option>
              <option value={25}>25 minutes</option>
              <option value={45}>45 minutes</option>
            </select>
          </div>
        </div>

        <div className="glass rounded-3xl p-6 space-y-4">
          <h2 className="font-bold flex items-center gap-2"><Sparkles className="w-5 h-5 text-yellow-300"/> AI & Audio</h2>
          <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
            <div className="flex items-center gap-2 mb-1">
              <span className={`w-2.5 h-2.5 rounded-full ${aiConfigured ? "bg-emerald-400" : "bg-amber-400"}`} />
              <span className="font-medium">{aiConfigured ? "AI provider connected" : "Grounded offline mode"}</span>
            </div>
            <p className="text-sm text-slate-400">{aiLabel}</p>
            {!aiConfigured && (
              <p className="text-sm text-amber-200/90 mt-2">To enable richer AI phrasing, copy <code className="bg-white/10 px-1 rounded">.env.example</code> to <code className="bg-white/10 px-1 rounded">.env.local</code>, set <code className="bg-white/10 px-1 rounded">AI_PROVIDER</code> and your API key, then restart the dev server.</p>
            )}
          </div>
          <div className="text-sm text-slate-400">
            <p><span className="text-slate-200 font-medium">TTS:</span> Browser speech synthesis is used by default for "Read Aloud" and podcast playback. You can configure a server TTS provider in <code className="bg-white/10 px-1 rounded">.env.local</code>.</p>
          </div>
        </div>

        <div className="glass rounded-3xl p-6 space-y-4">
          <h2 className="font-bold flex items-center gap-2"><Shield className="w-5 h-5 text-emerald-300"/> Privacy & Data</h2>
          <ul className="space-y-2 text-sm text-slate-300">
            <li>• No signup, no login, no account.</li>
            <li>• Uploaded documents and generated study content are stored locally in the app's <code className="bg-white/10 px-1 rounded">data/</code> folder on this machine.</li>
            <li>• Preferences (theme, font size, accessibility) are saved in your browser localStorage.</li>
            <li>• You can delete any document and its generated content from the Documents page.</li>
            <li>• If you configure an external AI provider, relevant document excerpts are sent to that provider to generate responses. Use <code className="bg-white/10 px-1 rounded">AI_PROVIDER=heuristic</code> for fully local processing.</li>
          </ul>
          <p className="text-xs text-slate-500">VTU question predictions are AI-generated practice questions based on your materials. They are not guaranteed exam questions.</p>
        </div>
      </div>
    </div>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button onClick={() => onChange(!checked)} className={`w-12 h-7 rounded-full p-1 transition ${checked ? "bg-purple-500" : "bg-white/15"}`} aria-pressed={checked}>
      <span className={`block w-5 h-5 rounded-full bg-white transition-transform ${checked ? "translate-x-5" : ""}`} />
    </button>
  );
}
