import { NextResponse } from "next/server";
import { clearGoogleTokens } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST() {
  await clearGoogleTokens();
  return NextResponse.json({ disconnected: true });
}
