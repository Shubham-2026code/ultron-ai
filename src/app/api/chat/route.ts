import { NextResponse } from "next/server";
import { buildMessageLink, buildSafeUrlLink, buildYouTubeLink } from "@/lib/actions";
import {
  createCalendarMeeting,
  fetchCalendarMeetings,
  fetchYouTubeChannelStats,
  fetchYouTubeLatestComments,
  getValidGoogleAccessToken,
  isGoogleOAuthConfigured,
} from "@/lib/google";
import { buildMemoryPromptContext } from "@/lib/memory";
import { fetchNewsHeadlines } from "@/lib/news";
import { runMultiModeSearch } from "@/lib/search";
import { repairWithUserContext } from "@/lib/speechNormalize";
import { fetchStockQuote } from "@/lib/stocks";
import { fetchWeather } from "@/lib/weather";
import type {
  ActiveTimer,
  AgentPlanData,
  AttachmentPayload,
  ChatMessage,
  FlightSearchData,
  MemoryFact,
  MemoryState,
  SearchMode,
  SmartReminder,
  ToolResult,
  UltronPlugin,
} from "@/lib/types";

export const dynamic = "force-dynamic";

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
  functionCall?: { name: string; args?: Record<string, unknown> };
  functionResponse?: { name: string; response: { result: unknown } };
}

interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}

