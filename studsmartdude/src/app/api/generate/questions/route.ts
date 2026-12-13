import { NextRequest, NextResponse } from "next/server";
import { readDb, updateDb } from "@/lib/store";
import { generateQuestionSet } from "@/lib/generators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId");
  const db = readDb();
  const sets = documentId ? db.questionSets.filter(s => s.documentId === documentId) : db.questionSets;
  return NextResponse.json({ questionSets: sets.sort((a,b)=>+new Date(b.createdAt)-+new Date(a.createdAt)) });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { documentId, subject, subjectCode, semester, module, difficulty, counts } = body;
    const db = readDb();
    const doc = db.documents.find(d => d.id === documentId);
    if (!doc) return NextResponse.json({ error: "Document not found." }, { status: 404 });
    if (doc.status !== "ready") return NextResponse.json({ error: "Document is not ready yet." }, { status: 400 });

    const result = await generateQuestionSet({
      doc,
      subject: subject || doc.subject || "General",
      subjectCode,
      semester,
      module,
      kinds: [],
      difficulty: difficulty || "mixed",
      counts: {
        marks2: Math.max(0, Math.min(20, Number(counts?.marks2 ?? 5))),
        marks5: Math.max(0, Math.min(20, Number(counts?.marks5 ?? 5))),
        marks10: Math.max(0, Math.min(10, Number(counts?.marks10 ?? 3))),
      },
    });

    updateDb((db2) => {
      db2.questionSets.unshift(result.set);
      const d = db2.documents.find(x=>x.id===documentId);
      if (d) d.questionSetIds.unshift(result.set.id);
      db2.progress.questionsGenerated += result.set.questions.length;
      db2.progress.xp += 15;
    });

    return NextResponse.json({ questionSet: result.set, provider: result.provider, warning: result.warning });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to generate questions." }, { status: 500 });
  }
}
