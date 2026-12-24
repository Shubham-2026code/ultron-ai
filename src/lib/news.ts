import type { NewsItem } from "./types";

function decodeXml(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function extractTag(xml: string, tag: string): string {
  const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return m ? decodeXml(m[1]).trim() : "";
}

export async function fetchNewsHeadlines(
  topic = "India",
  maxItems = 6
): Promise<NewsItem[]> {
  const q = topic.trim() || "India";
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-IN&gl=IN&ceid=IN:en`;

  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; UltronAI/2.0)" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`News feed error (${res.status})`);
  }

  const xml = await res.text();
  const items = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];

  return items.slice(0, Math.max(1, Math.min(maxItems, 12))).map((block) => {
    const rawTitle = extractTag(block, "title");
    const sourceTag = extractTag(block, "source");
    const link = extractTag(block, "link");
    const pubDate = extractTag(block, "pubDate");
    const cleanTitle = sourceTag && rawTitle.endsWith(` - ${sourceTag}`)
      ? rawTitle.slice(0, -(sourceTag.length + 3))
      : rawTitle;
    return {
      title: cleanTitle || rawTitle,
      link,
      source: sourceTag || "News",
      pubDate,
    };
  });
}
