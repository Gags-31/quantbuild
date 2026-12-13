import { NextRequest, NextResponse } from "next/server";
import { readDb, updateDb } from "@/lib/store";
import { answerChat } from "@/lib/study2";
import { v4 as uuid } from "uuid";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { documentId, message, history } = body;
    if (!documentId || !message) return NextResponse.json({ error: "documentId and message are required." }, { status: 400 });
    const db = readDb();
    const doc = db.documents.find(d => d.id === documentId);
    if (!doc) return NextResponse.json({ error: "Document not found." }, { status: 404 });

    const result = await answerChat(doc, String(message).slice(0, 2000), Array.isArray(history) ? history : []);
    updateDb((db2) => {
      let thread = db2.chats.find(c => c.documentId === documentId);
      if (!thread) { thread = { id: uuid(), documentId, messages: [], updatedAt: new Date().toISOString() }; db2.chats.unshift(thread); }
      thread.messages.push({ id: uuid(), role: "user", content: String(message), createdAt: new Date().toISOString() });
      thread.messages.push({ id: uuid(), role: "assistant", content: result.answer, createdAt: new Date().toISOString(), sourceRefs: result.sourceRefs });
      thread.updatedAt = new Date().toISOString();
      if (thread.messages.length > 50) thread.messages = thread.messages.slice(-50);
      db2.progress.xp += 2;
    });

    return NextResponse.json({ answer: result.answer, sourceRefs: result.sourceRefs, provider: result.provider, warning: result.warning });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Chat failed." }, { status: 500 });
  }
}
