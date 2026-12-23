import { NextResponse } from "next/server";
import {
  createCalendarMeeting,
  fetchCalendarMeetings,
  fetchYouTubeChannelStats,
  fetchYouTubeLatestComments,
  getValidGoogleAccessToken,
  isGoogleOAuthConfigured,
} from "@/lib/google";
import { buildMemoryPromptContext } from "@/lib/memory";
import { fetchStockQuote } from "@/lib/stocks";
import type { ChatMessage, MemoryFact, MemoryState, ToolResult } from "@/lib/types";

export const dynamic = "force-dynamic";

interface GeminiPart {
  text?: string;
  functionCall?: { name: string; args?: Record<string, unknown> };
  functionResponse?: { name: string; response: { result: unknown } };
}

interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}

const TOOL_DECLARATIONS = [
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
        maxResults: {
          type: "INTEGER",
          description: "Number of comments to fetch (1 to 15).",
        },
      },
    },
  },
  {
    name: "list_calendar_meetings",
    description: "List the user's upcoming Google Calendar meetings.",
    parameters: {
      type: "OBJECT",
      properties: {
        daysAhead: {
          type: "INTEGER",
          description: "How many days ahead to check (default 7).",
        },
      },
    },
  },
  {
    name: "create_calendar_meeting",
    description: "Create a new Google Calendar meeting/event for the user.",
    parameters: {
      type: "OBJECT",
      properties: {
        title: { type: "STRING", description: "Short meeting title" },
        startIso: {
          type: "STRING",
          description: "ISO 8601 date-time string including timezone offset if known",
        },
        durationMinutes: {
          type: "INTEGER",
          description: "Meeting duration in minutes (default 30)",
        },
        description: { type: "STRING", description: "Optional notes" },
      },
      required: ["title", "startIso"],
    },
  },
  {
    name: "get_stock_quote",
    description:
      "Fetch live stock quote and brief informational analysis (US tickers like AAPL, NVDA or Indian NSE tickers like RELIANCE.NS, TCS.NS, INFY.NS). Info only, never financial advice.",
    parameters: {
      type: "OBJECT",
      properties: {
        symbol: {
          type: "STRING",
          description: "Stock ticker symbol, e.g. RELIANCE.NS, TCS.NS, AAPL, NVDA, ^NSEI",
        },
      },
      required: ["symbol"],
    },
  },
  {
    name: "remember_fact",
    description:
      "Save a helpful non-sensitive fact about the user (name, niche, preference, goal, reminder) into long-term memory.",
    parameters: {
      type: "OBJECT",
      properties: {
        fact: { type: "STRING", description: "Short, non-sensitive fact to remember" },
        category: {
          type: "STRING",
          enum: ["profile", "preference", "youtube", "goal", "note"],
          description: "Category of the fact",
        },
      },
      required: ["fact"],
    },
  },
  {
    name: "get_daily_briefing",
    description:
      "Gather today's calendar meetings and YouTube channel snapshot for a daily briefing.",
    parameters: { type: "OBJECT", properties: {} },
  },
];

function extractTicker(text: string): string | null {
  const upper = text.toUpperCase();
  const known = [
    "RELIANCE",
    "TCS",
    "INFY",
    "INFOSYS",
    "HDFCBANK",
    "ICICIBANK",
    "TATAMOTORS",
    "ZOMATO",
    "NIFTY50",
    "NIFTY",
    "SENSEX",
    "NVDA",
    "AAPL",
    "TSLA",
    "MSFT",
    "GOOGL",
    "META",
    "AMZN",
    "NVIDIA",
    "APPLE",
    "TESLA",
  ];
  for (const sym of known) {
    if (new RegExp(`\\b${sym}\\b`).test(upper)) return sym;
  }
  const suffixMatch = upper.match(/\b([A-Z]{2,12}\.(?:NS|BO))\b/);
  return suffixMatch ? suffixMatch[1] : null;
}

