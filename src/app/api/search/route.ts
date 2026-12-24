import { NextResponse } from "next/server";
import { runMultiModeSearch } from "@/lib/search";
import type { SearchMode } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();
  const rawMode = searchParams.get("mode") || "search";
  const mode: SearchMode =
    rawMode === "news" ||
    rawMode === "research" ||
    rawMode === "price" ||
    rawMode === "compare"
      ? rawMode
      : "search";

  if (!q) {
    return NextResponse.json({ error: "Query is required." }, { status: 400 });
  }

  try {
    const data = await runMultiModeSearch(q, mode);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Search failed." },
      { status: 502 }
    );
  }
}
