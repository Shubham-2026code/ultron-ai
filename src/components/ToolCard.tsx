"use client";

import {
  Bell,
  Bot,
  Brain,
  Calendar,
  CloudSun,
  ExternalLink,
  Globe,
  MessageSquare,
  Newspaper,
  Plane,
  PlaySquare,
  Puzzle,
  Send,
  Sparkles,
  Timer,
  TrendingUp,
} from "lucide-react";
import { downloadReminderIcs } from "@/lib/actions";
import type {
  ActionLinkData,
  ActiveTimer,
  AgentPlanData,
  CalendarMeeting,
  FlightSearchData,
  MemoryFact,
  NewsItem,
  SearchResultData,
  SmartReminder,
  StockQuote,
  ToolResult,
  UltronPlugin,
  WeatherReport,
  YouTubeChannelStats,
  YouTubeComment,
} from "@/lib/types";

function formatCompact(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(num);
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ToolCard({ result }: { result: ToolResult }) {
  if (result.tool === "weather_report") {
    const w = result.data as WeatherReport;
    return (
      <div className="tool-card">
        <div className="tool-card-header">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <CloudSun size={13} /> {w.city}
          </span>
          <span>{w.condition}</span>
        </div>
        <div className="stock-price-row">
          <div>
            <div className="stock-symbol">{w.temperatureC}°C</div>
            <div className="stock-name">Feels {w.feelsLikeC}°C · H {w.highC}° / L {w.lowC}°</div>
          </div>
          <div style={{ textAlign: "right", fontSize: 11.5, color: "#a69599" }}>
            <div>Humidity {w.humidity}%</div>
            <div>Rain {w.precipChance}% · Wind {w.windKph} km/h</div>
          </div>
        </div>
        <p className="stock-analysis">{w.advice}</p>
      </div>
    );
  }

  if (result.tool === "news_list") {
    const items = result.data as NewsItem[];
    return (
      <div className="tool-card">
        <div className="tool-card-header">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Newspaper size={13} /> {result.title}
          </span>
          <span>{items.length}</span>
        </div>
        <div className="mini-list">
          {items.slice(0, 5).map((n, idx) => (
            <a
              key={`${n.link}_${idx}`}
              href={n.link}
              target="_blank"
              rel="noreferrer"
              className="mini-item"
            >
              <div className="mini-item-title">{n.title}</div>
              <div className="mini-item-sub" style={{ display: "flex", justifyContent: "space-between" }}>
                <span>{n.source}</span>
                <ExternalLink size={11} />
              </div>
            </a>
          ))}
        </div>
      </div>
    );
  }

  if (result.tool === "web_search") {
    const s = result.data as SearchResultData;
    return (
      <div className="tool-card">
        <div className="tool-card-header">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Globe size={13} /> {s.mode} · {s.provider}
          </span>
        </div>
        <p className="stock-analysis" style={{ color: "#f5eff0", whiteSpace: "pre-wrap" }}>
          {s.answer}
        </p>
        {s.sources.length > 0 && (
          <div className="chip-row">
            {s.sources.slice(0, 4).map((src, i) => (
              <a
                key={`${src.url}_${i}`}
                href={src.url}
                target="_blank"
                rel="noreferrer"
                className="chip"
                style={{ fontSize: 11, padding: "5px 10px" }}
              >
                <ExternalLink size={11} /> {src.title.slice(0, 26)}
              </a>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (result.tool === "flight_search") {
    const f = result.data as FlightSearchData;
    return (
      <div className="tool-card">
        <div className="tool-card-header">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Plane size={13} /> {f.from} → {f.to}
          </span>
          <span>{f.date}</span>
        </div>
        <p className="stock-analysis">{f.summary}</p>
        {f.options.length > 0 && (
          <div className="mini-list">
            {f.options.map((opt, i) => (
              <div key={i} className="mini-item">
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <span className="mini-item-title">{opt.airline}</span>
                  <span className="stock-change up">{opt.estimatedPrice}</span>
                </div>
                <div className="mini-item-sub">
                  {opt.duration} {opt.summary ? `· ${opt.summary}` : ""}
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="row">
          <a href={f.googleFlightsUrl} target="_blank" rel="noreferrer" className="btn btn-primary btn-sm flex-1">
            Google Flights
          </a>
          <a href={f.skyscannerUrl} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm flex-1">
            Skyscanner
          </a>
        </div>
      </div>
    );
  }

  if (result.tool === "action_link") {
    const a = result.data as ActionLinkData;
    return (
      <div className="tool-card">
        <div className="tool-card-header">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Send size={13} /> {a.kind}
          </span>
        </div>
        {a.preview && <div className="mini-item-sub">&quot;{a.preview}&quot;</div>}
        <a
          href={a.url}
          target="_blank"
          rel="noreferrer"
          className="btn btn-primary btn-sm"
          onClick={() => {
            if (a.kind === "instagram" && a.preview) {
              navigator.clipboard?.writeText(a.preview).catch(() => {});
            }
          }}
        >
          <ExternalLink size={13} /> {a.label}
        </a>
      </div>
    );
  }

  if (result.tool === "reminder_add") {
    const r = result.data as SmartReminder;
    return (
      <div className="tool-card">
        <div className="tool-card-header">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Bell size={13} /> Smart Reminder
          </span>
          <span>{r.priority}</span>
        </div>
        <div className="mini-item-title">{r.title}</div>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="mini-item-sub">{formatDateTime(r.dueAt)}</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => downloadReminderIcs(r.title, r.dueAt)}
          >
            <Calendar size={12} /> Add OS Alarm (.ics)
          </button>
        </div>
      </div>
    );
  }

  if (result.tool === "timer_set") {
    const t = result.data as ActiveTimer;
    return (
      <div className="tool-card">
        <div className="tool-card-header">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Timer size={13} /> Timer Started
          </span>
          <span>{Math.round(t.totalSeconds)}s</span>
        </div>
        <div className="mini-item-sub" style={{ color: "#f5eff0" }}>
          {t.label} — live countdown active above the mic bar.
        </div>
      </div>
    );
  }

  if (result.tool === "agent_plan") {
    const p = result.data as AgentPlanData;
    return (
      <div className="tool-card">
        <div className="tool-card-header">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Bot size={13} /> Autonomous Plan
          </span>
          <span>{p.steps.length} steps</span>
        </div>
        <div className="mini-item-title">{p.goal}</div>
        <div className="mini-list">
          {p.steps.map((s) => (
            <div key={s.step} className="mini-item">
              <div className="mini-item-sub" style={{ color: "#f5eff0" }}>
                <strong>{s.step}.</strong> {s.title}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (result.tool === "plugin_register") {
    const plg = result.data as UltronPlugin;
    return (
      <div className="tool-card">
        <div className="tool-card-header">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Puzzle size={13} /> Skill Learned
          </span>
          <span>{plg.trigger}</span>
        </div>
        <div className="mini-item-title">{plg.name}</div>
        <div className="mini-item-sub">{plg.instructions}</div>
      </div>
    );
  }

  if (result.tool === "stock_quote") {
    const q = result.data as StockQuote;
    const isUp = q.change >= 0;
    return (
      <div className="tool-card">
        <div className="tool-card-header">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <TrendingUp size={13} /> {q.exchange}
          </span>
          <span>{q.currency}</span>
        </div>
        <div className="stock-price-row">
          <div>
            <div className="stock-symbol">{q.symbol}</div>
            <div className="stock-name">{q.shortName}</div>
          </div>
          <div>
            <div className="stock-price">{q.price.toFixed(2)}</div>
            <div className={`stock-change ${isUp ? "up" : "down"}`}>
              {isUp ? "+" : ""}
              {q.change.toFixed(2)} ({isUp ? "+" : ""}
              {q.changePercent.toFixed(2)}%)
            </div>
          </div>
        </div>
        <p className="stock-analysis">{q.analysis}</p>
        <p className="disclaimer">{q.disclaimer}</p>
      </div>
    );
  }

  if (result.tool === "youtube_stats") {
    const stats = result.data as YouTubeChannelStats;
    return (
      <div className="tool-card">
        <div className="tool-card-header">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <PlaySquare size={13} /> {stats.title}
          </span>
          {stats.handle && <span>{stats.handle}</span>}
        </div>
        <div className="stats-grid">
          <div className="stat-tile">
            <div className="stat-val">{formatCompact(stats.subscriberCount)}</div>
            <div className="stat-lbl">Subscribers</div>
          </div>
          <div className="stat-tile">
            <div className="stat-val">{formatCompact(stats.viewCount)}</div>
            <div className="stat-lbl">Views</div>
          </div>
          <div className="stat-tile">
            <div className="stat-val">{formatCompact(stats.videoCount)}</div>
            <div className="stat-lbl">Videos</div>
          </div>
        </div>
      </div>
    );
  }

  if (result.tool === "youtube_comments") {
    const comments = result.data as YouTubeComment[];
    return (
      <div className="tool-card">
        <div className="tool-card-header">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <MessageSquare size={13} /> Latest Comments
          </span>
          <span>{comments.length}</span>
        </div>
        <div className="mini-list">
          {comments.slice(0, 4).map((c) => (
            <div key={c.id} className="mini-item">
              <div className="mini-item-title">{c.author}</div>
              <div className="mini-item-sub">{c.text}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (result.tool === "calendar_list") {
    const meetings = result.data as CalendarMeeting[];
    return (
      <div className="tool-card">
        <div className="tool-card-header">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Calendar size={13} /> Upcoming Meetings
          </span>
          <span>{meetings.length}</span>
        </div>
        {meetings.length === 0 ? (
          <div className="mini-item-sub">No upcoming meetings in this window.</div>
        ) : (
          <div className="mini-list">
            {meetings.slice(0, 5).map((m) => (
              <div key={m.id} className="mini-item">
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <div className="mini-item-title">{m.title}</div>
                  {m.htmlLink && (
                    <a href={m.htmlLink} target="_blank" rel="noreferrer">
                      <ExternalLink size={12} color="#a69599" />
                    </a>
                  )}
                </div>
                <div className="mini-item-sub">{formatDateTime(m.start)}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (result.tool === "calendar_create") {
    const m = result.data as CalendarMeeting;
    return (
      <div className="tool-card">
        <div className="tool-card-header">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Calendar size={13} /> Meeting Scheduled
          </span>
        </div>
        <div className="mini-item">
          <div className="mini-item-title">{m.title}</div>
          <div className="mini-item-sub">{formatDateTime(m.start)}</div>
        </div>
      </div>
    );
  }

  if (result.tool === "memory_save") {
    const fact = result.data as MemoryFact;
    return (
      <div className="tool-card">
        <div className="tool-card-header">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Brain size={13} /> Remembered
          </span>
          <span>{fact.category}</span>
        </div>
        <div className="mini-item-sub" style={{ color: "#f5eff0" }}>
          {fact.text}
        </div>
      </div>
    );
  }

  if (result.tool === "daily_briefing") {
    const data = result.data as {
      weather?: WeatherReport | null;
      meetings?: CalendarMeeting[];
      youtube?: YouTubeChannelStats | null;
      openRemindersCount?: number;
      googleConnected?: boolean;
    };
    return (
      <div className="tool-card">
        <div className="tool-card-header">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Sparkles size={13} /> Daily Briefing v2
          </span>
        </div>
        {data.weather && (
          <div className="mini-item-sub">
            Weather: {data.weather.city} · {data.weather.temperatureC}°C, {data.weather.condition}
          </div>
        )}
        {typeof data.openRemindersCount === "number" && (
          <div className="mini-item-sub">Open reminders: {data.openRemindersCount}</div>
        )}
        {data.youtube && (
          <div className="mini-item-sub">
            YouTube: {data.youtube.title} · {formatCompact(data.youtube.subscriberCount)} subs
          </div>
        )}
        {Array.isArray(data.meetings) && data.googleConnected && (
          <div className="mini-item-sub">Today&apos;s meetings: {data.meetings.length}</div>
        )}
      </div>
    );
  }

  return null;
}
