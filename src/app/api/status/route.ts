import { NextResponse } from "next/server";
import { getValidGoogleAccessToken, isGoogleOAuthConfigured } from "@/lib/google";
import { checkWritable } from "@/lib/memory";
import type { AppConfigStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const token = await getValidGoogleAccessToken();
  const status: AppConfigStatus = {
    geminiConfigured: Boolean(process.env.GEMINI_KEY || process.env.GEMINI_API_KEY),
    geminiModel: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    elevenLabsConfigured: Boolean(process.env.ELEVENLABS_KEY),
    voiceIdConfigured: Boolean(process.env.VOICE_ID),
    googleOAuthConfigured: isGoogleOAuthConfigured(),
    googleConnected: Boolean(token),
    sessionSecretConfigured: Boolean(process.env.SESSION_SECRET),
    serverMemoryWritable: await checkWritable(),
  };
  return NextResponse.json(status);
}
