import { NextResponse } from "next/server";
import type { FlightOption, FlightSearchData } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const from = (searchParams.get("from") || "BOM").trim().toUpperCase().slice(0, 40);
  const to = (searchParams.get("to") || "DEL").trim().toUpperCase().slice(0, 40);
  const date =
    (searchParams.get("date") || "").trim() ||
    new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);

  const googleFlightsUrl = `https://www.google.com/travel/flights?q=${encodeURIComponent(
    `Flights from ${from} to ${to} on ${date}`
  )}`;
  const skyscannerUrl = `https://www.skyscanner.co.in/transport/flights/${encodeURIComponent(
    from.toLowerCase()
  )}/${encodeURIComponent(to.toLowerCase())}/${date.replace(/-/g, "").slice(2)}/`;

  const geminiKey = process.env.GEMINI_KEY || process.env.GEMINI_API_KEY;
  if (!geminiKey) {
    const payload: FlightSearchData = {
      from,
      to,
      date,
      provider: "deeplink",
      summary: `Tap below to view live seat availability and exact ticket prices from ${from} to ${to} on ${date}.`,
      options: [],
      googleFlightsUrl,
      skyscannerUrl,
    };
    return NextResponse.json(payload);
  }

  try {
    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": geminiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Search current typical and lowest available flight options from ${from} to ${to} on ${date}. Give a crisp 2-sentence summary in INR if domestic India, plus up to 3 lines formatted strictly as "AIRLINE | PRICE | DURATION | NOTES". Always note prices fluctuate live.`,
              },
            ],
          },
        ],
        tools: [{ google_search: {} }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 350 },
      }),
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = (json.candidates?.[0]?.content?.parts || [])
      .map((p) => p.text || "")
      .join("")
      .trim();

    const options: FlightOption[] = [];
    for (const line of raw.split("\n")) {
      const parts = line.replace(/^[-*•\d.]+\s*/, "").split("|").map((s) => s.trim());
      if (parts.length >= 3) {
        options.push({
          airline: parts[0],
          estimatedPrice: parts[1],
          duration: parts[2],
          summary: parts[3] || "",
        });
      }
    }

    const payload: FlightSearchData = {
      from,
      to,
      date,
      provider: "gemini-grounded",
      summary: raw || `Live flight options for ${from} → ${to} on ${date}.`,
      options: options.slice(0, 4),
      googleFlightsUrl,
      skyscannerUrl,
    };
    return NextResponse.json(payload);
  } catch {
    const payload: FlightSearchData = {
      from,
      to,
      date,
      provider: "deeplink",
      summary: `Tap below to inspect live flight fares from ${from} to ${to} on ${date}.`,
      options: [],
      googleFlightsUrl,
      skyscannerUrl,
    };
    return NextResponse.json(payload);
  }
}
