import { NextRequest, NextResponse } from "next/server";
import { v4 as uuid } from "uuid";
import { readDb, updateDb, saveUpload } from "@/lib/store";
import { extractDocument, chunkDocument } from "@/lib/extract";
import { DocumentRecord } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const db = readDb();
  const docs = db.documents.map(({ text, chunks, sections, ...rest }) => ({
    ...rest,
    textLength: text?.length || 0,
    chunkCount: chunks?.length || 0,
    sectionCount: sections?.length || 0,
  }));
  return NextResponse.json({ documents: docs });
}

function detectType(name: string): "pdf" | "docx" | "pptx" | "txt" | null {
  const ext = name.toLowerCase().split(".").pop();
  if (ext === "pdf") return "pdf";
  if (ext === "docx") return "docx";
  if (ext === "pptx") return "pptx";
  if (ext === "txt") return "txt";
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    const subject = String(form.get("subject") || "General");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file uploaded. Please choose a PDF, DOCX, PPTX, or TXT file." }, { status: 400 });
    }
    const type = detectType(file.name);
    if (!type) {
      return NextResponse.json({ error: "Unsupported file type. Please upload a PDF, DOCX, PPTX, or TXT file." }, { status: 400 });
    }
    const maxBytes = 25 * 1024 * 1024;
    if (file.size > maxBytes) {
      return NextResponse.json({ error: "File is too large (max 25MB). Please upload a smaller file." }, { status: 400 });
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const id = uuid();
    const storedPath = saveUpload(file.name, bytes);

    const base: DocumentRecord = {
      id,
      name: file.name.replace(/\.[^.]+$/, ""),
      originalName: file.name,
      subject,
      fileType: type,
      size: file.size,
      uploadedAt: new Date().toISOString(),
      status: "processing",
      pageCount: undefined,
      wordCount: 0,
      sections: [],
      chunks: [],
      text: "",
      progress: 10,
      progressStep: "Uploading document...",
      questionSetIds: [],
      quizIds: [],
      podcastIds: [],
      visualIds: [],
      flashcardIds: [],
    };

    updateDb((db) => { db.documents.unshift(base); });

    try {
      // extraction
      updateDb((db) => { const d = db.documents.find(x=>x.id===id); if(d){ d.progress=30; d.progressStep="Extracting text..."; }});
      const extracted = await extractDocument(bytes, type, file.name);

      updateDb((db) => { const d = db.documents.find(x=>x.id===id); if(d){ d.progress=60; d.progressStep="Understanding chapters and sections..."; }});
      const sections = extracted.sections;
      const chunks = chunkDocument(id, sections);

      updateDb((db) => { const d = db.documents.find(x=>x.id===id); if(d){ d.progress=85; d.progressStep="Preparing your study material..."; }});

      updateDb((db) => {
        const d = db.documents.find(x=>x.id===id);
        if (!d) return;
        d.status = "ready";
        d.progress = 100;
        d.progressStep = "Ready to study!";
        d.text = extracted.text;
        d.sections = sections;
        d.chunks = chunks;
        d.pageCount = extracted.pageCount;
        d.wordCount = extracted.wordCount;
        d.error = undefined;
        // store path in name-safe way via (hidden) property
        (d as any)._filePath = storedPath;
        db.progress.documentsStudied = db.documents.filter(x=>x.status==="ready").length;
      });

      const db = readDb();
      const doc = db.documents.find(x=>x.id===id)!;
      const { text, chunks: _c, sections: _s, ...safe } = doc as any;
      return NextResponse.json({ document: { ...safe, textLength: text.length, chunkCount: _c.length, sectionCount: _s.length } });
    } catch (err: any) {
      updateDb((db) => {
        const d = db.documents.find(x=>x.id===id);
        if (d) { d.status = "error"; d.error = err?.message || "Failed to process document."; d.progress = 100; d.progressStep = "Processing failed"; }
      });
      return NextResponse.json({ error: err?.message || "Failed to process document." }, { status: 500 });
    }
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Upload failed." }, { status: 500 });
  }
}
