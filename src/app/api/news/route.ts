import { NextResponse } from "next/server";
import { fetchNewsHeadlines } from "@/lib/news";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const topic = searchParams.get("topic") || "India Tech";
  const limit = Number(searchParams.get("limit") || 6);
  try {
    const items = await fetchNewsHeadlines(topic, limit);
    return NextResponse.json({ topic, items, checkedAt: new Date().toISOString() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "News lookup failed." },
      { status: 502 }
    );
  }
}
