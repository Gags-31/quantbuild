import { NextRequest, NextResponse } from "next/server";
import { readDb, updateDb } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const db = readDb();
  return NextResponse.json({ progress: db.progress, stats: {
    documents: db.documents.length,
    readyDocuments: db.documents.filter(d=>d.status==='ready').length,
    questionSets: db.questionSets.length,
    quizzes: db.quizSets.length,
    podcasts: db.podcasts.length,
  }});
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(()=>({}));
  const { addXp, studyMinutes, task } = body || {};
  const progress = updateDb((db) => {
    if (typeof addXp === 'number') db.progress.xp += addXp;
    if (typeof studyMinutes === 'number') db.progress.totalStudyMinutes += studyMinutes;
    if (typeof task === 'string' && task) {
      if (!db.progress.completedTasks.includes(task)) db.progress.completedTasks.push(task);
    }
    // streak touch
    const today = new Date().toISOString().slice(0, 10);
    if (db.progress.lastStudyDate !== today) {
      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      if (db.progress.lastStudyDate === yesterday) db.progress.streakDays += 1;
      else if (!db.progress.lastStudyDate) db.progress.streakDays = 1;
      else db.progress.streakDays = 1;
      db.progress.lastStudyDate = today;
    }
    return db.progress;
  });
  return NextResponse.json({ progress });
}
