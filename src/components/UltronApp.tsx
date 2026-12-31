"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bot,
  Calendar,
  Camera,
  Clipboard,
  CloudSun,
  Copy,
  LayoutGrid,
  MessageSquare,
  Mic,
  MicOff,
  Newspaper,
  Paperclip,
  Plane,
  PlaySquare,
  Radio,
  Send,
  Settings,
  Sparkles,
  Timer,
  Trash2,
  TrendingUp,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { getTimeOfDayGreeting } from "@/lib/actions";
import { detectEmotionHint, playChime } from "@/lib/audio";
import {
  getAdaptiveSilenceMs,
  pickBestTranscript,
  repairWithUserContext,
} from "@/lib/speechNormalize";
import {
  DEFAULT_MEMORY,
  DEFAULT_PLUGINS,
  type ActiveTimer,
  type AppConfigStatus,
  type AttachmentPayload,
  type ChatMessage,
  type CoreState,
  type MemoryFact,
  type MemoryState,
  type SmartReminder,
  type ToolResult,
  type UltronPlugin,
} from "@/lib/types";
import UltronCore from "./UltronCore";
import ToolCard from "./ToolCard";
import ToolsView from "./ToolsView";
import SettingsView from "./SettingsView";
import VisionModal from "./VisionModal";
import ClipboardBar from "./ClipboardBar";

type TabId = "core" | "chat" | "tools" | "settings";

interface SpeechAlternativeLike {
  transcript: string;
  confidence?: number;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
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
    length: number;
    [index: number]: SpeechAlternativeLike;
  }>;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const MEMORY_STORAGE_KEY = "ultron_memory_v1";
const CHAT_STORAGE_KEY = "ultron_chat_v1";
const WAKE_STORAGE_KEY = "ultron_wake_enabled_v1";

const FILLER_NOISE_RE = /^(?:uh+|um+|hm+|hmm+|ah+|eh+|oh+|ha+|sh+|mm+|err+|er+)$/i;

function isAndroidBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android/i.test(navigator.userAgent || "");
}

function isNativeAndroidBridgePresent(): boolean {
  if (typeof window === "undefined") return false;
  const bridge = (
    window as unknown as {
      UltronAndroid?: { isNativeApp?: () => boolean; getStatusJson?: () => string };
    }
  ).UltronAndroid;
  if (!bridge) return false;
  try {
    if (typeof bridge.isNativeApp === "function") return Boolean(bridge.isNativeApp());
    return typeof bridge.getStatusJson === "function";
  } catch {
    return true;
  }
}

const QUICK_PROMPTS = [
  { label: "Daily Briefing", icon: Sparkles, text: "Give me my daily briefing" },
  { label: "Weather", icon: CloudSun, text: "What's the weather right now?" },
  { label: "Top News", icon: Newspaper, text: "Give me today's top India tech news" },
  { label: "RELIANCE", icon: TrendingUp, text: "Check RELIANCE stock price" },
  { label: "Flights", icon: Plane, text: "Find flights from Mumbai to Delhi" },
  { label: "1m Timer", icon: Timer, text: "Set a 1 minute timer" },
  { label: "Agent Plan", icon: Bot, text: "Make an autonomous 5-step plan for my next YouTube video" },
  { label: "YouTube Stats", icon: PlaySquare, text: "Show my YouTube channel stats" },
  { label: "Meetings", icon: Calendar, text: "List my upcoming meetings" },
];

