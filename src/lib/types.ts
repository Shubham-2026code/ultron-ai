export type CoreState = "idle" | "listening" | "thinking" | "speaking" | "error";

export type ResponseLanguage = "hinglish" | "english" | "hindi";

export type SpeechLangOption = "auto" | "en-IN" | "hi-IN" | "mr-IN" | "en-US";

export type SearchMode = "search" | "news" | "research" | "price" | "compare";

export type ClipboardAction = "translate" | "summarize" | "explain" | "fix";

export interface MemoryFact {
  id: string;
  text: string;
  category: "profile" | "preference" | "youtube" | "goal" | "project" | "note";
  createdAt: string;
}

export interface UltronPlugin {
  id: string;
  name: string;
  trigger: string;
  description: string;
  instructions: string;
  enabled: boolean;
  createdAt: string;
}

export interface SmartReminder {
  id: string;
  title: string;
  dueAt: string; // ISO string
  done: boolean;
  priority: "low" | "normal" | "high";
  createdAt: string;
}

export interface ActiveTimer {
  id: string;
  label: string;
  endsAt: number; // unix ms
  totalSeconds: number;
}

export interface WatchTopic {
  id: string;
  topic: string;
  lastCheckedAt?: string;
  lastHeadline?: string;
}

export interface SessionSummary {
  id: string;
  summary: string;
  createdAt: string;
  consumed: boolean;
}

export interface MemoryState {
  enabled: boolean;
  name: string;
  niche: string;
  city: string;
  projects: string;
  preferences: string;
  language: ResponseLanguage;
  speechLang?: SpeechLangOption;
  proactiveEnabled: boolean;
  chimesEnabled: boolean;
  proactiveAudioGate: boolean;
  affectiveDialog: boolean;
  companionWebhookUrl: string;
  facts: MemoryFact[];
  plugins: UltronPlugin[];
  reminders: SmartReminder[];
  watchTopics: WatchTopic[];
  pendingSessionSummary: SessionSummary | null;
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

export interface WeatherReport {
  city: string;
  region?: string;
  country?: string;
  temperatureC: number;
  feelsLikeC: number;
  humidity: number;
  windKph: number;
  condition: string;
  isDay: boolean;
  highC: number;
  lowC: number;
  precipChance: number;
  advice: string;
  fetchedAt: string;
}

export interface NewsItem {
  title: string;
  link: string;
  source: string;
  pubDate: string;
}

export interface SearchResultData {
  mode: SearchMode;
  query: string;
  provider: "gemini-grounded" | "duckduckgo" | "google-news-rss";
  answer: string;
  sources: Array<{ title: string; url: string; snippet?: string }>;
}

export interface FlightOption {
  airline: string;
  summary: string;
  estimatedPrice?: string;
  duration?: string;
}

export interface FlightSearchData {
  from: string;
  to: string;
  date: string;
  provider: "gemini-grounded" | "deeplink";
  summary: string;
  options: FlightOption[];
  googleFlightsUrl: string;
  skyscannerUrl: string;
}

export interface ActionLinkData {
  kind: "whatsapp" | "telegram" | "sms" | "email" | "instagram" | "youtube" | "url" | "android_intent" | "webhook";
  label: string;
  url: string;
  preview?: string;
}

export interface AgentPlanData {
  goal: string;
  steps: Array<{ step: number; title: string; detail: string; tool?: string; status: "pending" | "ready" }>;
  summary: string;
}

export interface AttachmentPayload {
  kind: "image" | "file";
  name: string;
  mimeType: string;
  dataBase64?: string;
  textContent?: string;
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
    | "daily_briefing"
    | "weather_report"
    | "news_list"
    | "web_search"
    | "flight_search"
    | "action_link"
    | "reminder_add"
    | "timer_set"
    | "agent_plan"
    | "plugin_register";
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
  attachmentName?: string;
  attachmentPreviewUrl?: string;
  emotionHint?: string;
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

export const DEFAULT_PLUGINS: UltronPlugin[] = [
  {
    id: "builtin_code_reviewer",
    name: "Code Reviewer",
    trigger: "review code",
    description: "Sharp inline bug finding, fixes, and performance notes.",
    instructions:
      "When asked to review or debug code, inspect for bugs, edge cases, and security issues first, then give a concise fixed snippet.",
    enabled: true,
    createdAt: "2026-12-24T00:00:00.000Z",
  },
  {
    id: "builtin_creator_hooks",
    name: "Viral Hook Writer",
    trigger: "write hook",
    description: "Generates scroll-stopping YouTube Shorts / Reels hooks.",
    instructions:
      "Write 3 punchy 1-line hooks tailored to the user's YouTube niche, followed by the strongest CTA.",
    enabled: true,
    createdAt: "2026-12-24T00:00:00.000Z",
  },
];

export const DEFAULT_MEMORY: MemoryState = {
  enabled: true,
  name: "",
  niche: "",
  city: "Mumbai",
  projects: "",
  preferences: "Concise, sharp, voice-friendly replies. Deep, confident tone.",
  language: "hinglish",
  speechLang: "auto",
  proactiveEnabled: true,
  chimesEnabled: true,
  proactiveAudioGate: true,
  affectiveDialog: true,
  companionWebhookUrl: "",
  facts: [],
  plugins: DEFAULT_PLUGINS,
  reminders: [],
  watchTopics: [
    { id: "wt_ai", topic: "AI tools & Gemini" },
    { id: "wt_india", topic: "India Tech & Startups" },
  ],
  pendingSessionSummary: null,
};
