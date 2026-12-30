import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const apiKey = process.env.ELEVENLABS_KEY;
  const voiceId = process.env.VOICE_ID;

  if (!apiKey || !voiceId) {
    return NextResponse.json(
      {
        fallback: true,
        reason: "ElevenLabs API key or Voice ID not configured on server.",
      },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as { text?: string };
    const text = (body.text || "").trim().slice(0, 1000);
    if (!text) {
      return NextResponse.json({ error: "Missing text for TTS." }, { status: 400 });
    }

    // Use ultra-low-latency Flash v2.5 model by default for near-instant voice playback
    const modelId = process.env.ELEVENLABS_MODEL_ID || "eleven_flash_v2_5";
    const upstream = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream?optimize_streaming_latency=4`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text,
          model_id: modelId,
          voice_settings: {
            stability: 0.42,
            similarity_boost: 0.78,
            style: 0.25,
            use_speaker_boost: true,
          },
        }),
      }
    );

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => "");
      return NextResponse.json(
        {
          fallback: true,
          status: upstream.status,
          reason:
            upstream.status === 401
              ? "ElevenLabs 401: Check ELEVENLABS_KEY and VOICE_ID."
              : upstream.status === 429
                ? "ElevenLabs quota reached — falling back to browser voice."
                : `ElevenLabs error (${upstream.status}).`,
          detail: detail.slice(0, 200),
        },
        { status: upstream.status === 401 ? 401 : 502 }
      );
    }

    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        fallback: true,
        reason: err instanceof Error ? err.message : "TTS failed",
      },
      { status: 500 }
    );
  }
}
