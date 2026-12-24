import { NextResponse } from "next/server";
import type { ClipboardAction } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      text?: string;
      action?: ClipboardAction;
      targetLanguage?: string;
    };
    const text = (body.text || "").trim().slice(0, 6000);
    const action: ClipboardAction = body.action || "summarize";
    const targetLang = body.targetLanguage || "Hinglish";

    if (!text) {
      return NextResponse.json({ error: "No text provided." }, { status: 400 });
    }

    const geminiKey = process.env.GEMINI_KEY || process.env.GEMINI_API_KEY;
    if (!geminiKey) {
      return NextResponse.json({
        result:
          action === "summarize"
            ? text.slice(0, 220) + (text.length > 220 ? "…" : "")
            : `[Setup Mode] Add GEMINI_KEY in env to run "${action}" on clipboard text.`,
      });
    }

    const prompts: Record<ClipboardAction, string> = {
      translate: `Translate the following text cleanly and naturally into ${targetLang}:\n\n${text}`,
      summarize: `Summarize the following text in 2–4 crisp bullet points:\n\n${text}`,
      explain: `Explain the following text clearly in simple terms (using ${targetLang}):\n\n${text}`,
      fix: `Fix grammar, spelling, and clarity of the following text. Return only the improved text:\n\n${text}`,
    };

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
          contents: [{ role: "user", parts: [{ text: prompts[action] }] }],
          generationConfig: { temperature: 0.35, maxOutputTokens: 600 },
        }),
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        { error: `Gemini error (${res.status}).` },
        { status: 502 }
      );
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const result = (json.candidates?.[0]?.content?.parts || [])
      .map((p) => p.text || "")
      .join("")
      .trim();

    return NextResponse.json({ result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Clipboard AI failed." },
      { status: 500 }
    );
  }
}
