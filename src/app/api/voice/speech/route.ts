import { NextResponse } from "next/server";
import { getSessionUser } from "@/server/auth/session";
import { synthesizeVoice } from "@/server/voice/service";
import { voiceSpeechRequestSchema } from "@/server/validation/voice";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to use voice narration.", code: "unauthorized" },
      { status: 401 },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid narration request.", code: "invalid_request" },
      { status: 400 },
    );
  }
  const parsed = voiceSpeechRequestSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid narration request.",
        code: "invalid_request",
      },
      { status: 400 },
    );
  }

  try {
    const outcome = await synthesizeVoice({
      userId: user.id,
      text: parsed.data.text,
      voiceId: parsed.data.voiceId,
    });
    if (!outcome.ok) {
      const headers: Record<string, string> = {};
      if (outcome.retryAfterSeconds) {
        headers["Retry-After"] = String(outcome.retryAfterSeconds);
      }
      return NextResponse.json(
        { error: outcome.error, code: outcome.code },
        { status: outcome.status, headers },
      );
    }
    return new Response(new Uint8Array(outcome.data.audio), {
      status: 200,
      headers: {
        "Content-Type": outcome.data.mimeType,
        "Content-Length": String(outcome.data.audio.byteLength),
        "Cache-Control": "private, no-store",
        "X-Voice-Provider": outcome.data.provider,
        "X-Voice-Voice": outcome.data.voice,
        "X-Voice-Format": outcome.data.format,
        "X-Voice-Cached": outcome.data.cached ? "1" : "0",
      },
    });
  } catch (error) {
    console.error("Voice synthesis request failed:", error);
    return NextResponse.json(
      { error: "Voice narration is currently unavailable.", code: "unknown" },
      { status: 500 },
    );
  }
}
