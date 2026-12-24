import { NextResponse } from "next/server";
import type { ChatMessage } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { messages?: ChatMessage[] };
    const msgs = Array.isArray(body.messages) ? body.messages.slice(-16) : [];
    if (msgs.length < 2) {
      return NextResponse.json({ summary: "" });
    }

    const transcript = msgs
      .map((m) => `${m.role === "user" ? "User" : "Ultron"}: ${m.text}`)
      .join("\n")
      .slice(0, 4000);

    const geminiKey = process.env.GEMINI_KEY || process.env.GEMINI_API_KEY;
    if (!geminiKey) {
      const lastUser = [...msgs].reverse().find((m) => m.role === "user")?.text || "";
      return NextResponse.json({
        summary: lastUser
          ? `Last time you discussed: "${lastUser.slice(0, 90)}"`
          : "",
      });
    }

    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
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
                  text: `Summarize this conversation in ONE short, warm sentence (under 24 words) so the assistant can naturally bring it up next morning. Avoid quotes.\n\n${transcript}`,
                },
              ],
            },
          ],
          generationConfig: { temperature: 0.3, maxOutputTokens: 80 },
        }),
      }
    );

    if (!res.ok) return NextResponse.json({ summary: "" });
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const summary = (json.candidates?.[0]?.content?.parts || [])
      .map((p) => p.text || "")
      .join("")
      .trim();

    return NextResponse.json({ summary });
  } catch {
    return NextResponse.json({ summary: "" });
  }
}
