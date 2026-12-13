import { NextRequest, NextResponse } from "next/server";
import { readDb, updateDb } from "@/lib/store";
import { v4 as uuid } from "uuid";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { quizId, answers, timeTakenSeconds } = body;
    const db = readDb();
    const quiz = db.quizSets.find(q => q.id === quizId);
    if (!quiz) return NextResponse.json({ error: "Quiz not found." }, { status: 404 });

    let score = 0;
    const results = quiz.questions.map((q) => {
      const selected = answers?.[q.id] || null;
      const correct = selected === q.correctOptionId;
      if (correct) score++;
      return {
        questionId: q.id,
        selected,
        correctOptionId: q.correctOptionId,
        correct,
        explanation: q.explanation,
        topic: q.topic,
        sourceRef: q.sourceRef,
      };
    });

    const attempt = {
      id: uuid(),
      quizId,
      documentId: quiz.documentId,
      createdAt: new Date().toISOString(),
      answers: answers || {},
      score,
      total: quiz.questions.length,
      completedAt: new Date().toISOString(),
      timeTakenSeconds: typeof timeTakenSeconds === "number" ? timeTakenSeconds : undefined,
    };

    updateDb((db2) => {
      db2.quizAttempts.unshift(attempt);
      db2.progress.quizzesTaken += 1;
      db2.progress.xp += score * 5 + 10;
      // topic scores
      for (const r of results) {
        const t = r.topic || "General";
        if (!db2.progress.topicScores[t]) db2.progress.topicScores[t] = { correct: 0, total: 0 };
        db2.progress.topicScores[t].total += 1;
        if (r.correct) db2.progress.topicScores[t].correct += 1;
      }
    });

    // topic breakdown
    const byTopic: Record<string, { correct: number; total: number }> = {};
    for (const r of results) {
      const t = r.topic || "General";
      if (!byTopic[t]) byTopic[t] = { correct: 0, total: 0 };
      byTopic[t].total++;
      if (r.correct) byTopic[t].correct++;
    }

    return NextResponse.json({ attempt, results, score, total: quiz.questions.length, percentage: Math.round((score / quiz.questions.length) * 100), byTopic });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to submit quiz." }, { status: 500 });
  }
}
