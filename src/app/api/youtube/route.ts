import { NextResponse } from "next/server";
import {
  fetchYouTubeChannelStats,
  fetchYouTubeLatestComments,
  getValidGoogleAccessToken,
  isGoogleOAuthConfigured,
} from "@/lib/google";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.json(
      {
        connected: false,
        configured: false,
        error: "Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to connect YouTube.",
      },
      { status: 200 }
    );
  }

  const accessToken = await getValidGoogleAccessToken();
  if (!accessToken) {
    return NextResponse.json(
      {
        connected: false,
        configured: true,
        error: "Connect your Google account in Settings to view YouTube stats & comments.",
      },
      { status: 200 }
    );
  }

  try {
    const [stats, comments] = await Promise.all([
      fetchYouTubeChannelStats(accessToken),
      fetchYouTubeLatestComments(accessToken, 6).catch(() => []),
    ]);
    return NextResponse.json({
      connected: true,
      configured: true,
      stats,
      comments,
    });
  } catch (err) {
    return NextResponse.json(
      {
        connected: true,
        configured: true,
        error: err instanceof Error ? err.message : "YouTube API request failed.",
      },
      { status: 502 }
    );
  }
}
