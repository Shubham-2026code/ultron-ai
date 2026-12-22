"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  Plus,
  RefreshCw,
  Search,
  TrendingUp,
  PlaySquare,
} from "lucide-react";
import type {
  AppConfigStatus,
  CalendarMeeting,
  StockQuote,
  YouTubeChannelStats,
  YouTubeComment,
} from "@/lib/types";
import ToolCard from "./ToolCard";

const POPULAR_TICKERS = ["RELIANCE.NS", "TCS.NS", "INFY.NS", "^NSEI", "NVDA", "AAPL"];

const TASK_CHECKLIST = [
  "YouTube stats, latest comments & upload ideas",
  "Google Calendar meeting list & quick creation",
  "Calls prep & follow-up reminders in memory",
  "Live US + Indian NSE stock quotes (info only)",
  "Voice-spoken daily briefing in Hinglish / English",
  "Wake phrase \"Hey Ultron\" + Add to Home Screen",
];

interface ToolsViewProps {
  status: AppConfigStatus | null;
  onAskUltron: (prompt: string) => void;
}

export default function ToolsView({ status, onAskUltron }: ToolsViewProps) {
  // Stock lookup
  const [symbol, setSymbol] = useState("RELIANCE.NS");
  const [stock, setStock] = useState<StockQuote | null>(null);
  const [stockLoading, setStockLoading] = useState(false);
  const [stockError, setStockError] = useState("");

  // YouTube
  const [ytLoading, setYtLoading] = useState(false);
  const [ytStats, setYtStats] = useState<YouTubeChannelStats | null>(null);
  const [ytComments, setYtComments] = useState<YouTubeComment[]>([]);
  const [ytMessage, setYtMessage] = useState("");

  // Calendar
  const [calLoading, setCalLoading] = useState(false);
  const [meetings, setMeetings] = useState<CalendarMeeting[]>([]);
  const [calMessage, setCalMessage] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newStart, setNewStart] = useState(() => {
    const d = new Date(Date.now() + 3600_000);
    d.setMinutes(0, 0, 0);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 16);
  });
  const [creating, setCreating] = useState(false);

  const loadStock = useCallback(async (ticker: string) => {
    setStockLoading(true);
    setStockError("");
    try {
      const res = await fetch(`/api/stocks?symbol=${encodeURIComponent(ticker)}`);
      const raw = await res.text();
      let data: Partial<StockQuote> & { error?: string } = {};
      try {
        data = JSON.parse(raw);
      } catch {
        throw new Error(`Stock service returned HTTP ${res.status}.`);
      }
      if (!res.ok) throw new Error(data.error || "Quote failed");
      setStock(data as StockQuote);
    } catch (err) {
      setStockError(err instanceof Error ? err.message : "Could not load stock");
    } finally {
      setStockLoading(false);
    }
  }, []);

  const loadYouTube = useCallback(async () => {
    setYtLoading(true);
    setYtMessage("");
    try {
      const res = await fetch("/api/youtube");
      const data = await res.json();
      if (data.stats) setYtStats(data.stats as YouTubeChannelStats);
      if (Array.isArray(data.comments)) setYtComments(data.comments as YouTubeComment[]);
      if (data.error) setYtMessage(String(data.error));
    } catch {
      setYtMessage("Could not reach YouTube API route.");
    } finally {
      setYtLoading(false);
    }
  }, []);

  const loadCalendar = useCallback(async () => {
    setCalLoading(true);
    setCalMessage("");
    try {
      const res = await fetch("/api/calendar");
      const data = await res.json();
      if (Array.isArray(data.meetings)) setMeetings(data.meetings as CalendarMeeting[]);
      if (data.error) setCalMessage(String(data.error));
    } catch {
      setCalMessage("Could not reach Calendar API route.");
    } finally {
      setCalLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStock("RELIANCE.NS");
    if (status?.googleConnected) {
      loadYouTube();
      loadCalendar();
    }
  }, [status?.googleConnected, loadStock, loadYouTube, loadCalendar]);

  const handleCreateMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newStart) return;
    setCreating(true);
    setCalMessage("");
    try {
      const iso = new Date(newStart).toISOString();
      const res = await fetch("/api/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: newTitle.trim(), startIso: iso, durationMinutes: 30 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not schedule meeting");
      setNewTitle("");
      await loadCalendar();
    } catch (err) {
      setCalMessage(err instanceof Error ? err.message : "Create failed");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="section-view">
      <div>
        <h1 className="page-title">Ultron Tools</h1>
        <p className="page-subtitle">
          Direct mobile controls for stocks, YouTube, Calendar & daily tasks.
        </p>
      </div>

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
            id="stock-ticker-input"
            className="input"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            placeholder="RELIANCE.NS, TCS, NVDA, AAPL"
          />
          <button
            id="stock-fetch-btn"
            type="submit"
            className="btn btn-primary"
            disabled={stockLoading}
          >
            <Search size={15} /> {stockLoading ? "..." : "Check"}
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
        {stock && (
          <ToolCard
            result={{ tool: "stock_quote", title: stock.symbol, data: stock }}
          />
        )}
      </section>

      {/* YouTube */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <PlaySquare size={17} /> YouTube Studio
          </div>
          <span className={`badge ${status?.googleConnected ? "ok" : "warn"}`}>
            {status?.googleConnected ? "Connected" : "Connect"}
          </span>
        </div>

        {!status?.googleConnected ? (
          <>
            <p className="page-subtitle">
              {status?.googleOAuthConfigured
                ? "Connect your Google account in Settings to pull live channel stats and comments."
                : "Add GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in .env.local / Vercel env, then connect Google in Settings."}
            </p>
            <div className="row">
              {status?.googleOAuthConfigured && (
                <a href="/api/auth/google" className="btn btn-primary btn-sm">
                  Connect Google
                </a>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onAskUltron("Give me 3 viral YouTube Shorts upload ideas for my niche")}
              >
                Ask for Video Ideas
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="row">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={loadYouTube}
                disabled={ytLoading}
              >
                <RefreshCw size={13} /> Refresh
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onAskUltron("Analyze my YouTube stats and suggest 3 video ideas")}
              >
                Get Upload Ideas
              </button>
            </div>
            {ytMessage && <div className="mini-item-sub">{ytMessage}</div>}
            {ytStats && (
              <ToolCard
                result={{ tool: "youtube_stats", title: "YouTube", data: ytStats }}
              />
            )}
            {ytComments.length > 0 && (
              <ToolCard
                result={{
                  tool: "youtube_comments",
                  title: "Comments",
                  data: ytComments,
                }}
              />
            )}
          </>
        )}
      </section>

      {/* Google Calendar */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <Calendar size={17} /> Google Calendar
          </div>
          <span className={`badge ${status?.googleConnected ? "ok" : "warn"}`}>
            {status?.googleConnected ? "Connected" : "Connect"}
          </span>
        </div>

        {!status?.googleConnected ? (
          <p className="page-subtitle">
            {status?.googleOAuthConfigured
              ? "Sign in with Google in Settings to list and create meetings directly from your phone."
              : "Enable Google Calendar API in Google Cloud Console and add your OAuth keys to activate."}
          </p>
        ) : (
          <>
            <form className="field" onSubmit={handleCreateMeeting}>
              <label htmlFor="meeting-title">Quick Create Meeting (30 min)</label>
              <input
                id="meeting-title"
                className="input"
                placeholder="Sponsor call / Edit review"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
              <div className="row" style={{ marginTop: 6 }}>
                <input
                  id="meeting-start"
                  type="datetime-local"
                  className="input flex-1"
                  value={newStart}
                  onChange={(e) => setNewStart(e.target.value)}
                />
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={creating || !newTitle.trim()}
                >
                  <Plus size={14} /> Add
                </button>
              </div>
            </form>

            {calMessage && <div className="mini-item-sub">{calMessage}</div>}
            <div className="mini-list">
              {meetings.length === 0 ? (
                <div className="mini-item-sub">No upcoming meetings in the next 7 days.</div>
              ) : (
                meetings.slice(0, 6).map((m) => (
                  <div key={m.id} className="mini-item">
                    <div className="row" style={{ justifyContent: "space-between" }}>
                      <div className="mini-item-title">{m.title}</div>
                      {m.htmlLink && (
                        <a href={m.htmlLink} target="_blank" rel="noreferrer">
                          <ExternalLink size={12} color="#a69599" />
                        </a>
                      )}
                    </div>
                    <div className="mini-item-sub">
                      {new Date(m.start).toLocaleString()}
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </section>

      {/* Task Checklist (ultron_tasks.md) */}
      <section className="card">
        <div className="card-head">
          <div className="card-title">
            <CheckCircle2 size={17} /> Ultron Mission List
          </div>
          <span className="badge">ultron_tasks.md</span>
        </div>
        <div className="mini-list">
          {TASK_CHECKLIST.map((item) => (
            <div key={item} className="mini-item">
              <div className="mini-item-title" style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <CheckCircle2 size={14} color="#e63946" />
                <span>{item}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
