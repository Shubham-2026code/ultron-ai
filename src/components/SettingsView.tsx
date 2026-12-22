"use client";

import { useState } from "react";
import {
  Brain,
  Download,
  KeyRound,
  LogOut,
  Mic,
  Plus,
  ShieldAlert,
  Smartphone,
  Trash2,
  Volume2,
} from "lucide-react";
import type {
  AppConfigStatus,
  MemoryFact,
  MemoryState,
  ResponseLanguage,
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

  const addFact = (e: React.FormEvent) => {
    e.preventDefault();
    const text = factInput.trim();
    if (!text) return;
    const fact: MemoryFact = {
      id: `fact_${Date.now()}`,
      text,
      category: factCat,
      createdAt: new Date().toISOString(),
    };
    onUpdateMemory({ ...memory, facts: [...memory.facts, fact] });
    setFactInput("");
  };

  const removeFact = (id: string) => {
    onUpdateMemory({
      ...memory,
      facts: memory.facts.filter((f) => f.id !== id),
    });
  };

  const exportMemory = () => {
    const blob = new Blob([JSON.stringify(memory, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ultron-memory.json";
    a.click();
    URL.revokeObjectURL(url);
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
          Memory, voice controls, Google account & mobile setup.
        </p>
      </div>

      {/* Long-Term Memory */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <Brain size={17} /> Long-Term Memory
          </div>
          <span className={`badge ${memory.enabled ? "ok" : "off"}`}>
            {memory.enabled ? "ON" : "OFF"}
          </span>
        </div>

        <div className="toggle-row">
          <div className="toggle-info">
            <span className="toggle-label">Recall facts in every chat</span>
            <span className="toggle-sub">
              Name, YouTube niche, tone & saved goals
            </span>
          </div>
          <button
            id="memory-toggle-btn"
            type="button"
            className={`switch ${memory.enabled ? "on" : ""}`}
            onClick={() => onUpdateMemory({ ...memory, enabled: !memory.enabled })}
            aria-label="Toggle long-term memory"
            aria-pressed={memory.enabled}
          >
            <span className="switch-thumb" />
          </button>
        </div>

        <div className="field">
          <label htmlFor="mem-name">Your Name</label>
          <input
            id="mem-name"
            className="input"
            value={memory.name}
            onChange={(e) => onUpdateMemory({ ...memory, name: e.target.value })}
            placeholder="e.g. Shubham"
          />
        </div>

        <div className="field">
          <label htmlFor="mem-niche">Channel / Work Niche</label>
          <input
            id="mem-niche"
            className="input"
            value={memory.niche}
            onChange={(e) => onUpdateMemory({ ...memory, niche: e.target.value })}
            placeholder="e.g. AI Tools & Tech Shorts"
          />
        </div>

        <div className="field">
          <label htmlFor="mem-lang">Response Language</label>
          <select
            id="mem-lang"
            className="select"
            value={memory.language}
            onChange={(e) =>
              onUpdateMemory({
                ...memory,
                language: e.target.value as ResponseLanguage,
              })
            }
          >
            <option value="hinglish">Hinglish (Hindi + English)</option>
            <option value="english">English</option>
            <option value="hindi">Hindi</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="mem-pref">Style & Preferences</label>
          <textarea
            id="mem-pref"
            className="textarea"
            value={memory.preferences}
            onChange={(e) =>
              onUpdateMemory({ ...memory, preferences: e.target.value })
            }
            placeholder="Concise, sharp, deep voice-friendly replies..."
          />
        </div>

        <form className="field" onSubmit={addFact}>
          <label htmlFor="new-fact-input">Saved Facts ({memory.facts.length})</label>
          <div className="row">
            <input
              id="new-fact-input"
              className="input flex-1"
              value={factInput}
              onChange={(e) => setFactInput(e.target.value)}
              placeholder="e.g. Upload shorts daily at 7 PM"
            />
            <select
              className="select"
              style={{ width: 96 }}
              value={factCat}
              onChange={(e) => setFactCat(e.target.value as MemoryFact["category"])}
            >
              <option value="note">Note</option>
              <option value="goal">Goal</option>
              <option value="youtube">YouTube</option>
              <option value="preference">Pref</option>
              <option value="profile">Profile</option>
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
                  onClick={() => removeFact(f.id)}
                  aria-label="Delete fact"
                >
                  <Trash2 size={14} color="#a69599" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="row">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={exportMemory}
          >
            <Download size={13} /> Export JSON
          </button>
          {memory.facts.length > 0 && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => onUpdateMemory({ ...memory, facts: [] })}
            >
              Clear Facts
            </button>
          )}
        </div>

        <div className="toast-banner warn" style={{ margin: 0 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5 }}>
            <ShieldAlert size={14} />
            Do not store passwords, bank details, or sensitive data in memory.
          </span>
        </div>
      </section>

      {/* Voice & Wake Word */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <Mic size={17} /> Voice & Wake Word
          </div>
        </div>

        <div className="toggle-row">
          <div className="toggle-info">
            <span className="toggle-label">Wake phrase &quot;Hey Ultron&quot;</span>
            <span className="toggle-sub">
              Best on Chrome (Android/Desktop) over HTTPS
            </span>
          </div>
          <button
            type="button"
            className={`switch ${wakeEnabled ? "on" : ""}`}
            onClick={onToggleWake}
            aria-label="Toggle wake phrase"
            aria-pressed={wakeEnabled}
          >
            <span className="switch-thumb" />
          </button>
        </div>

        <div className="toggle-row">
          <div className="toggle-info">
            <span className="toggle-label">Auto-speak responses</span>
            <span className="toggle-sub">
              ElevenLabs TTS with automatic browser voice fallback
            </span>
          </div>
          <button
            type="button"
            className={`switch ${autoSpeak ? "on" : ""}`}
            onClick={onToggleAutoSpeak}
            aria-label="Toggle auto speak"
            aria-pressed={autoSpeak}
          >
            <span className="switch-thumb" />
          </button>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={onTestVoice}
        >
          <Volume2 size={14} /> Test Ultron Voice
        </button>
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
        <p className="page-subtitle">
          Required for live YouTube channel stats, latest comments, and Google Calendar meetings.
        </p>
        {status?.googleConnected ? (
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={disconnectGoogle}
          >
            <LogOut size={14} /> Disconnect Google
          </button>
        ) : status?.googleOAuthConfigured ? (
          <a href="/api/auth/google" className="btn btn-primary btn-sm">
            Connect Google (YouTube + Calendar)
          </a>
        ) : (
          <div className="mini-item-sub">
            Add <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> in your <code>.env.local</code> or Vercel environment variables.
          </div>
        )}
      </section>

      {/* Server Diagnostics */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <KeyRound size={17} /> Environment Status
          </div>
          <button
            type="button"
            className="badge"
            onClick={onRefreshStatus}
          >
            Recheck
          </button>
        </div>
        <div>
          <div className="diag-row">
            <span className="diag-key">GEMINI_KEY</span>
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
            <span className="diag-key">VOICE_ID</span>
            <span className={`badge ${status?.voiceIdConfigured ? "ok" : "warn"}`}>
              {status?.voiceIdConfigured ? "Set" : "Missing"}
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

      {/* Install on Phone */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <Smartphone size={17} /> Install on Phone (PWA)
          </div>
        </div>
        <p className="page-subtitle">
          Deploy to Vercel (HTTPS required for mobile mic), open the link on your phone, and tap <strong>Add to Home Screen</strong>.
        </p>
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
