"use client";

import {
  Brain,
  Calendar,
  ExternalLink,
  MessageSquare,
  Sparkles,
  TrendingUp,
  PlaySquare,
} from "lucide-react";
import type {
  CalendarMeeting,
  MemoryFact,
  StockQuote,
  ToolResult,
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
                    <a
                      href={m.htmlLink}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Open in Calendar"
                    >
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
      googleConnected?: boolean;
      meetings?: CalendarMeeting[];
      youtube?: YouTubeChannelStats | null;
      note?: string;
    };
    return (
      <div className="tool-card">
        <div className="tool-card-header">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Sparkles size={13} /> Daily Briefing
          </span>
        </div>
        {data.note && <div className="mini-item-sub">{data.note}</div>}
        {data.youtube && (
          <div className="mini-item-sub">
            YouTube: {data.youtube.title} · {formatCompact(data.youtube.subscriberCount)} subs
          </div>
        )}
        {Array.isArray(data.meetings) && (
          <div className="mini-item-sub">
            Today&apos;s meetings: {data.meetings.length}
          </div>
        )}
      </div>
    );
  }

  return null;
}
