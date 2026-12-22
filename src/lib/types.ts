export type CoreState = "idle" | "listening" | "thinking" | "speaking" | "error";

export type ResponseLanguage = "hinglish" | "english" | "hindi";

export interface MemoryFact {
  id: string;
  text: string;
  category: "profile" | "preference" | "youtube" | "goal" | "note";
  createdAt: string;
}

export interface MemoryState {
  enabled: boolean;
  name: string;
  niche: string;
  preferences: string;
  language: ResponseLanguage;
  facts: MemoryFact[];
}

export interface YouTubeChannelStats {
  configured: boolean;
  title: string;
  handle?: string;
  subscriberCount: number;
  viewCount: number;
  videoCount: number;
  thumbnailUrl?: string;
  recentVideos: Array<{
    id: string;
    title: string;
    publishedAt: string;
    viewCount?: number;
  }>;
  error?: string;
}

export interface YouTubeComment {
  id: string;
  author: string;
  text: string;
  likeCount: number;
  publishedAt: string;
  videoTitle?: string;
}

export interface CalendarMeeting {
  id: string;
  title: string;
  start: string;
  end: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  meetLink?: string;
}

export interface StockQuote {
  symbol: string;
  shortName: string;
  currency: string;
  price: number;
  previousClose: number;
  change: number;
  changePercent: number;
  dayHigh: number;
  dayLow: number;
  exchange: string;
  marketState?: string;
  fetchedAt: string;
  analysis: string;
  disclaimer: string;
}

export interface ToolResult {
  tool:
    | "youtube_stats"
    | "youtube_comments"
    | "youtube_ideas"
    | "calendar_list"
    | "calendar_create"
    | "stock_quote"
    | "memory_save"
    | "daily_briefing";
  title: string;
  data: unknown;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: string;
  toolResults?: ToolResult[];
  demoMode?: boolean;
}

export interface AppConfigStatus {
  geminiConfigured: boolean;
  geminiModel: string;
  elevenLabsConfigured: boolean;
  voiceIdConfigured: boolean;
  googleOAuthConfigured: boolean;
  googleConnected: boolean;
  sessionSecretConfigured: boolean;
  serverMemoryWritable: boolean;
}

export const DEFAULT_MEMORY: MemoryState = {
  enabled: true,
  name: "",
  niche: "",
  preferences: "Concise, sharp, voice-friendly replies. Deep, confident tone.",
  language: "hinglish",
  facts: [],
};
