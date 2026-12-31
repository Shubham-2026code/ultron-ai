import { NextResponse } from "next/server";
import { normalizeMemory, readServerMemory, writeServerMemory } from "@/lib/memory";
import type { MemoryState } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const { memory, writable } = await readServerMemory();
  return NextResponse.json({ memory, writable });
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as Partial<MemoryState>;
    const sanitized = normalizeMemory({
      ...body,
      enabled: typeof body.enabled === "boolean" ? body.enabled : true,
      name: typeof body.name === "string" ? body.name.slice(0, 80) : "",
      city: typeof body.city === "string" ? body.city.slice(0, 80) : "Mumbai",
      niche: typeof body.niche === "string" ? body.niche.slice(0, 140) : "",
      projects: typeof body.projects === "string" ? body.projects.slice(0, 400) : "",
      preferences: typeof body.preferences === "string" ? body.preferences.slice(0, 400) : "",
      companionWebhookUrl:
        typeof body.companionWebhookUrl === "string"
          ? body.companionWebhookUrl.slice(0, 240)
          : "",
      language:
        body.language === "english" || body.language === "hindi" || body.language === "hinglish"
          ? body.language
          : "hinglish",
      speechLang:
        body.speechLang === "en-IN" ||
        body.speechLang === "hi-IN" ||
        body.speechLang === "mr-IN" ||
        body.speechLang === "en-US"
          ? body.speechLang
          : "auto",
      facts: Array.isArray(body.facts) ? body.facts.slice(-60) : [],
      plugins: Array.isArray(body.plugins) ? body.plugins.slice(-30) : [],
      reminders: Array.isArray(body.reminders) ? body.reminders.slice(-60) : [],
      watchTopics: Array.isArray(body.watchTopics) ? body.watchTopics.slice(-20) : [],
    });

    const writable = await writeServerMemory(sanitized);
    return NextResponse.json({ memory: sanitized, writable });
  } catch {
    return NextResponse.json({ error: "Invalid memory payload" }, { status: 400 });
  }
}