export default function UltronApp() {
  const [tab, setTab] = useState<TabId>("core");
  const [coreState, setCoreState] = useState<CoreState>("idle");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [liveTranscript, setLiveTranscript] = useState("");
  const [memory, setMemory] = useState<MemoryState>(DEFAULT_MEMORY);
  const [status, setStatus] = useState<AppConfigStatus | null>(null);
  const [prefsReady, setPrefsReady] = useState(false);
  const [wakeEnabled, setWakeEnabled] = useState(false);
  const [quietPaused, setQuietPaused] = useState(false);
  const [isNativeApp, setIsNativeApp] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [notice, setNotice] = useState<{ kind: "ok" | "warn"; text: string } | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showVision, setShowVision] = useState(false);
  const [showClipboard, setShowClipboard] = useState(false);
  const [attachment, setAttachment] = useState<AttachmentPayload | null>(null);
  const [activeTimer, setActiveTimer] = useState<ActiveTimer | null>(null);
  const [timerLeft, setTimerLeft] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioLevelRef = useRef<number>(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const synthTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const speakTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wakeRecRef = useRef<SpeechRecognitionInstance | null>(null);
  const wakeActiveRef = useRef(false);
  const quietPausedRef = useRef(false);
  const gestureNeededRef = useRef(false);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const committedTextRef = useRef<string>("");
  const speechAltsRef = useRef<string[]>([]);
  const errorStreakRef = useRef<number>(0);
  const lastSpokenTextRef = useRef<string>("");
  const lastSpokenEndedAtRef = useRef<number>(0);
  const prevLangRef = useRef<string>("");
  const sendingRef = useRef(false);
  const statusRef = useRef<AppConfigStatus | null>(null);
  const coreStateRef = useRef<CoreState>("idle");
  const memoryRef = useRef<MemoryState>(DEFAULT_MEMORY);
  const messagesRef = useRef<ChatMessage[]>([]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const startContinuousRef = useRef<() => void>(() => {});

  useEffect(() => {
    coreStateRef.current = coreState;
  }, [coreState]);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);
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
      if (res.ok) setStatus((await res.json()) as AppConfigStatus);
    } catch {
      // ignore offline
    }
  }, []);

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

  useEffect(() => {
    try {
      const savedMem = localStorage.getItem(MEMORY_STORAGE_KEY);
      if (savedMem) {
        const parsed = JSON.parse(savedMem) as Partial<MemoryState>;
        const merged: MemoryState = {
          ...DEFAULT_MEMORY,
          ...parsed,
          facts: Array.isArray(parsed.facts) ? parsed.facts : [],
          plugins: Array.isArray(parsed.plugins) ? parsed.plugins : DEFAULT_PLUGINS,
          reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
          watchTopics: Array.isArray(parsed.watchTopics)
            ? parsed.watchTopics
            : DEFAULT_MEMORY.watchTopics,
        };
        setMemory(merged);

        // Proactive 2.0: surface unconsumed session summary once on next morning/launch
        if (
          merged.proactiveEnabled &&
          merged.pendingSessionSummary &&
          !merged.pendingSessionSummary.consumed
        ) {
          const sum = merged.pendingSessionSummary.summary;
          if (sum) {
            showNotice("ok", `Welcome back — ${sum}`);
          }
          const consumed: MemoryState = {
            ...merged,
            pendingSessionSummary: {
              ...merged.pendingSessionSummary,
              consumed: true,
            },
          };
          setMemory(consumed);
          localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(consumed));
        }
      }
      const savedChat = localStorage.getItem(CHAT_STORAGE_KEY);
      if (savedChat) setMessages(JSON.parse(savedChat));

      const native = isNativeAndroidBridgePresent();
      setIsNativeApp(native);
      const savedWake = localStorage.getItem(WAKE_STORAGE_KEY);
      // Inside the Android APK, NEVER auto-start a competing WebView recognizer on cold open
      // (the APK's native service handles background listening when BG ON).
      const initialWake = native ? false : savedWake === null ? true : savedWake === "1";
      wakeActiveRef.current = initialWake;
      setWakeEnabled(initialWake);
    } catch {
      // ignore storage errors
    } finally {
      setPrefsReady(true);
    }

    refreshStatus();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const params = new URLSearchParams(window.location.search);
    const g = params.get("google");
    if (g === "connected") {
      showNotice("ok", "Google connected — YouTube & Calendar are live.");
      window.history.replaceState({}, "", "/");
    } else if (g === "missing_env") {
      showNotice("warn", "Add GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in env first.");
      window.history.replaceState({}, "", "/");
    } else if (g === "denied" || g === "error" || g === "invalid_state") {
      showNotice("warn", "Google sign-in did not complete. Check Redirect URI.");
      window.history.replaceState({}, "", "/");
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, [refreshStatus, showNotice]);

  // Countdown Timer loop + alarm chime
  useEffect(() => {
    if (!activeTimer) {
      setTimerLeft(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((activeTimer.endsAt - Date.now()) / 1000));
      setTimerLeft(rem);
      if (rem <= 0) {
        if (memoryRef.current.chimesEnabled) playChime("alarm");
        try {
          navigator.vibrate?.([200, 100, 200]);
        } catch {
          // ignore
        }
        if ("Notification" in window && Notification.permission === "granted") {
          new Notification(`Ultron Timer: ${activeTimer.label}`, {
            body: "Time is up!",
            icon: "/icons/icon-192.png",
          });
        }
        showNotice("ok", `Timer complete: ${activeTimer.label}`);
        setActiveTimer(null);
      }
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [activeTimer, showNotice]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, tab]);

  const setCoreStateSync = useCallback((next: CoreState) => {
    coreStateRef.current = next;
    setCoreState(next);
  }, []);

  const rearmListeningFast = useCallback(
    (delayMs = 240) => {
      sendingRef.current = false;
      if (!wakeActiveRef.current || quietPausedRef.current) {
        setCoreStateSync("idle");
        return;
      }
      // Always clear speaking/thinking/error synchronously so startContinuousListening never exits early!
      setCoreStateSync("idle");
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      restartTimerRef.current = setTimeout(() => {
        if (wakeActiveRef.current && !quietPausedRef.current && !sendingRef.current) {
          startContinuousRef.current();
        }
      }, delayMs);
    },
    [setCoreStateSync]
  );

  const stopSpeaking = useCallback(() => {
    if (speakTimeoutRef.current) {
      clearTimeout(speakTimeoutRef.current);
      speakTimeoutRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if (synthTimerRef.current) {
      clearInterval(synthTimerRef.current);
      synthTimerRef.current = null;
    }
    if (typeof window !== "undefined") {
      const bridge = (window as unknown as { UltronAndroid?: { stopSpeaking?: () => void } }).UltronAndroid;
      bridge?.stopSpeaking?.();
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    }
    audioLevelRef.current = 0;
    if (coreStateRef.current === "speaking") setCoreStateSync("idle");
  }, [setCoreStateSync]);

  const speakWithBrowserFallback = useCallback(
    (text: string) => {
      lastSpokenTextRef.current = text.toLowerCase();
      // Inside Android WebView, use native Android TTS bridge directly (~0ms)!
      if (typeof window !== "undefined") {
        const bridge = (window as unknown as { UltronAndroid?: { speak?: (t: string) => void } }).UltronAndroid;
        if (bridge?.speak) {
          setCoreStateSync("speaking");
          synthTimerRef.current = setInterval(() => {
            audioLevelRef.current = 0.36 + Math.random() * 0.5;
          }, 75);
          bridge.speak(text);
          const estMs = Math.max(1200, Math.min(15000, text.length * 58));
          if (speakTimeoutRef.current) clearTimeout(speakTimeoutRef.current);
          speakTimeoutRef.current = setTimeout(() => {
            if (synthTimerRef.current) clearInterval(synthTimerRef.current);
            synthTimerRef.current = null;
            audioLevelRef.current = 0;
            lastSpokenEndedAtRef.current = Date.now();
            errorStreakRef.current = 0;
            quietPausedRef.current = false;
            setQuietPaused(false);
            rearmListeningFast(280);
          }, estMs);
          return;
        }
      }

      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        rearmListeningFast(240);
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
      utter.rate = 1.06;
      utter.pitch = 0.86;
      setCoreStateSync("speaking");
      synthTimerRef.current = setInterval(() => {
        audioLevelRef.current = 0.35 + Math.random() * 0.52;
      }, 75);
      const finish = () => {
        if (speakTimeoutRef.current) {
          clearTimeout(speakTimeoutRef.current);
          speakTimeoutRef.current = null;
        }
        if (synthTimerRef.current) clearInterval(synthTimerRef.current);
        synthTimerRef.current = null;
        audioLevelRef.current = 0;
        lastSpokenEndedAtRef.current = Date.now();
        errorStreakRef.current = 0;
        quietPausedRef.current = false;
        setQuietPaused(false);
        rearmListeningFast(280);
      };
      utter.onend = finish;
      utter.onerror = finish;
      // Safety fallback in case a mobile browser swallows utter.onend
      const safetyMs = Math.max(2000, Math.min(18000, text.length * 90 + 1500));
      if (speakTimeoutRef.current) clearTimeout(speakTimeoutRef.current);
      speakTimeoutRef.current = setTimeout(finish, safetyMs);
      window.speechSynthesis.speak(utter);
    },
    [rearmListeningFast, setCoreStateSync]
  );

  const speakText = useCallback(
    async (text: string) => {
      stopSpeaking();
      // Pause mic cleanly while Ultron talks (detach handlers first so abort never triggers restart noise!)
      const oldRec = wakeRecRef.current;
      wakeRecRef.current = null;
      if (oldRec) {
        oldRec.onresult = null;
        oldRec.onerror = null;
        oldRec.onend = null;
        try { oldRec.abort(); } catch { /* ignore */ }
      }
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      const cleaned = text.replace(/[*_`#]/g, "").slice(0, 700);
      if (!cleaned) {
        rearmListeningFast(220);
        return;
      }
      lastSpokenTextRef.current = cleaned.toLowerCase();

      // Skip wasted /api/tts round-trip when ElevenLabs isn't configured (saves 300-600ms!)
      const st = statusRef.current;
      if (!st || !st.elevenLabsConfigured || !st.voiceIdConfigured) {
        speakWithBrowserFallback(cleaned);
        return;
      }

      try {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (AC && !audioCtxRef.current) audioCtxRef.current = new AC();
        if (audioCtxRef.current?.state === "suspended") {
          audioCtxRef.current.resume().catch(() => {});
        }
      } catch {
        // ignore
      }
      setCoreStateSync("speaking");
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
          // fallback envelope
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

        const finishAudio = () => {
          if (synthTimerRef.current) clearInterval(synthTimerRef.current);
          synthTimerRef.current = null;
          audioLevelRef.current = 0;
          URL.revokeObjectURL(url);
          audioRef.current = null;
          lastSpokenEndedAtRef.current = Date.now();
          errorStreakRef.current = 0;
          quietPausedRef.current = false;
          setQuietPaused(false);
          rearmListeningFast(280);
        };
        audio.onended = finishAudio;
        audio.onerror = finishAudio;
        await audio.play();
      } catch {
        speakWithBrowserFallback(cleaned);
      }
    },
    [rearmListeningFast, setCoreStateSync, speakWithBrowserFallback, stopSpeaking]
  );

  const sendMessage = useCallback(
    async (
      rawText: string,
      overrideAttachment?: AttachmentPayload | null,
      speechAlts?: string[]
    ) => {
      const att = overrideAttachment !== undefined ? overrideAttachment : attachment;
      const text = rawText.trim();
      if (!text && !att) return;

      stopSpeaking();
      setInput("");
      setAttachment(null);
      setLiveTranscript("");
      setCoreStateSync("thinking");

      const emotionHint = memoryRef.current.affectiveDialog
        ? detectEmotionHint(text)
        : undefined;

      const userMsg: ChatMessage = {
        id: `u_${Date.now()}`,
        role: "user",
        text: text || `Analyze ${att?.name || "attachment"}`,
        timestamp: new Date().toISOString(),
        attachmentName: att?.name,
        emotionHint,
      };

      const nextHistory = [...messagesRef.current, userMsg];
      setMessages(nextHistory);
      try {
        localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(nextHistory.slice(-60)));
      } catch {
        // ignore
      }

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            history: nextHistory.slice(-18),
            memory: memoryRef.current,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            attachment: att,
            emotionHint,
            speechAlternatives: speechAlts,
          }),
        });

        const rawRes = await res.text();
        let data: {
          reply?: string;
          toolResults?: ToolResult[];
          newFacts?: MemoryFact[];
          newReminders?: SmartReminder[];
          newTimers?: ActiveTimer[];
          newPlugins?: UltronPlugin[];
          demoMode?: boolean;
          error?: string;
        } = {};
        try {
          data = JSON.parse(rawRes);
        } catch {
          throw new Error(
            res.ok ? "Invalid server response." : `Server returned HTTP ${res.status}.`
          );
        }
        if (!res.ok) throw new Error(data.error || "Could not get response.");

        // Apply returned side effects into persistent memory & timers
        const memPatch = { ...memoryRef.current };
        let memDirty = false;
        if (data.newFacts?.length) {
          memPatch.facts = [...memPatch.facts, ...data.newFacts];
          memDirty = true;
        }
        if (data.newReminders?.length) {
          memPatch.reminders = [...data.newReminders, ...memPatch.reminders];
          memDirty = true;
        }
        if (data.newPlugins?.length) {
          memPatch.plugins = [...memPatch.plugins, ...data.newPlugins];
          memDirty = true;
        }
        if (memDirty) updateMemory(memPatch);

        if (data.newTimers?.length) {
          setActiveTimer(data.newTimers[data.newTimers.length - 1]);
          if ("Notification" in window && Notification.permission === "default") {
            Notification.requestPermission().catch(() => {});
          }
        }

        const assistantMsg: ChatMessage = {
          id: `a_${Date.now()}`,
          role: "assistant",
          text: data.reply || "Done.",
          timestamp: new Date().toISOString(),
          toolResults: data.toolResults,
          demoMode: data.demoMode,
        };

        const updated = [...nextHistory, assistantMsg];
        setMessages(updated);
        try {
          localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(updated.slice(-60)));
        } catch {
          // ignore
        }

        if (autoSpeak) {
          await speakText(assistantMsg.text);
        } else {
          sendingRef.current = false;
          rearmListeningFast(80);
        }
        sendingRef.current = false;
      } catch (err) {
        sendingRef.current = false;
        setCoreStateSync("error");
        showNotice("warn", err instanceof Error ? err.message : "Connection error.");
        rearmListeningFast(1200);
      }
    },
    [attachment, autoSpeak, rearmListeningFast, setCoreStateSync, showNotice, speakText, stopSpeaking, updateMemory]
  );

  const handleFilePick = async (file: File) => {
    try {
      if (file.type.startsWith("image/")) {
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || "");
          setAttachment({
            kind: "image",
            name: file.name,
            mimeType: file.type,
            dataBase64: dataUrl.split(",")[1] || "",
          });
          showNotice("ok", `Image ready: ${file.name}`);
        };
        reader.readAsDataURL(file);
      } else {
        const textContent = await file.text();
        setAttachment({
          kind: "file",
          name: file.name,
          mimeType: file.type || "text/plain",
          textContent: textContent.slice(0, 12000),
        });
        showNotice("ok", `File loaded: ${file.name}`);
      }
    } catch {
      showNotice("warn", "Could not read that file.");
    }
  };

  const clearChatAndSaveSummary = async () => {
    const current = messagesRef.current;
    if (current.length >= 2) {
      fetch("/api/session-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: current }),
      })
        .then((r) => r.json())
        .then((d: { summary?: string }) => {
          if (d.summary) {
            updateMemory({
              ...memoryRef.current,
              pendingSessionSummary: {
                id: `sum_${Date.now()}`,
                summary: d.summary,
                createdAt: new Date().toISOString(),
                consumed: false,
              },
            });
          }
        })
        .catch(() => {});
    }
    setMessages([]);
    localStorage.removeItem(CHAT_STORAGE_KEY);
    showNotice("ok", "Session saved to memory for next morning.");
  };

  const getSpeechCtor = () => {
    if (typeof window === "undefined") return null;
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    return w.SpeechRecognition || w.webkitSpeechRecognition || null;
  };

  const isLikelyNoiseOrEcho = useCallback((text: string): boolean => {
    const trimmed = text.trim();
    if (!trimmed) return true;
    const alphaNum = trimmed.replace(/[^a-zA-Z0-9\u0900-\u097F]/g, "");
    if (alphaNum.length < 2) return true;
    if (memoryRef.current.proactiveAudioGate && FILLER_NOISE_RE.test(trimmed)) {
      return true;
    }
    // Filter out echoes of Ultron's own speaker output right after speaking finishes
    const lastSpoken = lastSpokenTextRef.current;
    const msSinceSpoke = Date.now() - lastSpokenEndedAtRef.current;
    if (lastSpoken && msSinceSpoke < 4500) {
      const normHeard = trimmed.toLowerCase().replace(/[^a-z0-9\u0900-\u097F\s]/g, " ").replace(/\s+/g, " ").trim();
      const normSpoken = lastSpoken.replace(/[^a-z0-9\u0900-\u097F\s]/g, " ").replace(/\s+/g, " ").trim();
      if (normHeard.length >= 8 && normSpoken.includes(normHeard)) return true;
      const heardWords = normHeard.split(" ").filter((w) => w.length >= 3);
      if (heardWords.length >= 2) {
        const spokenSet = new Set(normSpoken.split(" ").filter((w) => w.length >= 3));
        const hits = heardWords.filter((w) => spokenSet.has(w)).length;
        if (hits / heardWords.length >= 0.75) return true;
      }
    }
    return false;
  }, []);

  const commitSpokenText = useCallback(
    (raw: string, alts?: string[]) => {
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      committedTextRef.current = "";
      speechAltsRef.current = [];
      const pluginTriggers = (memoryRef.current.plugins || [])
        .filter((p) => p.enabled)
        .map((p) => p.trigger);
      let cleaned = repairWithUserContext(
        raw.trim(),
        memoryRef.current.city,
        pluginTriggers
      );
      // Strip optional leading wake phrase so both direct speech and "Hey Ultron ..." work cleanly
      cleaned = cleaned
        .replace(/^(?:hey|hi|ok|okay|hello)\s+(?:ultron|altron|oltron)[,.\s]*/i, "")
        .trim();
      if (isLikelyNoiseOrEcho(cleaned)) return;
      if (sendingRef.current || coreStateRef.current === "thinking") return;

      sendingRef.current = true;
      const oldRec = wakeRecRef.current;
      wakeRecRef.current = null;
      if (oldRec) {
        oldRec.onresult = null;
        oldRec.onerror = null;
        oldRec.onend = null;
        try { oldRec.abort(); } catch { /* ignore */ }
      }
      setLiveTranscript(cleaned);
      sendMessage(cleaned, undefined, alts);
    },
    [isLikelyNoiseOrEcho, sendMessage]
  );

  const resolveSpeechLang = useCallback((): string => {
    const pref = memoryRef.current.speechLang || "auto";
    if (pref !== "auto") return pref;
    return memoryRef.current.language === "hindi" ? "hi-IN" : "en-IN";
  }, []);

  const isNativeBgListening = useCallback((): boolean => {
    if (typeof window === "undefined") return false;
    try {
      const bridge = (
        window as unknown as { UltronAndroid?: { getStatusJson?: () => string } }
      ).UltronAndroid;
      if (!bridge?.getStatusJson) return false;
      const parsed = JSON.parse(bridge.getStatusJson()) as { bgRunning?: boolean };
      return Boolean(parsed?.bgRunning);
    } catch {
      return false;
    }
  }, []);

  const destroyWebRecognizer = useCallback(() => {
    const old = wakeRecRef.current;
    wakeRecRef.current = null;
    if (!old) return;
    old.onresult = null;
    old.onerror = null;
    old.onend = null;
    try {
      old.abort();
    } catch {
      // ignore
    }
  }, []);

  const pauseQuietly = useCallback(
    (msg?: string) => {
      destroyWebRecognizer();
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      if (restartTimerRef.current) {
        clearTimeout(restartTimerRef.current);
        restartTimerRef.current = null;
      }
      quietPausedRef.current = true;
      setQuietPaused(true);
      setCoreStateSync("idle");
      if (msg) showNotice("ok", msg);
    },
    [destroyWebRecognizer, setCoreStateSync, showNotice]
  );

  const startContinuousListening = useCallback(() => {
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setCoreStateSync("idle");
      return;
    }
    if (!wakeActiveRef.current || quietPausedRef.current || sendingRef.current) return;
    if (coreStateRef.current === "speaking" || coreStateRef.current === "thinking") return;

    // CRITICAL: Inside the Android APK, if native background service (BG ON) is already using the mic,
    // do NOT start a second competing WebView recognizer — that causes infinite ding-boop mic wars!
    if (isNativeBgListening()) {
      destroyWebRecognizer();
      setCoreStateSync("idle");
      setLiveTranscript("");
      return;
    }

    destroyWebRecognizer();
    gestureNeededRef.current = false;

    committedTextRef.current = "";
    speechAltsRef.current = [];

    try {
      const rec = new Ctor();
      rec.lang = resolveSpeechLang();
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 5;
      wakeRecRef.current = rec;
      setCoreStateSync("listening");
      setLiveTranscript("");

      let heardSpeechInSession = false;
      let sessionError = "";

      rec.onresult = (ev) => {
        if (wakeRecRef.current !== rec) return;
        if (coreStateRef.current === "speaking" || sendingRef.current) return;
        const pluginTriggers = (memoryRef.current.plugins || [])
          .filter((p) => p.enabled)
          .map((p) => p.trigger);

        const segments: string[] = [];
        let lastAlts: SpeechAlternativeLike[] = [];
        for (let i = 0; i < ev.results.length; i++) {
          const res = ev.results[i];
          if (!res || !res[0]?.transcript) continue;
          const segText = res[0].transcript.trim();
          if (segText) segments.push(segText);

          if (i === ev.results.length - 1) {
            const altsArr: SpeechAlternativeLike[] = [];
            for (let k = 0; k < Math.min(res.length || 1, 5); k++) {
              const alt = res[k];
              if (alt?.transcript) altsArr.push(alt);
            }
            lastAlts = altsArr;
          }
        }

        const stitched = segments.join(" ").trim();
        if (!stitched) return;

        // Ignore tiny random room-noise single-character blips & filler noises
        const cleanedNoiseCheck = stitched.replace(/[^a-zA-Z0-9\u0900-\u097F]/g, "");
        if (cleanedNoiseCheck.length < 2) return;

        heardSpeechInSession = true;
        errorStreakRef.current = 0;

        const candidates: SpeechAlternativeLike[] = [{ transcript: stitched, confidence: 0.9 }];
        if (lastAlts.length > 1) {
          const prefix = segments.slice(0, -1).join(" ").trim();
          for (let k = 1; k < lastAlts.length; k++) {
            const altFull = prefix
              ? `${prefix} ${lastAlts[k].transcript.trim()}`
              : lastAlts[k].transcript.trim();
            candidates.push({
              transcript: altFull,
              confidence: lastAlts[k].confidence,
            });
          }
        }

        const { best, extras } = pickBestTranscript(
          candidates,
          memoryRef.current.city,
          pluginTriggers
        );
        if (!best) return;

        committedTextRef.current = best;
        speechAltsRef.current = extras;
        setLiveTranscript(best);

        const waitMs = getAdaptiveSilenceMs(best);
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = setTimeout(() => {
          const ready = committedTextRef.current.trim();
          const readyAlts = [...speechAltsRef.current];
          if (ready) commitSpokenText(ready, readyAlts);
        }, waitMs);
      };

      rec.onerror = (ev) => {
        if (wakeRecRef.current !== rec) return;
        const err = ev.error || "unknown";
        sessionError = err;
        if (err === "not-allowed" || err === "service-not-allowed" || err === "audio-capture") {
          wakeActiveRef.current = false;
          setWakeEnabled(false);
          setCoreStateSync("idle");
          try {
            localStorage.setItem(WAKE_STORAGE_KEY, "0");
          } catch {
            // ignore
          }
          showNotice(
            "warn",
            err === "audio-capture"
              ? "Microphone unavailable or busy with another app."
              : "Allow microphone permission & open over HTTPS to use voice."
          );
        }
      };

      rec.onend = () => {
        if (wakeRecRef.current !== rec) return;
        wakeRecRef.current = null;
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
        const leftover = committedTextRef.current.trim();
        const leftoverAlts = [...speechAltsRef.current];
        if (leftover && !sendingRef.current && coreStateRef.current !== "speaking") {
          errorStreakRef.current = 0;
          commitSpokenText(leftover, leftoverAlts);
          return;
        }
        if (!wakeActiveRef.current || quietPausedRef.current || sendingRef.current || coreStateRef.current === "speaking") {
          return;
        }

        // Fatal permission/hardware errors already paused in onerror
        if (
          sessionError === "not-allowed" ||
          sessionError === "service-not-allowed" ||
          sessionError === "audio-capture"
        ) {
          return;
        }

        // On Android, every SpeechRecognition.start() plays an unmuteable OS beep!
        // Stop cleanly after a quiet session/timeout instead of looping ding-boop forever.
        if (isAndroidBrowser()) {
          if (!heardSpeechInSession || sessionError === "no-speech" || sessionError === "aborted" || sessionError === "network") {
            pauseQuietly("Mic paused on silence to stop Android beep. Tap orb to listen.");
            return;
          }
          // Even if speech happened earlier in the session, avoid rapid restart spam if it aborted
          pauseQuietly();
          return;
        }

        // Desktop browsers are silent, so allow up to 3 quiet retries before parking cleanly
        if (!heardSpeechInSession) {
          errorStreakRef.current += 1;
        } else {
          errorStreakRef.current = 0;
        }
        if (errorStreakRef.current >= 3) {
          pauseQuietly("Mic paused (quiet). Tap orb to resume.");
          return;
        }
        const backoffMs =
          errorStreakRef.current === 0 ? 350 : 1500 * errorStreakRef.current;
        rearmListeningFast(backoffMs);
      };

      rec.start();
    } catch {
      gestureNeededRef.current = true;
      setCoreStateSync("idle");
    }
  }, [commitSpokenText, destroyWebRecognizer, isNativeBgListening, pauseQuietly, rearmListeningFast, resolveSpeechLang, setCoreStateSync, showNotice]);

  useEffect(() => {
    startContinuousRef.current = startContinuousListening;
  }, [startContinuousListening]);

  // Restart live mic ONLY when user actually changes Mic Language in Settings (skip initial mount!)
  useEffect(() => {
    const langKey = `${memory.speechLang || "auto"}:${memory.language}`;
    if (!prevLangRef.current) {
      prevLangRef.current = langKey;
      return;
    }
    if (prevLangRef.current === langKey) return;
    prevLangRef.current = langKey;
    if (
      wakeActiveRef.current &&
      !quietPausedRef.current &&
      coreStateRef.current === "listening" &&
      !sendingRef.current &&
      !isNativeBgListening()
    ) {
      errorStreakRef.current = 0;
      rearmListeningFast(250);
    }
  }, [memory.speechLang, memory.language, isNativeBgListening, rearmListeningFast]);

  const toggleWakeExplicit = useCallback(() => {
    if (wakeActiveRef.current && !quietPausedRef.current) {
      wakeActiveRef.current = false;
      quietPausedRef.current = false;
      gestureNeededRef.current = false;
      setQuietPaused(false);
      setWakeEnabled(false);
      destroyWebRecognizer();
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      setCoreStateSync("idle");
      try {
        localStorage.setItem(WAKE_STORAGE_KEY, "0");
      } catch {
        // ignore
      }
      showNotice("ok", "Continuous mic paused.");
      return;
    }

    // Resume / turn ON cleanly (exactly ONE rec.start call!)
    quietPausedRef.current = false;
    gestureNeededRef.current = false;
    errorStreakRef.current = 0;
    setQuietPaused(false);
    try {
      localStorage.setItem(WAKE_STORAGE_KEY, "1");
    } catch {
      // ignore
    }
    if (isNativeBgListening()) {
      showNotice("ok", "Android BG service is active. Toggle BG OFF in Settings to use in-app mic.");
      return;
    }
    if (wakeActiveRef.current) {
      // Was only quiet-paused; restart directly without toggling wakeEnabled
      startContinuousRef.current();
    } else {
      wakeActiveRef.current = true;
      setWakeEnabled(true);
    }
  }, [destroyWebRecognizer, isNativeBgListening, setCoreStateSync, showNotice]);

  // Core tap interrupts speech or pauses/resumes continuous listening (no double-start side effects!)
  const handleCoreTap = useCallback(() => {
    if (coreState === "speaking") {
      stopSpeaking();
      errorStreakRef.current = 0;
      quietPausedRef.current = false;
      setQuietPaused(false);
      rearmListeningFast(280);
      return;
    }
    if (coreState === "thinking") return;
    toggleWakeExplicit();
  }, [coreState, rearmListeningFast, stopSpeaking, toggleWakeExplicit]);

  // Start listening cleanly once prefs are hydrated (never auto-start competing mic inside Android APK)
  useEffect(() => {
    if (!prefsReady) return;
    wakeActiveRef.current = wakeEnabled;
    if (!wakeEnabled) {
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      destroyWebRecognizer();
      wakeLockRef.current?.release().catch(() => {});
      wakeLockRef.current = null;
      if (coreStateRef.current === "listening") setCoreStateSync("idle");
      return;
    }

    const Ctor = getSpeechCtor();
    if (!Ctor && !isNativeBgListening()) {
      showNotice("warn", "Continuous voice needs Chrome (Android/Desktop).");
      setWakeEnabled(false);
      return;
    }

    if (!quietPausedRef.current) {
      startContinuousListening();
    }

    // React cleanly when native Android BG service toggles ON/OFF (prevents dual-mic conflict)
    const onNativeStatus = () => {
      if (isNativeBgListening()) {
        destroyWebRecognizer();
        if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
        if (coreStateRef.current === "listening") setCoreStateSync("idle");
      }
    };
    window.addEventListener("ultron-native-status", onNativeStatus);

    // Only retry on first non-button gesture if cold-load rec.start() was explicitly blocked by browser policy
    const onFirstGesture = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("button, input, textarea, select, a, label")) return;
      if (
        gestureNeededRef.current &&
        !isNativeAndroidBridgePresent() &&
        wakeActiveRef.current &&
        !quietPausedRef.current &&
        !isNativeBgListening() &&
        !wakeRecRef.current &&
        !sendingRef.current &&
        coreStateRef.current === "idle"
      ) {
        errorStreakRef.current = 0;
        startContinuousListening();
      }
    };
    window.addEventListener("pointerdown", onFirstGesture, { once: true });

    // Screen Wake Lock keeps phone awake while Ultron is actively listening
    const requestWakeLock = async () => {
      try {
        const nav = navigator as unknown as {
          wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock && document.visibilityState === "visible") {
          wakeLockRef.current = await nav.wakeLock.request("screen");
        }
      } catch {
        // ignore unsupported
      }
    };
    requestWakeLock();
    const onVis = () => {
      if (document.visibilityState === "visible" && wakeActiveRef.current) {
        requestWakeLock();
      }
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      window.removeEventListener("ultron-native-status", onNativeStatus);
      window.removeEventListener("pointerdown", onFirstGesture);
      document.removeEventListener("visibilitychange", onVis);
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      destroyWebRecognizer();
      wakeLockRef.current?.release().catch(() => {});
      wakeLockRef.current = null;
    };
  }, [prefsReady, wakeEnabled, destroyWebRecognizer, isNativeBgListening, setCoreStateSync, showNotice, startContinuousListening]);

  const latestAssistant = [...messages]
    .reverse()
    .find((m) => m.role === "assistant");

  const greeting = getTimeOfDayGreeting(memory.name);
  const micActive = wakeEnabled && !quietPaused;
  const fmtTimer = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  return (
    <div className="app-shell">
      {/* Header */}
      <header className="topbar">
        <div className="brand">
          <img src="/icons/icon-192.png" alt="Ultron icon" className="brand-mark" />
          <div className="brand-text">
            <span className="brand-name">ULTRON</span>
            <span className="brand-state">
              <span className={`status-dot ${coreState}`} />
              {coreState === "idle"
                ? quietPaused
                  ? "Standby (Quiet)"
                  : isNativeApp
                    ? micActive
                      ? "In-App Mic"
                      : "Standby"
                    : micActive
                      ? "Live · Always On"
                      : "Mic Paused"
                : coreState}
            </span>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={() => setShowVision(true)}
            aria-label="Visual Awareness (Camera / Screen)"
            title="Camera / Screen Vision"
          >
            <Camera size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setShowClipboard(true)}
            aria-label="Clipboard Intelligence"
            title="Clipboard AI"
          >
            <Clipboard size={16} />
          </button>
          <button
            id="wake-toggle-btn"
            type="button"
            className={`icon-btn ${micActive ? "green-active" : ""}`}
            onClick={toggleWakeExplicit}
            aria-label="Toggle continuous always-on listening"
            title="Continuous listening"
          >
            <Radio size={16} />
          </button>
          <button
            id="mute-toggle-btn"
            type="button"
            className={`icon-btn ${autoSpeak ? "active" : ""}`}
            onClick={() => {
              if (autoSpeak) stopSpeaking();
              setAutoSpeak((v) => !v);
            }}
            aria-label="Toggle voice output"
          >
            {autoSpeak ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
        </div>
      </header>

      {/* Main Pane */}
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
                wakeEnabled={micActive}
              />

              <div className="readout-box">
                {coreState === "listening" ? (
                  <>
                    <span className="readout-role">Listening Live</span>
                    <p className="readout-text">
                      {liveTranscript || "Just speak — I'm listening…"}
                    </p>
                  </>
                ) : coreState === "thinking" ? (
                  <>
                    <span className="readout-role">Processing</span>
                    <p className="readout-hint">Instant reply coming…</p>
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
                    <span className="readout-role">{greeting.label}</span>
                    <p className="readout-hint">
                      {memory.city ? `${memory.city} · ` : ""}
                      {quietPaused
                        ? "Mic paused quietly on silence — tap the orb to resume."
                        : isNativeApp
                          ? "Tap the orb to talk (BG toggle is in Settings)."
                          : micActive
                            ? "Listening is active — just speak."
                            : "Mic paused — tap the orb to listen."}
                    </p>
                  </>
                )}
              </div>

              {latestAssistant?.toolResults && latestAssistant.toolResults.length > 0 && (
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
            {messages.length > 0 && (
              <div className="row" style={{ justifyContent: "flex-end" }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={clearChatAndSaveSummary}
                >
                  <Trash2 size={12} /> Save Summary & Clear
                </button>
              </div>
            )}
            {messages.length === 0 ? (
              <div className="empty-state">
                <MessageSquare size={28} color="#e63946" />
                <h2>{greeting.label}</h2>
                <p style={{ fontSize: 13 }}>
                  Use voice, camera vision, file upload, or ask for weather, flights, news, code review, or autonomous plans.
                </p>
              </div>
            ) : (
              messages.map((m) => (
                <div key={m.id} className={`msg ${m.role}`}>
                  <div className="msg-bubble">
                    {m.attachmentName && (
                      <div style={{ fontSize: 10.5, opacity: 0.8, marginBottom: 4 }}>
                        📎 {m.attachmentName}
                      </div>
                    )}
                    {m.text}
                  </div>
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
                      <>
                        <button
                          type="button"
                          className="msg-replay"
                          onClick={() => speakText(m.text)}
                        >
                          <Volume2 size={11} /> Speak
                        </button>
                        <button
                          type="button"
                          className="msg-replay"
                          onClick={() => {
                            navigator.clipboard?.writeText(m.text).catch(() => {});
                            setCopiedId(m.id);
                            window.setTimeout(() => setCopiedId(null), 1600);
                          }}
                        >
                          <Copy size={11} /> {copiedId === m.id ? "Copied" : "Copy"}
                        </button>
                      </>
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
            memory={memory}
            onUpdateMemory={updateMemory}
            onAskUltron={(prompt) => {
              setTab("chat");
              sendMessage(prompt);
            }}
            onStartTimer={(t) => {
              setActiveTimer(t);
              showNotice("ok", `Timer started: ${t.label}`);
            }}
          />
        )}

        {tab === "settings" && (
          <SettingsView
            memory={memory}
            onUpdateMemory={updateMemory}
            wakeEnabled={micActive}
            onToggleWake={toggleWakeExplicit}
            autoSpeak={autoSpeak}
            onToggleAutoSpeak={() => setAutoSpeak((v) => !v)}
            onTestVoice={() =>
              speakText(
                memory.name
                  ? `Ultron version 2 online, ${memory.name}. All systems nominal.`
                  : "Ultron version 2 online. Voice core and vision systems are nominal."
              )
            }
            status={status}
            onRefreshStatus={refreshStatus}
            canInstallPwa={Boolean(installPrompt)}
            onInstallPwa={async () => {
              if (!installPrompt) return;
              await installPrompt.prompt();
              const choice = await installPrompt.userChoice;
              if (choice.outcome === "accepted") {
                setInstallPrompt(null);
                showNotice("ok", "Ultron installed on your home screen.");
              }
            }}
          />
        )}
      </main>

      {/* Active Floating Timer HUD */}
      {activeTimer && (
        <div className="timer-hud">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Timer size={14} color="#ff4d5a" /> {activeTimer.label} · {fmtTimer(timerLeft)}
          </span>
          <button
            type="button"
            onClick={() => setActiveTimer(null)}
            aria-label="Cancel timer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Pending File / Image Attachment Pill */}
      {attachment && (
        <div className="attachment-pill">
          <span>📎 {attachment.name}</span>
          <button type="button" onClick={() => setAttachment(null)} aria-label="Remove">
            <X size={13} />
          </button>
        </div>
      )}

      {/* Composer */}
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
              type="button"
              className="composer-btn"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach file or image"
            >
              <Paperclip size={17} />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.json,.csv,.js,.ts,.tsx,.py,.html,.css,.log,image/*"
              className="hidden-file"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFilePick(f);
                e.target.value = "";
              }}
            />
            <button
              id="composer-mic-btn"
              type="button"
              className={`composer-btn ${micActive ? "mic-active" : ""}`}
              onClick={handleCoreTap}
              aria-label="Toggle continuous listening"
              title="Pause/Resume continuous mic"
            >
              {micActive ? <Mic size={18} /> : <MicOff size={18} />}
            </button>
            <input
              id="composer-text-input"
              className="composer-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Ultron anything…"
              autoComplete="off"
            />
            <button
              id="composer-send-btn"
              type="submit"
              className="composer-btn send-btn"
              disabled={(!input.trim() && !attachment) || coreState === "thinking"}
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

      {/* Modals */}
      {showVision && (
        <VisionModal
          onClose={() => setShowVision(false)}
          onCapture={(att, prompt) => {
            setShowVision(false);
            setTab("chat");
            sendMessage(prompt, att);
          }}
        />
      )}
      {showClipboard && (
        <ClipboardBar
          language={memory.language}
          onClose={() => setShowClipboard(false)}
          onSendToChat={(text) => {
            setTab("chat");
            setInput(text);
          }}
        />
      )}
    </div>
  );
}
