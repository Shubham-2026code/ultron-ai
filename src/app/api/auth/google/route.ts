import crypto from "crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  buildGoogleAuthUrl,
  isGoogleOAuthConfigured,
  resolveBaseUrl,
} from "@/lib/google";
import { getOAuthStateCookieName } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const baseUrl = resolveBaseUrl(request.url);
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(`${baseUrl}/?google=missing_env`);
  }

  const state = crypto.randomBytes(20).toString("hex");
  const redirectUri = `${baseUrl}/api/auth/google/callback`;

  const store = await cookies();
  store.set(getOAuthStateCookieName(), state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });

  const authUrl = buildGoogleAuthUrl(redirectUri, state);
  return NextResponse.redirect(authUrl);
}
