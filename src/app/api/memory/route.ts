import { NextResponse } from "next/server";
import { readServerMemory, writeServerMemory } from "@/lib/memory";
import { DEFAULT_MEMORY, type MemoryState } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const { memory, writable } = await readServerMemory();
  return NextResponse.json({ memory, writable });
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as Partial<MemoryState>;
    const sanitized: MemoryState = {
      enabled: typeof body.enabled === "boolean" ? body.enabled : DEFAULT_MEMORY.enabled,
      name: typeof body.name === "string" ? body.name.slice(0, 80) : "",
      niche: typeof body.niche === "string" ? body.niche.slice(0, 140) : "",
      preferences: typeof body.preferences === "string" ? body.preferences.slice(0, 400) : "",
      language:
        body.language === "english" || body.language === "hindi" || body.language === "hinglish"
          ? body.language
          : "hinglish",
      facts: Array.isArray(body.facts)
        ? body.facts
            .filter(
              (f) =>
                f &&
                typeof f.id === "string" &&
                typeof f.text === "string" &&
                f.text.trim().length > 0
            )
            .slice(-50)
            .map((f) => ({
              id: f.id.slice(0, 64),
              text: f.text.trim().slice(0, 240),
              category: ["profile", "preference", "youtube", "goal", "note"].includes(f.category)
                ? f.category
                : "note",
              createdAt:
                typeof f.createdAt === "string" ? f.createdAt : new Date().toISOString(),
            }))
        : [],
    };

    const writable = await writeServerMemory(sanitized);
    return NextResponse.json({ memory: sanitized, writable });
  } catch {
    return NextResponse.json({ error: "Invalid memory payload" }, { status: 400 });
  }
}
