import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { exchangeCodeForTokens, resolveBaseUrl } from "@/lib/google";
import { getOAuthStateCookieName, setGoogleTokens } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const baseUrl = resolveBaseUrl(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  if (error) {
    return NextResponse.redirect(`${baseUrl}/?google=denied`);
  }

  const store = await cookies();
  const expectedState = store.get(getOAuthStateCookieName())?.value;
  store.delete(getOAuthStateCookieName());

  if (!code || !state || !expectedState || state !== expectedState) {
    return NextResponse.redirect(`${baseUrl}/?google=invalid_state`);
  }

  try {
    const redirectUri = `${baseUrl}/api/auth/google/callback`;
    const tokens = await exchangeCodeForTokens(code, redirectUri);
    await setGoogleTokens(tokens);
    return NextResponse.redirect(`${baseUrl}/?google=connected`);
  } catch (err) {
    console.error("OAuth callback error:", err);
    return NextResponse.redirect(`${baseUrl}/?google=error`);
  }
}
