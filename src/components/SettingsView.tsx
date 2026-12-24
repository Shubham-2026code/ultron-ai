"use client";

import { useRef, useState } from "react";
import {
  Brain,
  Download,
  KeyRound,
  LogOut,
  Mic,
  Plus,
  Puzzle,
  ShieldAlert,
  Smartphone,
  Trash2,
  Upload,
  Volume2,
} from "lucide-react";
import type {
  AppConfigStatus,
  MemoryFact,
  MemoryState,
  ResponseLanguage,
  UltronPlugin,
} from "@/lib/types";

interface SettingsViewProps {
  memory: MemoryState;
  onUpdateMemory: (next: MemoryState) => void;
  wakeEnabled: boolean;
  onToggleWake: () => void;
  autoSpeak: boolean;
  onToggleAutoSpeak: () => void;
  onTestVoice: () => void;
  status: AppConfigStatus | null;
  onRefreshStatus: () => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

export default function SettingsView({
  memory,
  onUpdateMemory,
  wakeEnabled,
  onToggleWake,
  autoSpeak,
  onToggleAutoSpeak,
  onTestVoice,
  status,
  onRefreshStatus,
  canInstallPwa,
  onInstallPwa,
}: SettingsViewProps) {
  const [factInput, setFactInput] = useState("");
  const [factCat, setFactCat] = useState<MemoryFact["category"]>("note");
  const [plgName, setPlgName] = useState("");
  const [plgTrigger, setPlgTrigger] = useState("");
  const [plgInstr, setPlgInstr] = useState("");
  const importRef = useRef<HTMLInputElement | null>(null);

  const addFact = (e: React.FormEvent) => {
    e.preventDefault();
    const text = factInput.trim();
    if (!text) return;
    onUpdateMemory({
      ...memory,
      facts: [
        ...memory.facts,
        { id: `fact_${Date.now()}`, text, category: factCat, createdAt: new Date().toISOString() },
      ],
    });
    setFactInput("");
  };

  const addPlugin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!plgName.trim() || !plgInstr.trim()) return;
    const plugin: UltronPlugin = {
      id: `plg_${Date.now()}`,
      name: plgName.trim(),
      trigger: plgTrigger.trim() || plgName.trim().toLowerCase(),
      description: plgInstr.trim().slice(0, 100),
      instructions: plgInstr.trim(),
      enabled: true,
      createdAt: new Date().toISOString(),
    };
    onUpdateMemory({ ...memory, plugins: [...memory.plugins, plugin] });
    setPlgName("");
    setPlgTrigger("");
    setPlgInstr("");
  };

  const exportMemory = () => {
    const blob = new Blob([JSON.stringify(memory, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ultron-memory-v2.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const importMemory = async (file: File) => {
    try {
      const txt = await file.text();
      const parsed = JSON.parse(txt) as Partial<MemoryState>;
      onUpdateMemory({ ...memory, ...parsed });
    } catch {
      // ignore invalid file
    }
  };

  const disconnectGoogle = async () => {
    await fetch("/api/auth/google/logout", { method: "POST" });
    onRefreshStatus();
  };

  return (
    <div className="section-view">
      <div>
        <h1 className="page-title">Settings</h1>
        <p className="page-subtitle">
          Persistent Memory, Plugins, Voice AI, Proactive 2.0 & Companion Bridge.
        </p>
      </div>

      {/* Persistent Memory */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <Brain size={17} /> Persistent Memory
          </div>
          <span className={`badge ${memory.enabled ? "ok" : "off"}`}>
            {memory.enabled ? "ON" : "OFF"}
          </span>
        </div>

        <div className="toggle-row">
          <div className="toggle-info">
            <span className="toggle-label">Remember across sessions</span>
            <span className="toggle-sub">Name, city, projects, niche & saved facts</span>
          </div>
          <button
            type="button"
            className={`switch ${memory.enabled ? "on" : ""}`}
            onClick={() => onUpdateMemory({ ...memory, enabled: !memory.enabled })}
            aria-label="Toggle persistent memory"
          >
            <span className="switch-thumb" />
          </button>
        </div>

        <div className="row">
          <div className="field flex-1">
            <label htmlFor="mem-name">Your Name</label>
            <input
              id="mem-name"
              className="input"
              value={memory.name}
              onChange={(e) => onUpdateMemory({ ...memory, name: e.target.value })}
              placeholder="Shubham"
            />
          </div>
          <div className="field flex-1">
            <label htmlFor="mem-city">City (Weather)</label>
            <input
              id="mem-city"
              className="input"
              value={memory.city}
              onChange={(e) => onUpdateMemory({ ...memory, city: e.target.value })}
              placeholder="Mumbai"
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="mem-niche">Channel / Niche</label>
          <input
            id="mem-niche"
            className="input"
            value={memory.niche}
            onChange={(e) => onUpdateMemory({ ...memory, niche: e.target.value })}
            placeholder="AI Tools & Tech Shorts"
          />
        </div>

        <div className="field">
          <label htmlFor="mem-projects">Active Projects (Proactive 2.0)</label>
          <input
            id="mem-projects"
            className="input"
            value={memory.projects}
            onChange={(e) => onUpdateMemory({ ...memory, projects: e.target.value })}
            placeholder="Ultron AI, Next YouTube series…"
          />
        </div>

        <div className="field">
          <label htmlFor="mem-lang">Response Language</label>
          <select
            id="mem-lang"
            className="select"
            value={memory.language}
            onChange={(e) =>
              onUpdateMemory({ ...memory, language: e.target.value as ResponseLanguage })
            }
          >
            <option value="hinglish">Hinglish (Hindi + English)</option>
            <option value="english">English</option>
            <option value="hindi">Hindi</option>
          </select>
        </div>

        {memory.pendingSessionSummary && (
          <div className="mini-item">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className="mini-item-title">Session Memory (Next Morning)</span>
              <button
                type="button"
                className="msg-replay"
                onClick={() =>
                  onUpdateMemory({ ...memory, pendingSessionSummary: null })
                }
              >
                Clear
              </button>
            </div>
            <div className="mini-item-sub">{memory.pendingSessionSummary.summary}</div>
          </div>
        )}

        <form className="field" onSubmit={addFact}>
          <label htmlFor="new-fact-input">Saved Facts ({memory.facts.length})</label>
          <div className="row">
            <input
              id="new-fact-input"
              className="input flex-1"
              value={factInput}
              onChange={(e) => setFactInput(e.target.value)}
              placeholder="e.g. Post reels at 7 PM"
            />
            <select
              className="select"
              style={{ width: 92 }}
              value={factCat}
              onChange={(e) => setFactCat(e.target.value as MemoryFact["category"])}
            >
              <option value="note">Note</option>
              <option value="project">Project</option>
              <option value="goal">Goal</option>
              <option value="youtube">YouTube</option>
              <option value="preference">Pref</option>
            </select>
            <button type="submit" className="btn btn-primary btn-sm">
              <Plus size={15} />
            </button>
          </div>
        </form>

        {memory.facts.length > 0 && (
          <div className="mini-list">
            {memory.facts.map((f) => (
              <div key={f.id} className="fact-item">
                <div>
                  <span className="fact-cat">{f.category}</span>
                  <span>{f.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateMemory({
                      ...memory,
                      facts: memory.facts.filter((x) => x.id !== f.id),
                    })
                  }
                >
                  <Trash2 size={14} color="#a69599" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="row">
          <button type="button" className="btn btn-secondary btn-sm" onClick={exportMemory}>
            <Download size={13} /> Export JSON
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => importRef.current?.click()}
          >
            <Upload size={13} /> Import JSON
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".json"
            className="hidden-file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importMemory(f);
            }}
          />
        </div>

        <div className="toast-banner warn" style={{ margin: 0 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5 }}>
            <ShieldAlert size={14} /> Do not store passwords or bank details in memory.
          </span>
        </div>
      </section>

      {/* Plugin System */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <Puzzle size={17} /> Plugin System (Custom Skills)
          </div>
          <span className="badge ok">{memory.plugins.filter((p) => p.enabled).length} Active</span>
        </div>
        <div className="mini-list">
          {memory.plugins.map((plg) => (
            <div key={plg.id} className="fact-item">
              <div style={{ flex: 1 }}>
                <div className="mini-item-title">{plg.name}</div>
                <div className="mini-item-sub">Trigger: &quot;{plg.trigger}&quot;</div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className={`switch ${plg.enabled ? "on" : ""}`}
                  style={{ width: 38, height: 22 }}
                  onClick={() =>
                    onUpdateMemory({
                      ...memory,
                      plugins: memory.plugins.map((x) =>
                        x.id === plg.id ? { ...x, enabled: !x.enabled } : x
                      ),
                    })
                  }
                >
                  <span
                    className="switch-thumb"
                    style={{
                      width: 16,
                      height: 16,
                      transform: plg.enabled ? "translateX(16px)" : "translateX(0)",
                    }}
                  />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateMemory({
                      ...memory,
                      plugins: memory.plugins.filter((x) => x.id !== plg.id),
                    })
                  }
                >
                  <Trash2 size={14} color="#a69599" />
                </button>
              </div>
            </div>
          ))}
        </div>
        <form className="field" onSubmit={addPlugin}>
          <label>Teach New Skill</label>
          <div className="row">
            <input
              className="input flex-1"
              value={plgName}
              onChange={(e) => setPlgName(e.target.value)}
              placeholder="Skill name"
            />
            <input
              className="input flex-1"
              value={plgTrigger}
              onChange={(e) => setPlgTrigger(e.target.value)}
              placeholder="Trigger phrase"
            />
          </div>
          <textarea
            className="textarea"
            style={{ marginTop: 6 }}
            value={plgInstr}
            onChange={(e) => setPlgInstr(e.target.value)}
            placeholder="Instructions Ultron should follow on every launch…"
          />
          <button type="submit" className="btn btn-primary btn-sm" style={{ marginTop: 6 }}>
            <Plus size={14} /> Add Plugin
          </button>
        </form>
      </section>

      {/* Voice, Affective Dialog & Proactive 2.0 */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <Mic size={17} /> Voice & Intelligence
          </div>
        </div>
        {[
          {
            label: 'Wake phrase "Hey Ultron"',
            sub: "Chrome Android/Desktop over HTTPS",
            on: wakeEnabled,
            toggle: onToggleWake,
          },
          {
            label: "Auto-speak responses",
            sub: "ElevenLabs TTS + browser voice fallback",
            on: autoSpeak,
            toggle: onToggleAutoSpeak,
          },
          {
            label: "Affective Dialog",
            sub: "Detects emotion/urgency & adapts reply tone",
            on: memory.affectiveDialog,
            toggle: () =>
              onUpdateMemory({ ...memory, affectiveDialog: !memory.affectiveDialog }),
          },
          {
            label: "Proactive Audio Gate",
            sub: "Ignores short filler chatter in wake mode",
            on: memory.proactiveAudioGate,
            toggle: () =>
              onUpdateMemory({
                ...memory,
                proactiveAudioGate: !memory.proactiveAudioGate,
              }),
          },
          {
            label: "Proactive 2.0 Check-ins",
            sub: "Time-of-day greetings + next-morning recall",
            on: memory.proactiveEnabled,
            toggle: () =>
              onUpdateMemory({ ...memory, proactiveEnabled: !memory.proactiveEnabled }),
          },
          {
            label: "Sci-Fi Audio Chimes",
            sub: "Subtle cues when listening or timer ends",
            on: memory.chimesEnabled,
            toggle: () =>
              onUpdateMemory({ ...memory, chimesEnabled: !memory.chimesEnabled }),
          },
        ].map((item) => (
          <div key={item.label} className="toggle-row">
            <div className="toggle-info">
              <span className="toggle-label">{item.label}</span>
              <span className="toggle-sub">{item.sub}</span>
            </div>
            <button
              type="button"
              className={`switch ${item.on ? "on" : ""}`}
              onClick={item.toggle}
            >
              <span className="switch-thumb" />
            </button>
          </div>
        ))}
        <button type="button" className="btn btn-secondary btn-sm" onClick={onTestVoice}>
          <Volume2 size={14} /> Test Ultron Voice
        </button>
      </section>

      {/* Companion Webhook */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <KeyRound size={17} /> Companion Webhook (Optional)
          </div>
        </div>
        <input
          className="input"
          value={memory.companionWebhookUrl}
          onChange={(e) =>
            onUpdateMemory({ ...memory, companionWebhookUrl: e.target.value })
          }
          placeholder="https://your-pc-or-tasker-webhook/..."
        />
        <p className="page-subtitle">
          Used for remote PC Steam/Epic game updates or Android Tasker shortcuts.
        </p>
      </section>

      {/* Google Account */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <KeyRound size={17} /> Google Account
          </div>
          <span className={`badge ${status?.googleConnected ? "ok" : "warn"}`}>
            {status?.googleConnected ? "Connected" : "Not Connected"}
          </span>
        </div>
        {status?.googleConnected ? (
          <button type="button" className="btn btn-danger btn-sm" onClick={disconnectGoogle}>
            <LogOut size={14} /> Disconnect Google
          </button>
        ) : status?.googleOAuthConfigured ? (
          <a href="/api/auth/google" className="btn btn-primary btn-sm">
            Connect Google (YouTube + Calendar)
          </a>
        ) : (
          <div className="mini-item-sub">
            Add <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> in Vercel env.
          </div>
        )}
      </section>

      {/* Environment Status */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <KeyRound size={17} /> Environment Status
          </div>
          <button type="button" className="badge" onClick={onRefreshStatus}>
            Recheck
          </button>
        </div>
        <div>
          <div className="diag-row">
            <span className="diag-key">GEMINI_KEY ({status?.geminiModel || "gemini-3.5-flash-lite"})</span>
            <span className={`badge ${status?.geminiConfigured ? "ok" : "warn"}`}>
              {status?.geminiConfigured ? "Set" : "Setup mode"}
            </span>
          </div>
          <div className="diag-row">
            <span className="diag-key">ELEVENLABS_KEY</span>
            <span className={`badge ${status?.elevenLabsConfigured ? "ok" : "warn"}`}>
              {status?.elevenLabsConfigured ? "Set" : "Browser voice"}
            </span>
          </div>
          <div className="diag-row">
            <span className="diag-key">GOOGLE_CLIENT_ID / SECRET</span>
            <span className={`badge ${status?.googleOAuthConfigured ? "ok" : "warn"}`}>
              {status?.googleOAuthConfigured ? "Set" : "Missing"}
            </span>
          </div>
        </div>
      </section>

      {/* PWA Install */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <Smartphone size={17} /> Install on Phone (PWA)
          </div>
        </div>
        {canInstallPwa ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={onInstallPwa}>
            <Download size={14} /> Install Ultron App
          </button>
        ) : (
          <div className="mini-item-sub">
            <strong>Android Chrome:</strong> Menu (⋮) → Add to Home screen<br />
            <strong>iPhone Safari:</strong> Share (↑) → Add to Home Screen
          </div>
        )}
      </section>
    </div>
  );
}
