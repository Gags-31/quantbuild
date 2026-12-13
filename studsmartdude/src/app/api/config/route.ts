import { NextResponse } from "next/server";
import { getAiConfig } from "@/lib/ai";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const config = getAiConfig();
  return NextResponse.json({
    ai: config,
    ttsProvider: process.env.TTS_PROVIDER || "browser",
    note: config.configured
      ? `AI provider active: ${config.label}`
      : "No AI API key configured. The app is running in grounded offline mode (document-based heuristic generation). Add keys in .env.local for richer AI phrasing.",
  });
}
