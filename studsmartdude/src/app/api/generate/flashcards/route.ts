import { NextRequest, NextResponse } from "next/server";
import { readDb, updateDb } from "@/lib/store";
import { generateFlashcards } from "@/lib/study2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId");
  const db = readDb();
  const sets = documentId ? db.flashcards.filter(f => f.documentId === documentId) : db.flashcards;
  return NextResponse.json({ flashcards: sets.sort((a,b)=>+new Date(b.createdAt)-+new Date(a.createdAt)) });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { documentId } = body;
    const db = readDb();
    const doc = db.documents.find(d => d.id === documentId);
    if (!doc) return NextResponse.json({ error: "Document not found." }, { status: 404 });
    const result = await generateFlashcards(doc);
    updateDb((db2) => {
      db2.flashcards.unshift(result.set);
      const d = db2.documents.find(x=>x.id===documentId);
      if (d) d.flashcardIds.unshift(result.set.id);
      db2.progress.xp += 10;
    });
    return NextResponse.json({ flashcards: result.set, provider: result.provider, warning: result.warning });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to generate flashcards." }, { status: 500 });
  }
}
