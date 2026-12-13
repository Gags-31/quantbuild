import { NextRequest, NextResponse } from "next/server";
import { readDb, updateDb } from "@/lib/store";
import { generateQuiz } from "@/lib/study";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId");
  const quizId = searchParams.get("quizId");
  const db = readDb();
  if (quizId) {
    const quiz = db.quizSets.find(q => q.id === quizId);
    if (!quiz) return NextResponse.json({ error: "Quiz not found." }, { status: 404 });
    const attempts = db.quizAttempts.filter(a => a.quizId === quizId).sort((a,b)=>+new Date(b.createdAt)-+new Date(a.createdAt));
    return NextResponse.json({ quiz, attempts });
  }
  const quizzes = documentId ? db.quizSets.filter(q => q.documentId === documentId) : db.quizSets;
  return NextResponse.json({ quizzes: quizzes.sort((a,b)=>+new Date(b.createdAt)-+new Date(a.createdAt)) });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { documentId } = body;
    const db = readDb();
    const doc = db.documents.find(d => d.id === documentId);
    if (!doc) return NextResponse.json({ error: "Document not found." }, { status: 404 });
    if (doc.status !== "ready") return NextResponse.json({ error: "Document is not ready yet." }, { status: 400 });

    const result = await generateQuiz(doc);
    // SAFETY: enforce exactly 15
    if (result.quiz.questions.length !== 15) {
      result.quiz.questions = result.quiz.questions.slice(0, 15);
    }

    updateDb((db2) => {
      db2.quizSets.unshift(result.quiz);
      const d = db2.documents.find(x=>x.id===documentId);
      if (d) d.quizIds.unshift(result.quiz.id);
      db2.progress.xp += 10;
    });

    return NextResponse.json({ quiz: result.quiz, provider: result.provider, warning: result.warning });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to generate quiz." }, { status: 500 });
  }
}
