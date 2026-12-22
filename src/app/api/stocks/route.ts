import { NextResponse } from "next/server";
import { fetchStockQuote } from "@/lib/stocks";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get("symbol") || "RELIANCE.NS";

  try {
    const quote = await fetchStockQuote(symbol);
    return NextResponse.json(quote);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch stock quote." },
      { status: 400 }
    );
  }
}
