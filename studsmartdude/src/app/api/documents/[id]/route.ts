import { NextRequest, NextResponse } from "next/server";
import { readDb, updateDb, deleteUpload } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const db = readDb();
  const doc = db.documents.find((d) => d.id === params.id);
  if (!doc) return NextResponse.json({ error: "Document not found." }, { status: 404 });
  const { text, ...rest } = doc as any;
  return NextResponse.json({
    document: {
      ...rest,
      textLength: text?.length || 0,
      chunkCount: doc.chunks?.length || 0,
      sectionCount: doc.sections?.length || 0,
      // include a preview of text for the overview (not full text to keep payload sane)
      textPreview: (text || "").slice(0, 4000),
    },
  });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const id = params.id;
  let filePath: string | undefined;
  updateDb((db) => {
    const doc = db.documents.find((d) => d.id === id);
    filePath = (doc as any)?._filePath;
    db.documents = db.documents.filter((d) => d.id !== id);
    db.questionSets = db.questionSets.filter((q) => q.documentId !== id);
    db.quizSets = db.quizSets.filter((q) => q.documentId !== id);
    db.quizAttempts = db.quizAttempts.filter((q) => q.documentId !== id);
    db.podcasts = db.podcasts.filter((p) => p.documentId !== id);
    db.visuals = db.visuals.filter((v) => v.documentId !== id);
    db.flashcards = db.flashcards.filter((f) => f.documentId !== id);
    db.chats = db.chats.filter((c) => c.documentId !== id);
  });
  if (filePath) deleteUpload(filePath);
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const body = await req.json().catch(() => ({}));
  const { name, subject } = body || {};
  const doc = updateDb((db) => {
    const d = db.documents.find((x) => x.id === params.id);
    if (!d) return null;
    if (typeof name === "string" && name.trim()) d.name = name.trim().slice(0, 120);
    if (typeof subject === "string" && subject.trim()) d.subject = subject.trim().slice(0, 120);
    return d;
  });
  if (!doc) return NextResponse.json({ error: "Document not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