async function runTool(
  name: string,
  args: Record<string, unknown>,
  memory: MemoryState | undefined,
  collected: ToolResult[],
  newFacts: MemoryFact[]
): Promise<unknown> {
  if (name === "get_stock_quote") {
    const symbol = String(args.symbol || "RELIANCE.NS");
    try {
      const quote = await fetchStockQuote(symbol);
      collected.push({ tool: "stock_quote", title: `${quote.symbol} Quote`, data: quote });
      return quote;
    } catch (err) {
      return { error: err instanceof Error ? err.message : "Stock lookup failed." };
    }
  }

  if (name === "remember_fact") {
    if (!memory?.enabled) {
      return { saved: false, message: "Long-term memory is turned OFF in Settings." };
    }
    const factText = String(args.fact || "").trim().slice(0, 240);
    if (!factText) return { saved: false, message: "Empty fact ignored." };
    const rawCat = String(args.category || "note");
    const category = (
      ["profile", "preference", "youtube", "goal", "note"].includes(rawCat)
        ? rawCat
        : "note"
    ) as MemoryFact["category"];
    const fact: MemoryFact = {
      id: `fact_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      text: factText,
      category,
      createdAt: new Date().toISOString(),
    };
    newFacts.push(fact);
    collected.push({ tool: "memory_save", title: "Saved to Memory", data: fact });
    return { saved: true, fact };
  }

  const needsGoogle = [
    "get_youtube_channel_stats",
    "get_youtube_latest_comments",
    "list_calendar_meetings",
    "create_calendar_meeting",
    "get_daily_briefing",
  ].includes(name);

  if (needsGoogle) {
    if (!isGoogleOAuthConfigured()) {
      return {
        connected: false,
        error: "Google OAuth keys (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) are not configured yet.",
      };
    }
    const token = await getValidGoogleAccessToken();
    if (!token) {
      if (name === "get_daily_briefing") {
        collected.push({
          tool: "daily_briefing",
          title: "Daily Briefing",
          data: {
            googleConnected: false,
            note: "Connect Google in Settings for live Calendar and YouTube stats.",
          },
        });
      }
      return {
        connected: false,
        error: "Google account is not connected yet. Open Settings → Connect Google.",
      };
    }

    try {
      if (name === "get_youtube_channel_stats") {
        const stats = await fetchYouTubeChannelStats(token);
        collected.push({ tool: "youtube_stats", title: "YouTube Stats", data: stats });
        return stats;
      }

      if (name === "get_youtube_latest_comments") {
        const comments = await fetchYouTubeLatestComments(
          token,
          Number(args.maxResults || 6)
        );
        collected.push({
          tool: "youtube_comments",
          title: "Latest Comments",
          data: comments,
        });
        return comments;
      }

      if (name === "list_calendar_meetings") {
        const meetings = await fetchCalendarMeetings(token, Number(args.daysAhead || 7));
        collected.push({
          tool: "calendar_list",
          title: "Upcoming Meetings",
          data: meetings,
        });
        return meetings;
      }

      if (name === "create_calendar_meeting") {
        const meeting = await createCalendarMeeting(token, {
          title: String(args.title || "Ultron Meeting"),
          startIso: String(args.startIso || ""),
          durationMinutes: Number(args.durationMinutes || 30),
          description: args.description ? String(args.description) : undefined,
        });
        collected.push({
          tool: "calendar_create",
          title: "Meeting Created",
          data: meeting,
        });
        return meeting;
      }

      if (name === "get_daily_briefing") {
        const [meetings, yt] = await Promise.all([
          fetchCalendarMeetings(token, 1).catch(() => []),
          fetchYouTubeChannelStats(token).catch(() => null),
        ]);
        const payload = { meetings, youtube: yt };
        collected.push({
          tool: "daily_briefing",
          title: "Daily Briefing",
          data: payload,
        });
        return payload;
      }
    } catch (err) {
      return { error: err instanceof Error ? err.message : "Google API call failed." };
    }
  }

  return { error: `Unknown tool: ${name}` };
}

async function runFallbackAssistant(
  userText: string,
  memory: MemoryState | undefined
): Promise<{
  reply: string;
  toolResults: ToolResult[];
  newFacts: MemoryFact[];
  demoMode: boolean;
}> {
  const lower = userText.toLowerCase();
  const toolResults: ToolResult[] = [];
  const newFacts: MemoryFact[] = [];
  const name = memory?.enabled && memory.name.trim() ? memory.name.trim() : "Commander";
  const lang = memory?.language || "hinglish";

  // Live stock lookup works even WITHOUT GEMINI_KEY!
  const ticker = extractTicker(userText);
  if (ticker || lower.includes("stock") || lower.includes("share") || lower.includes("price")) {
    const sym = ticker || "RELIANCE.NS";
    try {
      const quote = await fetchStockQuote(sym);
      toolResults.push({ tool: "stock_quote", title: `${quote.symbol} Quote`, data: quote });
      const sign = quote.change >= 0 ? "+" : "";
      const reply =
        lang === "english"
          ? `${name}, ${quote.symbol} is trading at ${quote.price.toFixed(2)} ${quote.currency} (${sign}${quote.changePercent.toFixed(2)}%). ${quote.disclaimer}`
          : `${name}, ${quote.symbol} abhi ${quote.price.toFixed(2)} ${quote.currency} pe trade kar raha hai (${sign}${quote.changePercent.toFixed(2)}%). Ye sirf info hai, financial advice nahi.`;
      return { reply, toolResults, newFacts, demoMode: true };
    } catch {
      // fall through to generic guidance
    }
  }

  // Remember facts directly even without GEMINI_KEY
  const rememberMatch = userText.match(/(?:remember that|yaad rakhna|save fact|my name is|mera naam)\s+(.+)/i);
  if (rememberMatch && memory?.enabled) {
    const text = rememberMatch[1].trim().slice(0, 200);
    const fact: MemoryFact = {
      id: `fact_${Date.now()}`,
      text,
      category: /naam|name/i.test(userText) ? "profile" : "note",
      createdAt: new Date().toISOString(),
    };
    newFacts.push(fact);
    toolResults.push({ tool: "memory_save", title: "Saved to Memory", data: fact });
    return {
      reply:
        lang === "english"
          ? `Noted, ${name}. I've saved "${text}" to your long-term memory.`
          : `Samajh gaya ${name}. Maine "${text}" tumhari long-term memory mein save kar liya hai.`,
      toolResults,
      newFacts,
      demoMode: true,
    };
  }

  if (lower.includes("youtube") || lower.includes("channel") || lower.includes("comment")) {
    await runTool("get_youtube_channel_stats", {}, memory, toolResults, newFacts);
    const hasYt = toolResults.some((t) => t.tool === "youtube_stats");
    return {
      reply: hasYt
        ? `${name}, maine tumhare YouTube channel ke live stats fetch kar liye hain.`
        : `${name}, YouTube live stats dekhne ke liye Settings mein Google account connect karo (aur .env mein GEMINI_KEY + Google OAuth keys add karo). Tab tak tum Tools tab mein live stock quotes aur memory test kar sakte ho.`,
      toolResults,
      newFacts,
      demoMode: true,
    };
  }

  if (lower.includes("meeting") || lower.includes("calendar") || lower.includes("schedule")) {
    await runTool("list_calendar_meetings", { daysAhead: 7 }, memory, toolResults, newFacts);
    const hasCal = toolResults.some((t) => t.tool === "calendar_list");
    return {
      reply: hasCal
        ? `${name}, ye rahi tumhari upcoming meetings.`
        : `${name}, Google Calendar connect karne ke liye Settings mein jao. Full AI conversation & natural meeting creation ke liye GEMINI_KEY configure karna zaroori hai.`,
      toolResults,
      newFacts,
      demoMode: true,
    };
  }

  if (lower.includes("briefing") || lower.includes("morning") || lower.includes("update")) {
    const snippet =
      memory?.enabled && memory.facts.length > 0
        ? ` Saved focus: ${memory.facts.slice(-1)[0].text}.`
        : "";
    return {
      reply:
        lang === "english"
          ? `Good to hear you, ${name}. Your voice core and memory are online.${snippet} Add GEMINI_KEY in your environment to unlock full conversational intelligence, and connect Google in Settings for live Calendar & YouTube briefings.`
          : `Ultron online hai, ${name}. Voice core aur memory ready hain.${snippet} Full dimaag chalu karne ke liye .env.local (ya Vercel env) mein GEMINI_KEY add karo, aur Calendar/YouTube ke liye Settings se Google connect karo.`,
      toolResults,
      newFacts,
      demoMode: true,
    };
  }

  return {
    reply:
      lang === "english"
        ? `I'm online, ${name}. Right now I'm running in local setup mode because GEMINI_KEY isn't configured yet. Try asking for a live stock quote like "Check RELIANCE" or "NVDA price", or say "Remember that my niche is tech shorts".`
        : `Main online hoon, ${name}. Abhi GEMINI_KEY set nahi hai isliye main setup mode mein hoon. Tum live stock puch sakte ho jaise "RELIANCE price" ya "NVDA stock", ya bolo "Yaad rakhna mera niche AI shorts hai".`,
    toolResults,
    newFacts,
    demoMode: true,
  };
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      message?: string;
      history?: ChatMessage[];
      memory?: MemoryState;
      timeZone?: string;
    };

    const userText = (body.message || "").trim();
    if (!userText) {
      return NextResponse.json({ error: "Message is required." }, { status: 400 });
    }

    const geminiKey = process.env.GEMINI_KEY || process.env.GEMINI_API_KEY;
    if (!geminiKey) {
      const result = await runFallbackAssistant(userText, body.memory);
      return NextResponse.json(result);
    }

    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    const languageRule =
      body.memory?.language === "english"
        ? "Reply in crisp, natural English."
        : body.memory?.language === "hindi"
          ? "Reply in clear, natural conversational Hindi (Devanagari or easy Roman script suited for voice)."
          : "Reply in sharp, natural Hinglish (mix of Hindi and English) suited for an Indian creator.";

    const systemPrompt = [
      `You are Ultron, a futuristic, calm, sharp, commanding personal voice AI assistant built for mobile.`,
      `Keep responses concise (usually 1–4 short sentences) and natural when read aloud by TTS — avoid markdown tables, excessive symbols, or bullet dumps unless requested.`,
      languageRule,
      `Current time: ${new Date().toISOString()}. User timezone: ${body.timeZone || "Asia/Kolkata"}.`,
      `When giving stock quotes or market analysis, ALWAYS remind the user briefly that it is informational only, not financial advice.`,
      `Never invent YouTube stats, comments, calendar meetings, or stock prices — always call the appropriate tool.`,
      `If the user shares a non-sensitive personal preference, name, channel niche, or goal while memory is ON, call remember_fact.`,
      buildMemoryPromptContext(body.memory),
    ].join("\n\n");

    const historyItems = Array.isArray(body.history) ? body.history.slice(-10) : [];
    const contents: GeminiContent[] = historyItems.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.text }],
    }));
    contents.push({ role: "user", parts: [{ text: userText }] });

    const toolResults: ToolResult[] = [];
    const newFacts: MemoryFact[] = [];
    let finalReply = "";

    // Up to 4 tool-calling turns
    for (let step = 0; step < 4; step++) {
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
            temperature: 0.7,
            maxOutputTokens: 512,
          },
        }),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        if (res.status === 429) {
          return NextResponse.json(
            { error: "Gemini API quota exceeded. Please try again later." },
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
          content?: {
            role?: "model";
            parts?: GeminiPart[];
          };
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
          newFacts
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
      finalReply = "Done. Check the updated data below.";
    }

    return NextResponse.json({
      reply: finalReply,
      toolResults,
      newFacts,
      demoMode: false,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 }
    );
  }
}