const TOOL_DECLARATIONS = [
  {
    name: "get_weather",
    description:
      "Get live weather report for a city (defaults to the user's saved city in memory).",
    parameters: {
      type: "OBJECT",
      properties: {
        city: { type: "STRING", description: "City name, e.g. Mumbai, Delhi, Pune" },
      },
    },
  },
  {
    name: "get_latest_news",
    description: "Fetch latest news headlines for any topic or category.",
    parameters: {
      type: "OBJECT",
      properties: {
        topic: { type: "STRING", description: "e.g. India Tech, AI, Cricket, Stock Market" },
        limit: { type: "INTEGER", description: "Number of headlines (1-8)" },
      },
    },
  },
  {
    name: "web_search",
    description:
      "Multi-mode web search: search, news, research, price, or compare (uses Gemini Grounded search first with DuckDuckGo/RSS fallback).",
    parameters: {
      type: "OBJECT",
      properties: {
        query: { type: "STRING", description: "What to search for" },
        mode: {
          type: "STRING",
          enum: ["search", "news", "research", "price", "compare"],
        },
      },
      required: ["query"],
    },
  },
  {
    name: "find_flights",
    description: "Find flight options and quick booking links between two cities/airports.",
    parameters: {
      type: "OBJECT",
      properties: {
        from: { type: "STRING", description: "Origin city or IATA code (e.g. BOM, Mumbai)" },
        to: { type: "STRING", description: "Destination city or IATA code (e.g. DEL, Delhi)" },
        date: { type: "STRING", description: "Date YYYY-MM-DD" },
      },
      required: ["from", "to"],
    },
  },
  {
    name: "youtube_search_play",
    description: "Search and open a YouTube video or topic for the user to play on mobile.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: { type: "STRING", description: "Video title, song, or creator query" },
      },
      required: ["query"],
    },
  },
  {
    name: "send_message",
    description:
      "Compose a ready-to-send message deep link for WhatsApp, Telegram, SMS, Email, or Instagram.",
    parameters: {
      type: "OBJECT",
      properties: {
        platform: {
          type: "STRING",
          enum: ["whatsapp", "telegram", "sms", "email", "instagram"],
        },
        message: { type: "STRING", description: "Message text" },
        recipient: { type: "STRING", description: "Optional phone number or email" },
      },
      required: ["platform", "message"],
    },
  },
  {
    name: "open_url",
    description: "Open a website URL or web app by voice (Browser Control).",
    parameters: {
      type: "OBJECT",
      properties: {
        url: { type: "STRING", description: "Full URL or domain name" },
        label: { type: "STRING", description: "Friendly button label" },
      },
      required: ["url"],
    },
  },
  {
    name: "add_smart_reminder",
    description: "Create a smart reminder stored on the user's phone with optional OS calendar export.",
    parameters: {
      type: "OBJECT",
      properties: {
        title: { type: "STRING", description: "Reminder title" },
        dueIso: { type: "STRING", description: "ISO 8601 due time" },
        priority: { type: "STRING", enum: ["low", "normal", "high"] },
      },
      required: ["title"],
    },
  },
  {
    name: "set_timer",
    description: "Start a live countdown timer with alarm chime on the user's phone.",
    parameters: {
      type: "OBJECT",
      properties: {
        seconds: { type: "INTEGER", description: "Duration in seconds" },
        label: { type: "STRING", description: "Timer label, e.g. Tea, Focus, Break" },
      },
      required: ["seconds"],
    },
  },
  {
    name: "plan_autonomous_task",
    description:
      "Break a complex multi-step goal into a crisp actionable autonomous agent plan.",
    parameters: {
      type: "OBJECT",
      properties: {
        goal: { type: "STRING", description: "High-level user goal" },
        steps: {
          type: "ARRAY",
          items: { type: "STRING" },
          description: "3 to 6 concrete ordered action steps",
        },
        summary: { type: "STRING", description: "Short strategy summary" },
      },
      required: ["goal", "steps"],
    },
  },
  {
    name: "register_plugin",
    description: "Teach Ultron a new persistent custom skill/plugin saved for future launches.",
    parameters: {
      type: "OBJECT",
      properties: {
        name: { type: "STRING", description: "Skill name" },
        trigger: { type: "STRING", description: "Trigger phrase" },
        description: { type: "STRING", description: "Short description" },
        instructions: { type: "STRING", description: "Behavior instructions" },
      },
      required: ["name", "trigger", "instructions"],
    },
  },
  {
    name: "get_youtube_channel_stats",
    description: "Fetch the user's connected YouTube channel statistics and recent videos.",
    parameters: { type: "OBJECT", properties: {} },
  },
  {
    name: "get_youtube_latest_comments",
    description: "Fetch the latest comments on the user's connected YouTube channel.",
    parameters: {
      type: "OBJECT",
      properties: {
        maxResults: { type: "INTEGER", description: "1 to 15" },
      },
    },
  },
  {
    name: "list_calendar_meetings",
    description: "List upcoming Google Calendar meetings.",
    parameters: {
      type: "OBJECT",
      properties: { daysAhead: { type: "INTEGER" } },
    },
  },
  {
    name: "create_calendar_meeting",
    description: "Create a new Google Calendar meeting.",
    parameters: {
      type: "OBJECT",
      properties: {
        title: { type: "STRING" },
        startIso: { type: "STRING" },
        durationMinutes: { type: "INTEGER" },
        description: { type: "STRING" },
      },
      required: ["title", "startIso"],
    },
  },
  {
    name: "get_stock_quote",
    description:
      "Fetch live stock quote and short info-only analysis (US or NSE/BSE like RELIANCE.NS, TCS.NS, NVDA).",
    parameters: {
      type: "OBJECT",
      properties: { symbol: { type: "STRING" } },
      required: ["symbol"],
    },
  },
  {
    name: "remember_fact",
    description: "Save a non-sensitive fact about the user into persistent memory.",
    parameters: {
      type: "OBJECT",
      properties: {
        fact: { type: "STRING" },
        category: {
          type: "STRING",
          enum: ["profile", "preference", "youtube", "goal", "project", "note"],
        },
      },
      required: ["fact"],
    },
  },
  {
    name: "get_daily_briefing",
    description:
      "Gather live weather, today's calendar meetings, open reminders, and YouTube stats for a Proactive 2.0 daily briefing.",
    parameters: { type: "OBJECT", properties: {} },
  },
];

interface SideEffects {
  newFacts: MemoryFact[];
  newReminders: SmartReminder[];
  newTimers: ActiveTimer[];
  newPlugins: UltronPlugin[];
}

