"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Calendar,
  CheckCircle2,
  CloudSun,
  Code2,
  ExternalLink,
  Gamepad2,
  Globe,
  Newspaper,
  Plane,
  PlaySquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  Timer,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { buildMessageLink, buildYouTubeLink, downloadReminderIcs } from "@/lib/actions";
import type {
  ActiveTimer,
  AppConfigStatus,
  CalendarMeeting,
  FlightSearchData,
  MemoryState,
  NewsItem,
  SearchMode,
  SearchResultData,
  SmartReminder,
  StockQuote,
  WeatherReport,
  YouTubeChannelStats,
  YouTubeComment,
} from "@/lib/types";
import ToolCard from "./ToolCard";
import QrPairCard from "./QrPairCard";

const POPULAR_TICKERS = ["RELIANCE.NS", "TCS.NS", "INFY.NS", "^NSEI", "NVDA", "AAPL"];
const SEARCH_MODES: SearchMode[] = ["search", "news", "research", "price", "compare"];

interface ToolsViewProps {
  status: AppConfigStatus | null;
  memory: MemoryState;
  onUpdateMemory: (next: MemoryState) => void;
  onAskUltron: (prompt: string) => void;
  onStartTimer: (timer: ActiveTimer) => void;
}

export default function ToolsView({
  status,
  memory,
  onUpdateMemory,
  onAskUltron,
  onStartTimer,
}: ToolsViewProps) {
  // Weather
  const [city, setCity] = useState(memory.city || "Mumbai");
  const [weather, setWeather] = useState<WeatherReport | null>(null);
  const [wxLoading, setWxLoading] = useState(false);

  // Multi-mode search
  const [searchQ, setSearchQ] = useState("");
  const [searchMode, setSearchMode] = useState<SearchMode>("search");
  const [searchRes, setSearchRes] = useState<SearchResultData | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);

  // Flights
  const [fromCity, setFromCity] = useState("BOM");
  const [toCity, setToCity] = useState("DEL");
  const [flightDate, setFlightDate] = useState(() =>
    new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10)
  );
  const [flightData, setFlightData] = useState<FlightSearchData | null>(null);
  const [flightLoading, setFlightLoading] = useState(false);

  // Watchlist News
  const [newTopic, setNewTopic] = useState("");
  const [watchNews, setWatchNews] = useState<NewsItem[]>([]);
  const [newsLoading, setNewsLoading] = useState(false);

  // Reminders
  const [remTitle, setRemTitle] = useState("");
  const [remDue, setRemDue] = useState(() => {
    const d = new Date(Date.now() + 3600_000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 16);
  });

  // Message composer
  const [msgPlatform, setMsgPlatform] = useState<
    "whatsapp" | "telegram" | "sms" | "email" | "instagram"
  >("whatsapp");
  const [msgText, setMsgText] = useState("");
  const [msgTo, setMsgTo] = useState("");

  // YouTube quick play
  const [ytQuery, setYtQuery] = useState("");

  // Stocks
  const [symbol, setSymbol] = useState("RELIANCE.NS");
  const [stock, setStock] = useState<StockQuote | null>(null);
  const [stockLoading, setStockLoading] = useState(false);
  const [stockError, setStockError] = useState("");

  // YouTube Studio
  const [ytStats, setYtStats] = useState<YouTubeChannelStats | null>(null);
  const [ytComments, setYtComments] = useState<YouTubeComment[]>([]);

  // Calendar
  const [meetings, setMeetings] = useState<CalendarMeeting[]>([]);

  // Companion webhook ping
  const [webhookStatus, setWebhookStatus] = useState("");

  const loadWeather = useCallback(async (target: string) => {
    setWxLoading(true);
    try {
      const res = await fetch(`/api/weather?city=${encodeURIComponent(target)}`);
      const data = await res.json();
      if (res.ok) setWeather(data as WeatherReport);
    } finally {
      setWxLoading(false);
    }
  }, []);

  const loadStock = useCallback(async (ticker: string) => {
    setStockLoading(true);
    setStockError("");
    try {
      const res = await fetch(`/api/stocks?symbol=${encodeURIComponent(ticker)}`);
      const raw = await res.text();
      const data = JSON.parse(raw);
      if (!res.ok) throw new Error(data.error || "Quote failed");
      setStock(data as StockQuote);
    } catch (err) {
      setStockError(err instanceof Error ? err.message : "Could not load stock");
    } finally {
      setStockLoading(false);
    }
  }, []);

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQ.trim()) return;
    setSearchLoading(true);
    try {
      const res = await fetch(
        `/api/search?mode=${encodeURIComponent(searchMode)}&q=${encodeURIComponent(searchQ.trim())}`
      );
      if (res.ok) setSearchRes((await res.json()) as SearchResultData);
    } finally {
      setSearchLoading(false);
    }
  };

  const runFlights = async (e: React.FormEvent) => {
    e.preventDefault();
    setFlightLoading(true);
    try {
      const res = await fetch(
        `/api/flights?from=${encodeURIComponent(fromCity)}&to=${encodeURIComponent(toCity)}&date=${encodeURIComponent(flightDate)}`
      );
      if (res.ok) setFlightData((await res.json()) as FlightSearchData);
    } finally {
      setFlightLoading(false);
    }
  };

  const checkWatchlist = useCallback(async () => {
    const topic = memory.watchTopics[0]?.topic || "India Tech";
    setNewsLoading(true);
    try {
      const res = await fetch(`/api/news?topic=${encodeURIComponent(topic)}&limit=5`);
      const data = await res.json();
      if (Array.isArray(data.items)) setWatchNews(data.items as NewsItem[]);
    } finally {
      setNewsLoading(false);
    }
  }, [memory.watchTopics]);

  useEffect(() => {
    loadWeather(memory.city || "Mumbai");
    loadStock("RELIANCE.NS");
    checkWatchlist();
    if (status?.googleConnected) {
      fetch("/api/youtube")
        .then((r) => r.json())
        .then((d) => {
          if (d.stats) setYtStats(d.stats as YouTubeChannelStats);
          if (Array.isArray(d.comments)) setYtComments(d.comments as YouTubeComment[]);
        })
        .catch(() => {});
      fetch("/api/calendar")
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d.meetings)) setMeetings(d.meetings as CalendarMeeting[]);
        })
        .catch(() => {});
    }
  }, [memory.city, status?.googleConnected, loadWeather, loadStock, checkWatchlist]);

  const addReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    const rem: SmartReminder = {
      id: `rem_${Date.now()}`,
      title: remTitle.trim(),
      dueAt: new Date(remDue).toISOString(),
      done: false,
      priority: "normal",
      createdAt: new Date().toISOString(),
    };
    onUpdateMemory({ ...memory, reminders: [rem, ...memory.reminders] });
    setRemTitle("");
  };

  const addWatchTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopic.trim()) return;
    onUpdateMemory({
      ...memory,
      watchTopics: [
        { id: `wt_${Date.now()}`, topic: newTopic.trim() },
        ...memory.watchTopics,
      ],
    });
    setNewTopic("");
  };

  const triggerWebhook = async (action: string) => {
    if (!memory.companionWebhookUrl.trim()) {
      setWebhookStatus("Set a Companion Webhook URL in Settings first.");
      return;
    }
    setWebhookStatus(`Sending "${action}"…`);
    try {
      const res = await fetch(memory.companionWebhookUrl.trim(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, source: "ultron-mobile" }),
      });
      setWebhookStatus(res.ok ? `Triggered "${action}" on companion!` : `HTTP ${res.status}`);
    } catch {
      setWebhookStatus("Could not reach companion webhook (check HTTPS/CORS).");
    }
  };

  const msgLink = buildMessageLink(msgPlatform, msgText, msgTo);
  const ytLink = ytQuery.trim() ? buildYouTubeLink(ytQuery) : null;

  return (
    <div className="section-view">
      <div>
        <h1 className="page-title">Ultron Tools v2</h1>
        <p className="page-subtitle">
          Weather, Grounded Search, Flights, Reminders, Messaging, Code, YouTube & QR Pairing.
        </p>
      </div>

      {/* Live Weather */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <CloudSun size={17} /> Live Weather
          </div>
          <span className="badge ok">Open-Meteo</span>
        </div>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            loadWeather(city);
          }}
        >
          <input
            className="input flex-1"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Mumbai, Delhi, Pune…"
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={wxLoading}>
            {wxLoading ? "…" : "Check"}
          </button>
        </form>
        {weather && (
          <ToolCard result={{ tool: "weather_report", title: weather.city, data: weather }} />
        )}
      </section>

      {/* Multi-Mode Web Search */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <Globe size={17} /> Multi-Mode Web Search
          </div>
          <span className="badge ok">Gemini + DDG</span>
        </div>
        <div className="chip-row">
          {SEARCH_MODES.map((m) => (
            <button
              key={m}
              type="button"
              className="chip"
              style={
                searchMode === m
                  ? { borderColor: "#ff4d5a", background: "rgba(230,57,70,0.18)" }
                  : undefined
              }
              onClick={() => setSearchMode(m)}
            >
              {m.toUpperCase()}
            </button>
          ))}
        </div>
        <form className="row" onSubmit={runSearch}>
          <input
            className="input flex-1"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder={`Search in ${searchMode} mode…`}
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={searchLoading}>
            <Search size={14} />
          </button>
        </form>
        {searchRes && (
          <ToolCard result={{ tool: "web_search", title: searchRes.query, data: searchRes }} />
        )}
      </section>

      {/* Smart Reminders & Timers */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <Bell size={17} /> Smart Reminders & Timers
          </div>
        </div>
        <div className="chip-row">
          {[
            { label: "1m Timer", secs: 60 },
            { label: "5m Timer", secs: 300 },
            { label: "25m Focus", secs: 1500 },
          ].map((t) => (
            <button
              key={t.label}
              type="button"
              className="chip"
              onClick={() =>
                onStartTimer({
                  id: `tmr_${Date.now()}`,
                  label: t.label,
                  totalSeconds: t.secs,
                  endsAt: Date.now() + t.secs * 1000,
                })
              }
            >
              <Timer size={13} /> {t.label}
            </button>
          ))}
        </div>
        <form className="field" onSubmit={addReminder}>
          <input
            className="input"
            value={remTitle}
            onChange={(e) => setRemTitle(e.target.value)}
            placeholder="Upload YouTube short / Call client…"
          />
          <div className="row" style={{ marginTop: 6 }}>
            <input
              type="datetime-local"
              className="input flex-1"
              value={remDue}
              onChange={(e) => setRemDue(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-sm">
              <Plus size={14} /> Add
            </button>
          </div>
        </form>
        {memory.reminders.length > 0 && (
          <div className="mini-list">
            {memory.reminders.slice(0, 6).map((r) => (
              <div key={r.id} className="fact-item">
                <div style={{ flex: 1 }}>
                  <div
                    className="mini-item-title"
                    style={{ textDecoration: r.done ? "line-through" : "none" }}
                  >
                    {r.title}
                  </div>
                  <div className="mini-item-sub">
                    {new Date(r.dueAt).toLocaleString()}
                  </div>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ padding: "4px 7px", fontSize: 10 }}
                    onClick={() => downloadReminderIcs(r.title, r.dueAt)}
                  >
                    .ics
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateMemory({
                        ...memory,
                        reminders: memory.reminders.map((x) =>
                          x.id === r.id ? { ...x, done: !x.done } : x
                        ),
                      })
                    }
                    aria-label="Toggle reminder"
                  >
                    <CheckCircle2 size={16} color={r.done ? "#2ecc71" : "#746367"} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateMemory({
                        ...memory,
                        reminders: memory.reminders.filter((x) => x.id !== r.id),
                      })
                    }
                    aria-label="Delete reminder"
                  >
                    <Trash2 size={14} color="#a69599" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Flight Finder */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <Plane size={17} /> Flight Finder
          </div>
        </div>
        <form className="field" onSubmit={runFlights}>
          <div className="row">
            <input
              className="input flex-1"
              value={fromCity}
              onChange={(e) => setFromCity(e.target.value.toUpperCase())}
              placeholder="From (BOM)"
            />
            <input
              className="input flex-1"
              value={toCity}
              onChange={(e) => setToCity(e.target.value.toUpperCase())}
              placeholder="To (DEL)"
            />
          </div>
          <div className="row" style={{ marginTop: 6 }}>
            <input
              type="date"
              className="input flex-1"
              value={flightDate}
              onChange={(e) => setFlightDate(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-sm" disabled={flightLoading}>
              {flightLoading ? "…" : "Find Flights"}
            </button>
          </div>
        </form>
        {flightData && (
          <ToolCard result={{ tool: "flight_search", title: "Flights", data: flightData }} />
        )}
      </section>

      {/* Send Message + YouTube Play */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <Send size={17} /> Send Message & Quick Actions
          </div>
        </div>
        <div className="row">
          <select
            className="select"
            style={{ width: 120 }}
            value={msgPlatform}
            onChange={(e) =>
              setMsgPlatform(
                e.target.value as "whatsapp" | "telegram" | "sms" | "email" | "instagram"
              )
            }
          >
            <option value="whatsapp">WhatsApp</option>
            <option value="telegram">Telegram</option>
            <option value="sms">SMS</option>
            <option value="email">Email</option>
            <option value="instagram">Instagram</option>
          </select>
          <input
            className="input flex-1"
            value={msgTo}
            onChange={(e) => setMsgTo(e.target.value)}
            placeholder="Optional phone/email"
          />
        </div>
        <input
          className="input"
          value={msgText}
          onChange={(e) => setMsgText(e.target.value)}
          placeholder="Message to compose…"
        />
        {msgText.trim() && (
          <a
            href={msgLink.url}
            target="_blank"
            rel="noreferrer"
            className="btn btn-primary btn-sm"
            onClick={() => {
              if (msgPlatform === "instagram") {
                navigator.clipboard?.writeText(msgText).catch(() => {});
              }
            }}
          >
            <ExternalLink size={13} /> {msgLink.label}
          </a>
        )}
        <div className="row" style={{ marginTop: 4 }}>
          <input
            className="input flex-1"
            value={ytQuery}
            onChange={(e) => setYtQuery(e.target.value)}
            placeholder="Search & play on YouTube…"
          />
          {ytLink && (
            <a href={ytLink.url} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
              <PlaySquare size={14} /> Play
            </a>
          )}
        </div>
      </section>

      {/* Background Topic Monitoring */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <Newspaper size={17} /> Background Topic Monitor
          </div>
          <button
            type="button"
            className="badge"
            onClick={checkWatchlist}
            disabled={newsLoading}
          >
            <RefreshCw size={10} style={{ verticalAlign: "middle", marginRight: 3 }} />
            Check
          </button>
        </div>
        <form className="row" onSubmit={addWatchTopic}>
          <input
            className="input flex-1"
            value={newTopic}
            onChange={(e) => setNewTopic(e.target.value)}
            placeholder="Watch topic (e.g. NIFTY, SpaceX)…"
          />
          <button type="submit" className="btn btn-primary btn-sm">
            <Plus size={14} />
          </button>
        </form>
        <div className="chip-row">
          {memory.watchTopics.map((wt) => (
            <button
              key={wt.id}
              type="button"
              className="chip"
              onClick={() =>
                onUpdateMemory({
                  ...memory,
                  watchTopics: memory.watchTopics.filter((x) => x.id !== wt.id),
                })
              }
            >
              {wt.topic} ×
            </button>
          ))}
        </div>
        {watchNews.length > 0 && (
          <ToolCard result={{ tool: "news_list", title: "Watched Headlines", data: watchNews }} />
        )}
      </section>

      {/* Live Stock Quote */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <TrendingUp size={17} /> Live Stock Quote
          </div>
          <span className="badge ok">Live</span>
        </div>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            loadStock(symbol);
          }}
        >
          <input
            className="input flex-1"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            placeholder="RELIANCE.NS, TCS, NVDA"
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={stockLoading}>
            {stockLoading ? "…" : "Check"}
          </button>
        </form>
        <div className="chip-row">
          {POPULAR_TICKERS.map((t) => (
            <button
              key={t}
              type="button"
              className="chip"
              onClick={() => {
                setSymbol(t);
                loadStock(t);
              }}
            >
              {t.replace(".NS", "")}
            </button>
          ))}
        </div>
        {stockError && <div className="disclaimer">{stockError}</div>}
        {stock && <ToolCard result={{ tool: "stock_quote", title: stock.symbol, data: stock }} />}
      </section>

      {/* Code Helper + YouTube + Calendar */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <Code2 size={17} /> Code Helper & Creator Studio
          </div>
        </div>
        <div className="chip-row">
          <button
            type="button"
            className="chip"
            onClick={() => onAskUltron("Review my code snippet and find bugs")}
          >
            Review Code
          </button>
          <button
            type="button"
            className="chip"
            onClick={() => onAskUltron("Write 3 viral YouTube Shorts hooks for my niche")}
          >
            Viral Hooks
          </button>
          <button
            type="button"
            className="chip"
            onClick={() => onAskUltron("Plan an autonomous 5-step roadmap to grow my YouTube channel this month")}
          >
            Agent Plan
          </button>
        </div>
        {status?.googleConnected ? (
          <>
            {ytStats && (
              <ToolCard result={{ tool: "youtube_stats", title: "YouTube", data: ytStats }} />
            )}
            {ytComments.length > 0 && (
              <ToolCard
                result={{ tool: "youtube_comments", title: "Comments", data: ytComments }}
              />
            )}
            {meetings.length > 0 && (
              <ToolCard
                result={{ tool: "calendar_list", title: "Meetings", data: meetings }}
              />
            )}
          </>
        ) : (
          <div className="mini-item-sub">
            Connect Google in <strong>Settings</strong> to load live YouTube Studio & Calendar data.
          </div>
        )}
      </section>

      {/* Companion Bridge (OS Control / Steam / Epic honest webhook) */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <Gamepad2 size={17} /> System & Game Updater Bridge
          </div>
          <span className="badge warn">Webhook</span>
        </div>
        <p className="page-subtitle">
          Browsers sandbox Android brightness/volume/WiFi and PC Steam/Epic apps. Connect an optional PC/Tasker webhook URL in Settings to trigger them remotely.
        </p>
        <div className="chip-row">
          <button type="button" className="chip" onClick={() => triggerWebhook("steam_update")}>
            Update Steam Games
          </button>
          <button type="button" className="chip" onClick={() => triggerWebhook("epic_update")}>
            Update Epic Games
          </button>
          <button type="button" className="chip" onClick={() => triggerWebhook("android_focus_mode")}>
            Android Focus Mode
          </button>
        </div>
        {webhookStatus && <div className="mini-item-sub">{webhookStatus}</div>}
      </section>

      {/* QR Code Remote Dashboard Pairing */}
      <QrPairCard />
    </div>
  );
}
