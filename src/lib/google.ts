import { getGoogleTokens, setGoogleTokens, type GoogleTokens } from "./session";
import type { CalendarMeeting, YouTubeChannelStats, YouTubeComment } from "./types";

const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/calendar.events",
  "openid",
  "email",
];

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function resolveBaseUrl(requestUrl: string): string {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  }
  const url = new URL(requestUrl);
  return `${url.protocol}//${url.host}`;
}

export function buildGoogleAuthUrl(redirectUri: string, state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID || "",
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GOOGLE_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeCodeForTokens(
  code: string,
  redirectUri: string
): Promise<GoogleTokens> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID || "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google token exchange failed: ${errText}`);
  }

  const data = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
  };

  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expiry_date: Date.now() + (data.expires_in ?? 3600) * 1000,
    scope: data.scope,
  };
}

export async function getValidGoogleAccessToken(): Promise<string | null> {
  const tokens = await getGoogleTokens();
  if (!tokens?.access_token) return null;

  const isExpiring = !tokens.expiry_date || Date.now() > tokens.expiry_date - 60_000;
  if (!isExpiring) return tokens.access_token;

  if (!tokens.refresh_token || !isGoogleOAuthConfigured()) {
    return tokens.access_token;
  }

  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID || "",
        client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
        refresh_token: tokens.refresh_token,
        grant_type: "refresh_token",
      }),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as { access_token: string; expires_in?: number };
    const updated: GoogleTokens = {
      ...tokens,
      access_token: data.access_token,
      expiry_date: Date.now() + (data.expires_in ?? 3600) * 1000,
    };
    await setGoogleTokens(updated);
    return updated.access_token;
  } catch {
    return null;
  }
}