async function runTool(
  name: string,
  args: Record<string, unknown>,
  memory: MemoryState | undefined,
  collected: ToolResult[],
  effects: SideEffects
): Promise<unknown> {
  try {
    if (name === "get_weather") {
      const city = String(args.city || memory?.city || "Mumbai");
      const wx = await fetchWeather(city);
      collected.push({ tool: "weather_report", title: `Weather · ${wx.city}`, data: wx });
      return wx;
    }

    if (name === "get_latest_news") {
      const topic = String(args.topic || "India Tech");
      const limit = Number(args.limit || 5);
      const items = await fetchNewsHeadlines(topic, limit);
      collected.push({ tool: "news_list", title: `News · ${topic}`, data: items });
      return items;
    }

    if (name === "web_search") {
      const query = String(args.query || "").trim();
      const mode = (["search", "news", "research", "price", "compare"].includes(
        String(args.mode || "")
      )
        ? String(args.mode)
        : "search") as SearchMode;
      const result = await runMultiModeSearch(query, mode);
      collected.push({
        tool: "web_search",
        title: `${mode.toUpperCase()} · ${query.slice(0, 28)}`,
        data: result,
      });
      return result;
    }

    if (name === "find_flights") {
      const from = String(args.from || memory?.city || "BOM").toUpperCase();
      const to = String(args.to || "DEL").toUpperCase();
      const date =
        String(args.date || "").trim() ||
        new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
      const flight: FlightSearchData = {
        from,
        to,
        date,
        provider: "deeplink",
        summary: `Compare live fares and seat availability from ${from} to ${to} on ${date}.`,
        options: [],
        googleFlightsUrl: `https://www.google.com/travel/flights?q=${encodeURIComponent(
          `Flights from ${from} to ${to} on ${date}`
        )}`,
        skyscannerUrl: `https://www.skyscanner.co.in/transport/flights/${encodeURIComponent(
          from.toLowerCase()
        )}/${encodeURIComponent(to.toLowerCase())}/${date.replace(/-/g, "").slice(2)}/`,
      };
      collected.push({ tool: "flight_search", title: `${from} → ${to}`, data: flight });
      return flight;
    }

    if (name === "youtube_search_play") {
      const query = String(args.query || "");
      const link = buildYouTubeLink(query);
      collected.push({ tool: "action_link", title: "YouTube Control", data: link });
      return link;
    }

    if (name === "send_message") {
      const platform = (["whatsapp", "telegram", "sms", "email", "instagram"].includes(
        String(args.platform || "")
      )
        ? String(args.platform)
        : "whatsapp") as "whatsapp" | "telegram" | "sms" | "email" | "instagram";
      const link = buildMessageLink(
        platform,
        String(args.message || ""),
        String(args.recipient || "")
      );
      collected.push({ tool: "action_link", title: `Message · ${platform}`, data: link });
      return link;
    }

    if (name === "open_url") {
      const link = buildSafeUrlLink(String(args.url || ""), String(args.label || ""));
      collected.push({ tool: "action_link", title: "Open Browser", data: link });
      return link;
    }

    if (name === "add_smart_reminder") {
      const title = String(args.title || "").trim().slice(0, 140);
      if (!title) return { error: "Reminder title required" };
      const dueAt =
        args.dueIso && !Number.isNaN(new Date(String(args.dueIso)).getTime())
          ? new Date(String(args.dueIso)).toISOString()
          : new Date(Date.now() + 3600_000).toISOString();
      const rawPrio = String(args.priority || "normal");
      const priority = (["low", "normal", "high"].includes(rawPrio)
        ? rawPrio
        : "normal") as SmartReminder["priority"];
      const reminder: SmartReminder = {
        id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title,
        dueAt,
        done: false,
        priority,
        createdAt: new Date().toISOString(),
      };
      effects.newReminders.push(reminder);
      collected.push({ tool: "reminder_add", title: "Reminder Saved", data: reminder });
      return { saved: true, reminder };
    }

    if (name === "set_timer") {
      const secs = Math.max(5, Math.min(Number(args.seconds || 60), 14400));
      const label = String(args.label || "Timer").slice(0, 40);
      const timer: ActiveTimer = {
        id: `tmr_${Date.now()}`,
        label,
        totalSeconds: secs,
        endsAt: Date.now() + secs * 1000,
      };
      effects.newTimers.push(timer);
      collected.push({ tool: "timer_set", title: `Timer · ${label}`, data: timer });
      return { started: true, timer };
    }

    if (name === "plan_autonomous_task") {
      const goal = String(args.goal || "Goal");
      const rawSteps = Array.isArray(args.steps) ? args.steps : [];
      const plan: AgentPlanData = {
        goal,
        summary: String(args.summary || "Autonomous multi-step plan ready."),
        steps: rawSteps.slice(0, 8).map((s, idx) => ({
          step: idx + 1,
          title: String(s).slice(0, 120),
          detail: "",
          status: "ready",
        })),
      };
      collected.push({ tool: "agent_plan", title: "Autonomous Plan", data: plan });
      return plan;
    }

    if (name === "register_plugin") {
      const plugin: UltronPlugin = {
        id: `plg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: String(args.name || "Custom Skill").slice(0, 60),
        trigger: String(args.trigger || "skill").slice(0, 60),
        description: String(args.description || "Custom user-taught skill").slice(0, 140),
        instructions: String(args.instructions || "").slice(0, 500),
        enabled: true,
        createdAt: new Date().toISOString(),
      };
      effects.newPlugins.push(plugin);
      collected.push({ tool: "plugin_register", title: "Plugin Learned", data: plugin });
      return { installed: true, plugin };
    }

    if (name === "get_stock_quote") {
      const quote = await fetchStockQuote(String(args.symbol || "RELIANCE.NS"));
      collected.push({ tool: "stock_quote", title: `${quote.symbol} Quote`, data: quote });
      return quote;
    }

    if (name === "remember_fact") {
      if (!memory?.enabled) {
        return { saved: false, message: "Persistent memory is OFF in Settings." };
      }
      const factText = String(args.fact || "").trim().slice(0, 240);
      if (!factText) return { saved: false };
      const rawCat = String(args.category || "note");
      const category = ([
        "profile",
        "preference",
        "youtube",
        "goal",
        "project",
        "note",
      ].includes(rawCat)
        ? rawCat
        : "note") as MemoryFact["category"];
      const fact: MemoryFact = {
        id: `fact_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        text: factText,
        category,
        createdAt: new Date().toISOString(),
      };
      effects.newFacts.push(fact);
      collected.push({ tool: "memory_save", title: "Saved to Memory", data: fact });
      return { saved: true, fact };
    }

    if (name === "get_daily_briefing") {
      const city = memory?.city || "Mumbai";
      const [weather, token] = await Promise.all([
        fetchWeather(city).catch(() => null),
        isGoogleOAuthConfigured() ? getValidGoogleAccessToken() : Promise.resolve(null),
      ]);
      let meetings: unknown[] = [];
      let youtube = null;
      if (token) {
        [meetings, youtube] = await Promise.all([
          fetchCalendarMeetings(token, 1).catch(() => []),
          fetchYouTubeChannelStats(token).catch(() => null),
        ]);
      }
      const openReminders = (memory?.reminders || []).filter((r) => !r.done);
      const payload = {
        weather,
        meetings,
        youtube,
        openRemindersCount: openReminders.length,
        googleConnected: Boolean(token),
      };
      collected.push({ tool: "daily_briefing", title: "Daily Briefing v2", data: payload });
      return payload;
    }

    // Google OAuth tools
    if (
      [
        "get_youtube_channel_stats",
        "get_youtube_latest_comments",
        "list_calendar_meetings",
        "create_calendar_meeting",
      ].includes(name)
    ) {
      if (!isGoogleOAuthConfigured()) {
        return { error: "Google OAuth keys not configured yet." };
      }
      const token = await getValidGoogleAccessToken();
      if (!token) {
        return { error: "Google account not connected. Open Settings → Connect Google." };
      }

      if (name === "get_youtube_channel_stats") {
        const stats = await fetchYouTubeChannelStats(token);
        collected.push({ tool: "youtube_stats", title: "YouTube Stats", data: stats });
        return stats;
      }
      if (name === "get_youtube_latest_comments") {
        const comments = await fetchYouTubeLatestComments(token, Number(args.maxResults || 6));
        collected.push({ tool: "youtube_comments", title: "Latest Comments", data: comments });
        return comments;
      }
      if (name === "list_calendar_meetings") {
        const meetings = await fetchCalendarMeetings(token, Number(args.daysAhead || 7));
        collected.push({ tool: "calendar_list", title: "Upcoming Meetings", data: meetings });
        return meetings;
      }
      if (name === "create_calendar_meeting") {
        const meeting = await createCalendarMeeting(token, {
          title: String(args.title || "Ultron Meeting"),
          startIso: String(args.startIso || ""),
          durationMinutes: Number(args.durationMinutes || 30),
          description: args.description ? String(args.description) : undefined,
        });
        collected.push({ tool: "calendar_create", title: "Meeting Created", data: meeting });
        return meeting;
      }
    }

    return { error: `Unknown tool: ${name}` };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Tool execution failed." };
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      message?: string;
      history?: ChatMessage[];
      memory?: MemoryState;
      timeZone?: string;
      attachment?: AttachmentPayload | null;
      emotionHint?: string;
      speechAlternatives?: string[];
    };

    const rawUserText = (body.message || "").trim();
    const pluginTriggers = (body.memory?.plugins || [])
      .filter((p) => p.enabled)
      .map((p) => p.trigger);
    const userText = rawUserText
      ? repairWithUserContext(rawUserText, body.memory?.city, pluginTriggers)
      : "";
    const speechAlternatives = Array.isArray(body.speechAlternatives)
      ? body.speechAlternatives
          .filter((a) => typeof a === "string" && a.trim().length > 0)
          .slice(0, 4)
      : [];
    const attachment = body.attachment || null;
    if (!userText && !attachment) {
      return NextResponse.json({ error: "Message is required." }, { status: 400 });
    }

    const effects: SideEffects = {
      newFacts: [],
      newReminders: [],
      newTimers: [],
      newPlugins: [],
    };
    const toolResults: ToolResult[] = [];

    const geminiKey = process.env.GEMINI_KEY || process.env.GEMINI_API_KEY;
    if (!geminiKey) {
      // Useful live fallback even without GEMINI_KEY
      const lower = userText.toLowerCase();
      if (lower.includes("weather")) {
        const wx = await fetchWeather(body.memory?.city || "Mumbai").catch(() => null);
        if (wx) {
          toolResults.push({ tool: "weather_report", title: `Weather · ${wx.city}`, data: wx });
          return NextResponse.json({
            reply: `${wx.city}: ${wx.temperatureC}°C, ${wx.condition}. ${wx.advice}`,
            toolResults,
            ...effects,
            demoMode: true,
          });
        }
      }
      if (lower.includes("news")) {
        const items = await fetchNewsHeadlines("India Tech", 5).catch(() => []);
        toolResults.push({ tool: "news_list", title: "Top News", data: items });
        return NextResponse.json({
          reply: items.length
            ? `Top headline: ${items[0].title}. Check the cards below.`
            : "Could not load headlines right now.",
          toolResults,
          ...effects,
          demoMode: true,
        });
      }
      return NextResponse.json({
        reply:
          "Ultron v2 is running in setup mode because GEMINI_KEY isn't set. Try Weather, News, or Live Stocks — or add GEMINI_KEY to unlock full vision, grounding search, and voice tools.",
        toolResults,
        ...effects,
        demoMode: true,
      });
    }

    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    const languageRule =
      body.memory?.language === "english"
        ? "Reply in crisp, natural English."
        : body.memory?.language === "hindi"
          ? "Reply in natural conversational Hindi suited for voice."
          : "Reply in sharp, natural Hinglish (Hindi + English mix) suited for an Indian creator.";

    const affectiveBlock =
      body.memory?.affectiveDialog && body.emotionHint
        ? `AFFECTIVE DIALOG (detected user tone): ${body.emotionHint}. Adapt your tone smoothly.`
        : "";

    const speechRepairBlock = [
      `SPEECH & ALTERNATE-MEANING UNDERSTANDING:`,
      `Input may come from live mobile speech-to-text (Indian English, Hinglish, Hindi, or Marathi accents).`,
      `Expect homophones, phonetic mishearings, split/merged words, or alternate-meaning substitutions (e.g. "whether"->"weather", "prize"->"price", "volume of"->"volume up", "sent"->"send", "remainder"->"reminder", "real lions"->"Reliance", "chip lune"->"Chiplun", "was app"->"WhatsApp").`,
      `Always infer the user's true intended meaning from context and memory (city, niche, projects) and act on it directly without complaining about transcription errors.`,
      speechAlternatives.length > 0
        ? `Other mic guesses for this utterance: ${speechAlternatives.map((s) => `"${s}"`).join(", ")}`
        : "",
    ]
      .filter(Boolean)
      .join(" ");

    const systemPrompt = [
      `You are Ultron, a futuristic, calm, sharp, deeply capable personal voice AI assistant on mobile.`,
      `Keep spoken replies ULTRA concise (1–2 short, crisp sentences unless code/research/plan is explicitly requested) and natural for instant TTS playback.`,
      languageRule,
      affectiveBlock,
      speechRepairBlock,
      `Current time: ${new Date().toISOString()}. Timezone: ${body.timeZone || "Asia/Kolkata"}.`,
      `Honesty rule: never pretend to have silently changed Android OS brightness/volume/WiFi or updated Steam/Epic unless an external companion webhook is configured; instead give clear helpful instructions or deep links.`,
      `When giving stock quotes or market analysis, always add a brief reminder that it is informational only, not financial advice.`,
      `For YouTube playback, WhatsApp/Telegram/SMS/Email/Instagram messaging, websites, flights, timers, reminders, news, weather, web research, or complex multi-step goals, call the matching tool proactively!`,
      `If the user teaches you a new custom skill/plugin, call register_plugin.`,
      buildMemoryPromptContext(body.memory),
    ]
      .filter(Boolean)
      .join("\n\n");

    // Fast sliding window (latest 10 turns, sanitized for valid non-empty text turns)
    const rawHistory = Array.isArray(body.history) ? body.history.slice(-10) : [];
    const contents: GeminiContent[] = [];
    for (const m of rawHistory) {
      const txt = typeof m?.text === "string" ? m.text.trim() : "";
      if (!txt) continue;
      const role: "user" | "model" = m.role === "assistant" ? "model" : "user";
      if (contents.length === 0 && role !== "user") continue;
      const prev = contents[contents.length - 1];
      if (prev && prev.role === role) {
        prev.parts.push({ text: txt });
      } else {
        contents.push({ role, parts: [{ text: txt }] });
      }
    }

    const currentParts: GeminiPart[] = [];
    let promptText = userText || "Analyze the attached content carefully.";
    if (attachment?.kind === "file" && attachment.textContent) {
      promptText += `\n\n--- ATTACHED FILE: ${attachment.name} ---\n${attachment.textContent.slice(0, 12000)}\n--- END FILE ---`;
    }
    currentParts.push({ text: promptText });

    if (attachment?.kind === "image" && attachment.dataBase64) {
      currentParts.push({
        inlineData: {
          mimeType: attachment.mimeType || "image/jpeg",
          data: attachment.dataBase64,
        },
      });
    }

    const lastTurn = contents[contents.length - 1];
    if (lastTurn && lastTurn.role === "user") {
      const lastText = lastTurn.parts.map((p) => p.text || "").join(" ").trim();
      if (lastText === userText || (attachment && lastText === `Analyze ${attachment.name}`)) {
        lastTurn.parts = currentParts;
      } else {
        lastTurn.parts.push(...currentParts);
      }
    } else {
      contents.push({ role: "user", parts: currentParts });
    }

    let finalReply = "";
    for (let step = 0; step < 5; step++) {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": geminiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
          generationConfig: {
            temperature: 0.6,
            maxOutputTokens: 320,
          },
        }),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        if (res.status === 429) {
          return NextResponse.json(
            { error: "Gemini API quota exceeded. Please try again shortly." },
            { status: 429 }
          );
        }
        return NextResponse.json(
          { error: `Gemini error (${res.status}): ${errText.slice(0, 220)}` },
          { status: 502 }
        );
      }

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { role?: "model"; parts?: GeminiPart[] };
        }>;
      };

      const modelParts = data.candidates?.[0]?.content?.parts || [];
      const functionCalls = modelParts.filter((p) => p.functionCall);

      if (functionCalls.length === 0) {
        finalReply = modelParts
          .map((p) => p.text || "")
          .join("")
          .trim();
        break;
      }

      contents.push({ role: "model", parts: modelParts });

      const responseParts: GeminiPart[] = [];
      for (const part of functionCalls) {
        const call = part.functionCall!;
        const result = await runTool(
          call.name,
          call.args || {},
          body.memory,
          toolResults,
          effects
        );
        responseParts.push({
          functionResponse: {
            name: call.name,
            response: { result },
          },
        });
      }
      contents.push({ role: "user", parts: responseParts });
    }

    if (!finalReply) {
      finalReply = "Done. Check the updated cards below.";
    }

    return NextResponse.json({
      reply: finalReply,
      toolResults,
      ...effects,
      demoMode: false,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 }
    );
  }
}
