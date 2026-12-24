import { fetchNewsHeadlines } from "./news";
import type { SearchMode, SearchResultData } from "./types";

async function runGeminiGroundedSearch(
  query: string,
  mode: SearchMode
): Promise<SearchResultData | null> {
  const geminiKey = process.env.GEMINI_KEY || process.env.GEMINI_API_KEY;
  if (!geminiKey) return null;

  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const modePrompt: Record<SearchMode, string> = {
    search: `Give a crisp, accurate web search answer for: "${query}". Keep it under 120 words.`,
    news: `Summarize the latest headlines and key updates for: "${query}". Mention dates when known.`,
    research: `Provide a structured, factual mini research briefing with key facts, pros/cons, and takeaways for: "${query}".`,
    price: `Look up current approximate pricing (in INR if relevant to India) and where to buy/check for: "${query}".`,
    compare: `Compare the options in "${query}" clearly across price, key strengths, weaknesses, and best pick.`,
  };

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": geminiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: modePrompt[mode] }] }],
        tools: [{ google_search: {} }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 512 },
      }),
    });

    if (!res.ok) return null;

    const json = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
        groundingMetadata?: {
          groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
        };
      }>;
    };

    const cand = json.candidates?.[0];
    const answer = (cand?.content?.parts || []).map((p) => p.text || "").join("").trim();
    if (!answer) return null;

    const chunks = cand?.groundingMetadata?.groundingChunks || [];
    const seen = new Set<string>();
    const sources: SearchResultData["sources"] = [];
    for (const ch of chunks) {
      const url = ch.web?.uri;
      if (!url || seen.has(url)) continue;
      seen.add(url);
      sources.push({
        title: ch.web?.title || new URL(url).hostname,
        url,
      });
      if (sources.length >= 6) break;
    }

    return {
      mode,
      query,
      provider: "gemini-grounded",
      answer,
      sources,
    };
  } catch {
    return null;
  }
}

async function runDuckDuckGoFallback(
  query: string,
  mode: SearchMode
): Promise<SearchResultData> {
  // DuckDuckGo Instant Answer JSON API
  try {
    const res = await fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`,
      { cache: "no-store" }
    );
    if (res.ok) {
      const data = (await res.json()) as {
        AbstractText?: string;
        AbstractURL?: string;
        Heading?: string;
        RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
      };

      const related = (data.RelatedTopics || [])
        .filter((t) => t.Text && t.FirstURL)
        .slice(0, 5)
        .map((t) => ({
          title: (t.Text || "").slice(0, 80),
          url: t.FirstURL || "",
          snippet: t.Text || "",
        }));

      if (data.AbstractText || related.length > 0) {
        return {
          mode,
          query,
          provider: "duckduckgo",
          answer:
            data.AbstractText ||
            related
              .slice(0, 3)
              .map((r) => `• ${r.snippet}`)
              .join("\n"),
          sources: [
            ...(data.AbstractURL
              ? [{ title: data.Heading || query, url: data.AbstractURL }]
              : []),
            ...related.map((r) => ({ title: r.title, url: r.url })),
          ].slice(0, 6),
        };
      }
    }
  } catch {
    // fall through to Google News RSS
  }

  // Secondary fallback: Google News RSS
  const news = await fetchNewsHeadlines(query, 5).catch(() => []);
  return {
    mode,
    query,
    provider: "google-news-rss",
    answer:
      news.length > 0
        ? news.map((n) => `• ${n.title} (${n.source})`).join("\n")
        : `No instant results found for "${query}". Try a shorter query or check with Gemini Grounded search.`,
    sources: news.map((n) => ({ title: `${n.title} — ${n.source}`, url: n.link })),
  };
}

export async function runMultiModeSearch(
  query: string,
  mode: SearchMode = "search"
): Promise<SearchResultData> {
  const clean = query.trim();
  if (!clean) throw new Error("Search query is required.");

  if (mode === "news") {
    const news = await fetchNewsHeadlines(clean, 6).catch(() => []);
    if (news.length > 0) {
      return {
        mode,
        query: clean,
        provider: "google-news-rss",
        answer: news.map((n) => `• ${n.title} (${n.source})`).join("\n"),
        sources: news.map((n) => ({ title: `${n.title} — ${n.source}`, url: n.link })),
      };
    }
  }

  const grounded = await runGeminiGroundedSearch(clean, mode);
  if (grounded) return grounded;

  return runDuckDuckGoFallback(clean, mode);
}
