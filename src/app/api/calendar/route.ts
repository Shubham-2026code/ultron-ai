import { NextResponse } from "next/server";
import {
  createCalendarMeeting,
  fetchCalendarMeetings,
  getValidGoogleAccessToken,
  isGoogleOAuthConfigured,
} from "@/lib/google";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.json({
      connected: false,
      configured: false,
      meetings: [],
      error: "Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to connect Google Calendar.",
    });
  }

  const accessToken = await getValidGoogleAccessToken();
  if (!accessToken) {
    return NextResponse.json({
      connected: false,
      configured: true,
      meetings: [],
      error: "Connect your Google account in Settings to view or create meetings.",
    });
  }

  try {
    const meetings = await fetchCalendarMeetings(accessToken, 7);
    return NextResponse.json({ connected: true, configured: true, meetings });
  } catch (err) {
    return NextResponse.json(
      {
        connected: true,
        configured: true,
        meetings: [],
        error: err instanceof Error ? err.message : "Calendar fetch failed.",
      },
      { status: 502 }
    );
  }
}

export async function POST(request: Request) {
  const accessToken = await getValidGoogleAccessToken();
  if (!accessToken) {
    return NextResponse.json(
      { error: "Connect your Google account first in Settings." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as {
      title?: string;
      startIso?: string;
      durationMinutes?: number;
      description?: string;
      location?: string;
    };

    if (!body.title?.trim() || !body.startIso) {
      return NextResponse.json(
        { error: "Meeting title and start time are required." },
        { status: 400 }
      );
    }

    const meeting = await createCalendarMeeting(accessToken, {
      title: body.title.trim().slice(0, 120),
      startIso: body.startIso,
      durationMinutes: Number(body.durationMinutes || 30),
      description: body.description?.slice(0, 500),
      location: body.location?.slice(0, 160),
    });

    return NextResponse.json({ meeting });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not create meeting." },
      { status: 400 }
    );
  }
}
