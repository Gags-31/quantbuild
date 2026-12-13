import { NextRequest, NextResponse } from "next/server";
import { readDb, updateDb } from "@/lib/store";
import { generateAnswer } from "@/lib/generators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { documentId, question, length, mode, questionSetId, questionId } = body;
    if (!documentId || !question) return NextResponse.json({ error: "documentId and question are required." }, { status: 400 });
    const db = readDb();
    const doc = db.documents.find(d => d.id === documentId);
    if (!doc) return NextResponse.json({ error: "Document not found." }, { status: 404 });
    if (doc.status !== "ready") return NextResponse.json({ error: "Document is not ready yet." }, { status: 400 });

    const result = await generateAnswer({
      doc,
      question: String(question).slice(0, 1000),
      length: (["quick","2m","5m","10m","detailed"].includes(length) ? length : "5m"),
      mode: mode || "normal",
    });

    updateDb((db2) => {
      db2.progress.answersGenerated += 1;
      db2.progress.xp += 10;
      // attach to question if specified
      if (questionSetId && questionId) {
        const set = db2.questionSets.find(s => s.id === questionSetId);
        const q = set?.questions.find(x => x.id === questionId);
        if (q) q.answer = result.answer;
      }
    });

    return NextResponse.json({ answer: result.answer, provider: result.provider, warning: result.warning });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to generate answer." }, { status: 500 });
  }
}
