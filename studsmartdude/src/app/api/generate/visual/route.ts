import { NextRequest, NextResponse } from "next/server";
import { readDb, updateDb } from "@/lib/store";
import { generateVisualPack } from "@/lib/study2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId");
  const db = readDb();
  const visuals = documentId ? db.visuals.filter(v => v.documentId === documentId) : db.visuals;
  return NextResponse.json({ visuals: visuals.sort((a,b)=>+new Date(b.createdAt)-+new Date(a.createdAt)) });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { documentId, topic } = body;
    const db = readDb();
    const doc = db.documents.find(d => d.id === documentId);
    if (!doc) return NextResponse.json({ error: "Document not found." }, { status: 404 });
    const result = await generateVisualPack(doc, topic);
    updateDb((db2) => {
      db2.visuals.unshift(result.pack);
      const d = db2.documents.find(x=>x.id===documentId);
      if (d) d.visualIds.unshift(result.pack.id);
      db2.progress.xp += 10;
    });
    return NextResponse.json({ visual: result.pack, provider: result.provider, warning: result.warning });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to generate visual notes." }, { status: 500 });
  }
}
