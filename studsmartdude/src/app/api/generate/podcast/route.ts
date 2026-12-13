import { NextRequest, NextResponse } from "next/server";
import { readDb, updateDb } from "@/lib/store";
import { generatePodcast } from "@/lib/study2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId");
  const db = readDb();
  const pods = documentId ? db.podcasts.filter(p => p.documentId === documentId) : db.podcasts;
  return NextResponse.json({ podcasts: pods.sort((a,b)=>+new Date(b.createdAt)-+new Date(a.createdAt)) });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { documentId, mode, style } = body;
    const db = readDb();
    const doc = db.documents.find(d => d.id === documentId);
    if (!doc) return NextResponse.json({ error: "Document not found." }, { status: 404 });
    if (doc.status !== "ready") return NextResponse.json({ error: "Document is not ready yet." }, { status: 400 });
    const result = await generatePodcast(doc, mode === "two-person" ? "two-person" : "solo", style === "quick" ? "quick" : "full");
    updateDb((db2) => {
      db2.podcasts.unshift(result.episode);
      const d = db2.documents.find(x=>x.id===documentId);
      if (d) d.podcastIds.unshift(result.episode.id);
      db2.progress.xp += 10;
    });
    return NextResponse.json({ podcast: result.episode, provider: result.provider, warning: result.warning });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to generate podcast." }, { status: 500 });
  }
}
