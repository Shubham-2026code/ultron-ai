import { NextResponse } from "next/server";
import { fetchWeather } from "@/lib/weather";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const city = searchParams.get("city") || "Mumbai";
  try {
    const weather = await fetchWeather(city);
    return NextResponse.json(weather);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not load weather." },
      { status: 400 }
    );
  }
}
