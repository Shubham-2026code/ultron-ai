"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Calendar,
  LayoutGrid,
  MessageSquare,
  Mic,
  MicOff,
  Radio,
  Send,
  Settings,
  Sparkles,
  TrendingUp,
  Volume2,
  VolumeX,
  PlaySquare,
} from "lucide-react";
import {
  DEFAULT_MEMORY,
  type AppConfigStatus,
  type ChatMessage,
  type CoreState,
  type MemoryFact,
  type MemoryState,
  type ToolResult,
} from "@/lib/types";
import UltronCore from "./UltronCore";
import ToolCard from "./ToolCard";
import ToolsView from "./ToolsView";
import SettingsView from "./SettingsView";

type TabId = "core" | "chat" | "tools" | "settings";

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const MEMORY_STORAGE_KEY = "ultron_memory_v1";
const CHAT_STORAGE_KEY = "ultron_chat_v1";

const QUICK_PROMPTS = [
  { label: "Daily Briefing", icon: Sparkles, text: "Give me my daily briefing" },
  { label: "RELIANCE Stock", icon: TrendingUp, text: "Check RELIANCE stock price" },
  { label: "YouTube Stats", icon: PlaySquare, text: "Show my YouTube channel stats" },
  { label: "My Meetings", icon: Calendar, text: "List my upcoming meetings" },
];