export async function fetchYouTubeChannelStats(
  accessToken: string
): Promise<YouTubeChannelStats> {
  const channelRes = await fetch(
    "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true",
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }
  );

  if (!channelRes.ok) {
    const msg = await channelRes.text();
    throw new Error(`YouTube API error (${channelRes.status}): ${msg}`);
  }

  const channelJson = (await channelRes.json()) as {
    items?: Array<{
      id: string;
      snippet: {
        title: string;
        customUrl?: string;
        thumbnails?: { default?: { url?: string }; medium?: { url?: string } };
      };
      statistics: {
        subscriberCount?: string;
        viewCount?: string;
        videoCount?: string;
      };
      contentDetails?: {
        relatedPlaylists?: { uploads?: string };
      };
    }>;
  };

  const ch = channelJson.items?.[0];
  if (!ch) {
    return {
      configured: true,
      title: "No YouTube Channel Found",
      subscriberCount: 0,
      viewCount: 0,
      videoCount: 0,
      recentVideos: [],
      error: "This Google account does not have an active YouTube channel.",
    };
  }

  const uploadsId = ch.contentDetails?.relatedPlaylists?.uploads;
  let recentVideos: YouTubeChannelStats["recentVideos"] = [];

  if (uploadsId) {
    const playlistRes = await fetch(
      `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${encodeURIComponent(uploadsId)}&maxResults=5`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      }
    );

    if (playlistRes.ok) {
      const playlistJson = (await playlistRes.json()) as {
        items?: Array<{
          snippet: { title: string; publishedAt: string };
          contentDetails: { videoId: string };
        }>;
      };
      const items = playlistJson.items || [];
      recentVideos = items.map((item) => ({
        id: item.contentDetails.videoId,
        title: item.snippet.title,
        publishedAt: item.snippet.publishedAt,
      }));

      // Enrich with view counts
      const ids = recentVideos.map((v) => v.id).filter(Boolean);
      if (ids.length > 0) {
        const statsRes = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${encodeURIComponent(ids.join(","))}`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
            cache: "no-store",
          }
        );
        if (statsRes.ok) {
          const statsJson = (await statsRes.json()) as {
            items?: Array<{ id: string; statistics?: { viewCount?: string } }>;
          };
          const viewMap = new Map(
            (statsJson.items || []).map((it) => [it.id, Number(it.statistics?.viewCount || 0)])
          );
          recentVideos = recentVideos.map((v) => ({ ...v, viewCount: viewMap.get(v.id) }));
        }
      }
    }
  }

  return {
    configured: true,
    title: ch.snippet.title,
    handle: ch.snippet.customUrl,
    subscriberCount: Number(ch.statistics.subscriberCount || 0),
    viewCount: Number(ch.statistics.viewCount || 0),
    videoCount: Number(ch.statistics.videoCount || 0),
    thumbnailUrl: ch.snippet.thumbnails?.medium?.url || ch.snippet.thumbnails?.default?.url,
    recentVideos,
  };
}

export async function fetchYouTubeLatestComments(
  accessToken: string,
  maxResults = 6
): Promise<YouTubeComment[]> {
  // Get channel ID first
  const chRes = await fetch(
    "https://www.googleapis.com/youtube/v3/channels?part=id&mine=true",
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }
  );
  if (!chRes.ok) {
    throw new Error(`YouTube channel lookup failed (${chRes.status})`);
  }
  const chJson = (await chRes.json()) as { items?: Array<{ id: string }> };
  const channelId = chJson.items?.[0]?.id;
  if (!channelId) return [];

  const res = await fetch(
    `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&allThreadsRelatedToChannelId=${encodeURIComponent(channelId)}&maxResults=${Math.min(maxResults, 20)}&order=time`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`YouTube comments error (${res.status}): ${errText}`);
  }

  const json = (await res.json()) as {
    items?: Array<{
      id: string;
      snippet: {
        topLevelComment: {
          snippet: {
            authorDisplayName: string;
            textOriginal?: string;
            textDisplay?: string;
            likeCount?: number;
            publishedAt: string;
          };
        };
      };
    }>;
  };

  return (json.items || []).map((item) => {
    const s = item.snippet.topLevelComment.snippet;
    return {
      id: item.id,
      author: s.authorDisplayName,
      text: s.textOriginal || s.textDisplay || "",
      likeCount: Number(s.likeCount || 0),
      publishedAt: s.publishedAt,
    };
  });
}

export async function fetchCalendarMeetings(
  accessToken: string,
  daysAhead = 7
): Promise<CalendarMeeting[]> {
  const timeMin = new Date().toISOString();
  const timeMax = new Date(Date.now() + daysAhead * 86_400_000).toISOString();

  const params = new URLSearchParams({
    timeMin,
    timeMax,
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "15",
  });

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Calendar API error (${res.status}): ${errText}`);
  }

  const json = (await res.json()) as {
    items?: Array<{
      id: string;
      summary?: string;
      description?: string;
      location?: string;
      htmlLink?: string;
      hangoutLink?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    }>;
  };

  return (json.items || []).map((ev) => ({
    id: ev.id,
    title: ev.summary || "Untitled Meeting",
    start: ev.start?.dateTime || ev.start?.date || "",
    end: ev.end?.dateTime || ev.end?.date || "",
    description: ev.description,
    location: ev.location,
    htmlLink: ev.htmlLink,
    meetLink: ev.hangoutLink,
  }));
}

export async function createCalendarMeeting(
  accessToken: string,
  input: {
    title: string;
    startIso: string;
    durationMinutes?: number;
    description?: string;
    location?: string;
  }
): Promise<CalendarMeeting> {
  const startDate = new Date(input.startIso);
  if (Number.isNaN(startDate.getTime())) {
    throw new Error("Invalid meeting start date/time.");
  }
  const duration = input.durationMinutes && input.durationMinutes > 0 ? input.durationMinutes : 30;
  const endDate = new Date(startDate.getTime() + duration * 60_000);

  const res = await fetch(
    "https://www.googleapis.com/calendar/v3/calendars/primary/events",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        summary: input.title,
        description: input.description || "Scheduled via Ultron AI",
        location: input.location,
        start: { dateTime: startDate.toISOString() },
        end: { dateTime: endDate.toISOString() },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Calendar create failed (${res.status}): ${errText}`);
  }

  const ev = (await res.json()) as {
    id: string;
    summary?: string;
    description?: string;
    location?: string;
    htmlLink?: string;
    hangoutLink?: string;
    start?: { dateTime?: string; date?: string };
    end?: { dateTime?: string; date?: string };
  };

  return {
    id: ev.id,
    title: ev.summary || input.title,
    start: ev.start?.dateTime || ev.start?.date || startDate.toISOString(),
    end: ev.end?.dateTime || ev.end?.date || endDate.toISOString(),
    description: ev.description,
    location: ev.location,
    htmlLink: ev.htmlLink,
    meetLink: ev.hangoutLink,
  };
}