export default function UltronApp() {
  const [tab, setTab] = useState<TabId>("core");
  const [coreState, setCoreState] = useState<CoreState>("idle");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [liveTranscript, setLiveTranscript] = useState("");
  const [memory, setMemory] = useState<MemoryState>(DEFAULT_MEMORY);
  const [status, setStatus] = useState<AppConfigStatus | null>(null);
  const [wakeEnabled, setWakeEnabled] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [notice, setNotice] = useState<{ kind: "ok" | "warn"; text: string } | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const audioLevelRef = useRef<number>(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const synthTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pttRecRef = useRef<SpeechRecognitionInstance | null>(null);
  const wakeRecRef = useRef<SpeechRecognitionInstance | null>(null);
  const wakeActiveRef = useRef(false);
  const coreStateRef = useRef<CoreState>("idle");
  const memoryRef = useRef<MemoryState>(DEFAULT_MEMORY);
  const messagesRef = useRef<ChatMessage[]>([]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    coreStateRef.current = coreState;
  }, [coreState]);
  useEffect(() => {
    memoryRef.current = memory;
  }, [memory]);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const showNotice = useCallback((kind: "ok" | "warn", text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 5500);
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/status", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as AppConfigStatus;
        setStatus(data);
      }
    } catch {
      // ignore offline
    }
  }, []);

  // Load saved memory, chat history, PWA SW & URL OAuth feedback
  useEffect(() => {
    try {
      const savedMem = localStorage.getItem(MEMORY_STORAGE_KEY);
      if (savedMem) {
        setMemory({ ...DEFAULT_MEMORY, ...JSON.parse(savedMem) });
      }
      const savedChat = localStorage.getItem(CHAT_STORAGE_KEY);
      if (savedChat) {
        setMessages(JSON.parse(savedChat));
      }
    } catch {
      // ignore storage errors
    }

    // Hydrate from server JSON memory if available & local is empty
    fetch("/api/memory")
      .then((r) => r.json())
      .then((data: { memory?: MemoryState }) => {
        if (!localStorage.getItem(MEMORY_STORAGE_KEY) && data.memory) {
          setMemory({ ...DEFAULT_MEMORY, ...data.memory });
        }
      })
      .catch(() => {});

    refreshStatus();

    // Register PWA service worker
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    // Handle Google OAuth redirect result
    const params = new URLSearchParams(window.location.search);
    const g = params.get("google");
    if (g === "connected") {
      showNotice("ok", "Google account connected — YouTube & Calendar are live.");
      window.history.replaceState({}, "", "/");
    } else if (g === "missing_env") {
      showNotice("warn", "Add GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in env first.");
      window.history.replaceState({}, "", "/");
    } else if (g === "denied" || g === "error" || g === "invalid_state") {
      showNotice("warn", "Google sign-in did not complete. Check OAuth redirect URI.");
      window.history.replaceState({}, "", "/");
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, [refreshStatus, showNotice]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, tab]);

  const updateMemory = useCallback((next: MemoryState) => {
    setMemory(next);
    try {
      localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    fetch("/api/memory", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    }).catch(() => {});
  }, []);

  const stopSpeaking = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if (synthTimerRef.current) {
      clearInterval(synthTimerRef.current);
      synthTimerRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    audioLevelRef.current = 0;
    if (coreStateRef.current === "speaking") {
      setCoreState("idle");
    }
  }, []);

  const speakWithBrowserFallback = useCallback((text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setCoreState("idle");
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => /en-IN|hi-IN/i.test(v.lang)) ||
      voices.find((v) => /male|daniel|david|google uk english male/i.test(v.name)) ||
      voices[0];
    if (preferred) utter.voice = preferred;
    utter.rate = 0.98;
    utter.pitch = 0.85;

    setCoreState("speaking");
    synthTimerRef.current = setInterval(() => {
      audioLevelRef.current = 0.35 + Math.random() * 0.52;
    }, 85);

    utter.onend = () => {
      if (synthTimerRef.current) clearInterval(synthTimerRef.current);
      synthTimerRef.current = null;
      audioLevelRef.current = 0;
      setCoreState("idle");
    };
    utter.onerror = () => {
      if (synthTimerRef.current) clearInterval(synthTimerRef.current);
      synthTimerRef.current = null;
      audioLevelRef.current = 0;
      setCoreState("idle");
    };
    window.speechSynthesis.speak(utter);
  }, []);

  const speakText = useCallback(
    async (text: string) => {
      stopSpeaking();
      const cleaned = text.replace(/[*_`#]/g, "").slice(0, 800);
      if (!cleaned) return;

      // Unlock audio context on mobile gesture path
      try {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (AC && !audioCtxRef.current) {
          audioCtxRef.current = new AC();
        }
        if (audioCtxRef.current?.state === "suspended") {
          audioCtxRef.current.resume().catch(() => {});
        }
      } catch {
        // ignore
      }

      setCoreState("speaking");
      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: cleaned }),
        });

        if (!res.ok) {
          speakWithBrowserFallback(cleaned);
          return;
        }

        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.crossOrigin = "anonymous";
        audioRef.current = audio;

        let analyser: AnalyserNode | null = null;
        let dataArr: Uint8Array | null = null;
        try {
          if (audioCtxRef.current) {
            const src = audioCtxRef.current.createMediaElementSource(audio);
            analyser = audioCtxRef.current.createAnalyser();
            analyser.fftSize = 64;
            src.connect(analyser);
            analyser.connect(audioCtxRef.current.destination);
            dataArr = new Uint8Array(analyser.frequencyBinCount);
          }
        } catch {
          // fallback to rhythmic envelope if Web Audio node fails on mobile
        }

        synthTimerRef.current = setInterval(() => {
          if (analyser && dataArr) {
            analyser.getByteFrequencyData(dataArr as Uint8Array<ArrayBuffer>);
            const avg =
              dataArr.reduce((acc, v) => acc + v, 0) / (dataArr.length * 255);
            audioLevelRef.current = Math.min(1, avg * 2.2);
          } else {
            audioLevelRef.current = 0.35 + Math.random() * 0.5;
          }
        }, 55);

        audio.onended = () => {
          if (synthTimerRef.current) clearInterval(synthTimerRef.current);
          synthTimerRef.current = null;
          audioLevelRef.current = 0;
          URL.revokeObjectURL(url);
          audioRef.current = null;
          setCoreState("idle");
        };

        await audio.play();
      } catch {
        speakWithBrowserFallback(cleaned);
      }
    },
    [speakWithBrowserFallback, stopSpeaking]
  );

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text) return;

      stopSpeaking();
      setInput("");
      setLiveTranscript("");
      setCoreState("thinking");

      const userMsg: ChatMessage = {
        id: `u_${Date.now()}`,
        role: "user",
        text,
        timestamp: new Date().toISOString(),
      };

      const nextHistory = [...messagesRef.current, userMsg];
      setMessages(nextHistory);
      try {
        localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(nextHistory.slice(-40)));
      } catch {
        // ignore
      }

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            history: nextHistory.slice(-10),
            memory: memoryRef.current,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
        });

        const rawTextRes = await res.text();
        let data: {
          reply?: string;
          toolResults?: ToolResult[];
          newFacts?: MemoryFact[];
          demoMode?: boolean;
          error?: string;
        } = {};
        try {
          data = JSON.parse(rawTextRes);
        } catch {
          throw new Error(
            res.ok
              ? "Invalid response from server."
              : `Server returned HTTP ${res.status}.`
          );
        }

        if (!res.ok) {
          throw new Error(data.error || "Could not get a response.");
        }

        if (Array.isArray(data.newFacts) && data.newFacts.length > 0) {
          const merged: MemoryState = {
            ...memoryRef.current,
            facts: [...memoryRef.current.facts, ...data.newFacts],
          };
          updateMemory(merged);
        }

        const assistantMsg: ChatMessage = {
          id: `a_${Date.now()}`,
          role: "assistant",
          text: data.reply || "Done.",
          timestamp: new Date().toISOString(),
          toolResults: data.toolResults,
          demoMode: data.demoMode,
        };

        const updatedMsgs = [...nextHistory, assistantMsg];
        setMessages(updatedMsgs);
        try {
          localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(updatedMsgs.slice(-40)));
        } catch {
          // ignore
        }

        if (autoSpeak) {
          await speakText(assistantMsg.text);
        } else {
          setCoreState("idle");
        }
      } catch (err) {
        setCoreState("error");
        showNotice(
          "warn",
          err instanceof Error ? err.message : "Connection error."
        );
        window.setTimeout(() => setCoreState("idle"), 1600);
      }
    },
    [autoSpeak, showNotice, speakText, stopSpeaking, updateMemory]
  );

  const getSpeechCtor = () => {
    if (typeof window === "undefined") return null;
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    return w.SpeechRecognition || w.webkitSpeechRecognition || null;
  };

  const startPushToTalk = useCallback(() => {
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      showNotice(
        "warn",
        "Voice input isn't supported in this browser. Use Chrome on Android or type below."
      );
      return;
    }

    stopSpeaking();
    try {
      navigator.vibrate?.(18);
    } catch {
      // ignore
    }

    // Pause wake listener during active push-to-talk
    try {
      wakeRecRef.current?.abort();
    } catch {
      // ignore
    }

    let finalText = "";
    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.interimResults = true;
    rec.continuous = false;
    pttRecRef.current = rec;

    setCoreState("listening");
    setLiveTranscript("");

    rec.onresult = (ev) => {
      let interim = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res.isFinal) finalText += res[0].transcript;
        else interim += res[0].transcript;
      }
      setLiveTranscript((finalText + interim).trim());
    };

    rec.onerror = (ev) => {
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
        showNotice("warn", "Mic permission denied. Allow microphone & use HTTPS.");
      }
      setCoreState("idle");
    };

    rec.onend = () => {
      pttRecRef.current = null;
      const spoken = finalText.trim();
      if (spoken) {
        sendMessage(spoken);
      } else {
        setCoreState("idle");
      }
    };

    try {
      rec.start();
    } catch {
      setCoreState("idle");
    }
  }, [sendMessage, showNotice, stopSpeaking]);

  const handleCoreTap = useCallback(() => {
    if (coreState === "speaking") {
      stopSpeaking();
      return;
    }
    if (coreState === "listening") {
      try {
        pttRecRef.current?.stop();
      } catch {
        setCoreState("idle");
      }
      return;
    }
    if (coreState === "thinking") return;
    startPushToTalk();
  }, [coreState, startPushToTalk, stopSpeaking]);

  // Continuous wake phrase listener ("Hey Ultron")
  useEffect(() => {
    wakeActiveRef.current = wakeEnabled;
    if (!wakeEnabled) {
      try {
        wakeRecRef.current?.abort();
      } catch {
        // ignore
      }
      wakeRecRef.current = null;
      return;
    }

    const Ctor = getSpeechCtor();
    if (!Ctor) {
      showNotice("warn", 'Wake phrase "Hey Ultron" needs Chrome/Web Speech API.');
      setWakeEnabled(false);
      return;
    }

    let cancelled = false;
    const startWakeLoop = () => {
      if (cancelled || !wakeActiveRef.current) return;
      if (coreStateRef.current !== "idle") {
        window.setTimeout(startWakeLoop, 800);
        return;
      }
      try {
        const rec = new Ctor();
        rec.lang = "en-IN";
        rec.continuous = true;
        rec.interimResults = true;
        wakeRecRef.current = rec;

        rec.onresult = (ev) => {
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            const phrase = ev.results[i][0].transcript.toLowerCase();
            const match = phrase.match(/(?:hey|hi|ok|okay)\s+ultron[, ]*(.*)/i);
            if (match && ev.results[i].isFinal) {
              const trailing = (match[1] || "").trim();
              rec.stop();
              if (trailing) {
                sendMessage(trailing);
              } else {
                startPushToTalk();
              }
              return;
            }
          }
        };

        rec.onerror = (ev) => {
          if (ev.error === "not-allowed") {
            cancelled = true;
            setWakeEnabled(false);
            showNotice("warn", "Microphone permission denied for wake word.");
          }
        };

        rec.onend = () => {
          if (!cancelled && wakeActiveRef.current) {
            window.setTimeout(startWakeLoop, 600);
          }
        };

        rec.start();
      } catch {
        // ignore busy error
      }
    };

    startWakeLoop();
    return () => {
      cancelled = true;
      try {
        wakeRecRef.current?.abort();
      } catch {
        // ignore
      }
    };
  }, [wakeEnabled, sendMessage, showNotice, startPushToTalk]);

  const latestAssistant = [...messages]
    .reverse()
    .find((m) => m.role === "assistant");

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstallPrompt(null);
      showNotice("ok", "Ultron installed on your home screen.");
    }
  };

  return (
    <div className="app-shell">
      {/* Header */}
      <header className="topbar">
        <div className="brand">
          <img
            src="/icons/icon-192.png"
            alt="Ultron icon"
            className="brand-mark"
          />
          <div className="brand-text">
            <span className="brand-name">ULTRON</span>
            <span className="brand-state">
              <span className={`status-dot ${coreState}`} />
              {coreState === "idle"
                ? wakeEnabled
                  ? "Wake Active"
                  : "Standby"
                : coreState}
            </span>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            id="wake-toggle-btn"
            type="button"
            className={`icon-btn ${wakeEnabled ? "green-active" : ""}`}
            onClick={() => setWakeEnabled((v) => !v)}
            title='Toggle "Hey Ultron" wake phrase'
            aria-label='Toggle "Hey Ultron" wake phrase'
          >
            <Radio size={17} />
          </button>
          <button
            id="mute-toggle-btn"
            type="button"
            className={`icon-btn ${autoSpeak ? "active" : ""}`}
            onClick={() => {
              if (autoSpeak) stopSpeaking();
              setAutoSpeak((v) => !v);
            }}
            title="Toggle voice output"
            aria-label="Toggle voice output"
          >
            {autoSpeak ? <Volume2 size={17} /> : <VolumeX size={17} />}
          </button>
        </div>
      </header>

      {/* Main Scrollable Pane */}
      <main className="main-pane">
        {notice && (
          <div className={`toast-banner ${notice.kind}`} role="alert">
            <span>{notice.text}</span>
          </div>
        )}

        {tab === "core" && (
          <div className="core-view">
            <div className="core-stage">
              <UltronCore
                state={coreState}
                audioLevelRef={audioLevelRef}
                onTap={handleCoreTap}
                wakeEnabled={wakeEnabled}
              />

              <div className="readout-box">
                {coreState === "listening" ? (
                  <>
                    <span className="readout-role">Listening</span>
                    <p className="readout-text">
                      {liveTranscript || "Speak your command…"}
                    </p>
                  </>
                ) : coreState === "thinking" ? (
                  <>
                    <span className="readout-role">Processing</span>
                    <p className="readout-hint">Consulting Gemini & tools…</p>
                  </>
                ) : latestAssistant ? (
                  <>
                    <span className="readout-role">
                      Ultron {latestAssistant.demoMode ? "· Setup Mode" : ""}
                    </span>
                    <p className="readout-text">{latestAssistant.text}</p>
                  </>
                ) : (
                  <>
                    <span className="readout-role">Ready</span>
                    <p className="readout-hint">
                      Tap the glowing core or try a quick command below.
                    </p>
                  </>
                )}
              </div>

              {latestAssistant?.toolResults &&
                latestAssistant.toolResults.length > 0 && (
                  <div className="core-tool-preview">
                    <ToolCard result={latestAssistant.toolResults[0]} />
                  </div>
                )}
            </div>

            <div className="chip-row" aria-label="Quick commands">
              {QUICK_PROMPTS.map((q) => {
                const Icon = q.icon;
                return (
                  <button
                    key={q.label}
                    type="button"
                    className="chip"
                    onClick={() => sendMessage(q.text)}
                  >
                    <Icon size={13} />
                    {q.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {tab === "chat" && (
          <div className="chat-view">
            {messages.length === 0 ? (
              <div className="empty-state">
                <MessageSquare size={28} color="#e63946" />
                <h2>No conversation yet</h2>
                <p style={{ fontSize: 13 }}>
                  Tap the mic or type a command — ask for a stock quote, daily
                  briefing, YouTube ideas, or calendar meetings.
                </p>
              </div>
            ) : (
              messages.map((m) => (
                <div key={m.id} className={`msg ${m.role}`}>
                  <div className="msg-bubble">{m.text}</div>
                  {m.toolResults?.map((tr, i) => (
                    <ToolCard key={`${m.id}_${i}`} result={tr} />
                  ))}
                  <div className="msg-meta">
                    <span>
                      {new Date(m.timestamp).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    {m.role === "assistant" && (
                      <button
                        type="button"
                        className="msg-replay"
                        onClick={() => speakText(m.text)}
                      >
                        <Volume2 size={11} /> Speak
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>
        )}

        {tab === "tools" && (
          <ToolsView
            status={status}
            onAskUltron={(prompt) => {
              setTab("chat");
              sendMessage(prompt);
            }}
          />
        )}

        {tab === "settings" && (
          <SettingsView
            memory={memory}
            onUpdateMemory={updateMemory}
            wakeEnabled={wakeEnabled}
            onToggleWake={() => setWakeEnabled((v) => !v)}
            autoSpeak={autoSpeak}
            onToggleAutoSpeak={() => setAutoSpeak((v) => !v)}
            onTestVoice={() =>
              speakText(
                memory.name
                  ? `Ultron online, ${memory.name}. Systems nominal.`
                  : "Ultron online. Voice core and systems are nominal."
              )
            }
            status={status}
            onRefreshStatus={refreshStatus}
            canInstallPwa={Boolean(installPrompt)}
            onInstallPwa={handleInstallPwa}
          />
        )}
      </main>

      {/* Bottom Composer (visible on Core & Chat tabs) */}
      {(tab === "core" || tab === "chat") && (
        <div className="composer-wrap">
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
          >
            <button
              id="composer-mic-btn"
              type="button"
              className={`composer-btn ${coreState === "listening" ? "mic-active" : ""}`}
              onClick={handleCoreTap}
              aria-label="Push to talk"
            >
              {coreState === "listening" ? <MicOff size={18} /> : <Mic size={18} />}
            </button>
            <input
              id="composer-text-input"
              className="composer-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder='Ask Ultron anything…'
              autoComplete="off"
            />
            <button
              id="composer-send-btn"
              type="submit"
              className="composer-btn send-btn"
              disabled={!input.trim() || coreState === "thinking"}
              aria-label="Send message"
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      )}

      {/* Bottom Mobile Navigation */}
      <nav className="tabbar" aria-label="Primary navigation">
        <button
          type="button"
          className={`tab-btn ${tab === "core" ? "active" : ""}`}
          onClick={() => setTab("core")}
        >
          <Sparkles size={19} />
          <span>Core</span>
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === "chat" ? "active" : ""}`}
          onClick={() => setTab("chat")}
        >
          <MessageSquare size={19} />
          <span>Chat</span>
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === "tools" ? "active" : ""}`}
          onClick={() => setTab("tools")}
        >
          <LayoutGrid size={19} />
          <span>Tools</span>
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === "settings" ? "active" : ""}`}
          onClick={() => setTab("settings")}
        >
          <Settings size={19} />
          <span>Settings</span>
        </button>
      </nav>
    </div>
  );
}
