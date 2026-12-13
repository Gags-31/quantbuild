import { v4 as uuid } from "uuid";
import { DocumentRecord, PodcastEpisode, PodcastSegment, VisualPack, VisualNoteSection, MindMapNode, FlowStep, Flashcard, FlashcardSet } from "./types";
import { buildChunkIndex, retrieve, extractKeyPoints, topKeywords, pickDefinition, splitSentences } from "./rag";
import { generateText, isHeuristic, systemPromptBase, AiConfig } from "./ai";

function uid(prefix: string) { return `${prefix}_${uuid().slice(0, 8)}${Date.now().toString(36).slice(-4)}`; }
function sourceRef(chunk: { sectionTitle: string; page?: number }) { return chunk.page ? `${chunk.sectionTitle} (p.${chunk.page})` : chunk.sectionTitle; }
function extractJson(text: string): string { const s=text.indexOf("{"); const e=text.lastIndexOf("}"); if(s>=0&&e>s) return text.slice(s,e+1); return text; }

// ------------------------- PODCAST -------------------------

export async function generatePodcast(doc: DocumentRecord, mode: "solo" | "two-person", style: "full" | "quick"): Promise<{ episode: PodcastEpisode; provider: AiConfig; warning?: string }> {
  const index = buildChunkIndex(doc.chunks);
  const topics = doc.sections.slice(0, 8).map(s => s.title);
  const context = retrieve(topics.join(" ") || doc.name, index, 8).map((h,i)=>`[${sourceRef(h.chunk)}]\n${h.chunk.content}`).join("\n\n").slice(0, 8000);

  const { text, provider } = await generateText([
    { role: "system", content: systemPromptBase() },
    { role: "user", content: `Create a natural educational podcast script from the source material.

Mode: ${mode === "two-person" ? "Two hosts (A and B) having a friendly conversation" : "Solo tutor explaining clearly"}.
Length: ${style === "quick" ? "Short revision (5-8 segments)" : "Full chapter podcast (8-14 segments)"}.

Return STRICT JSON (no markdown):
{"title":"...","segments":[{"speaker":"${mode === "two-person" ? "A|B" : "Tutor"}","title":"...","chapter":"...","text":"..."}]}

Rules:
- Sound natural and conversational, not like reading a textbook.
- Include intro, concept explanations, examples, exam tips, recap.
- Ground every segment in the source material.
- Each segment 40-120 words.

SOURCE MATERIAL:
${context}` }
  ], { temperature: 0.7, maxTokens: 2600, json: true });

  let segments: PodcastSegment[] = [];
  let title = `${doc.name} — ${style === "quick" ? "Quick Revision" : "Study Podcast"}`;
  if (!isHeuristic(provider) && text && text !== "__HEURISTIC_MODE__") {
    try {
      const parsed = JSON.parse(extractJson(text));
      title = parsed.title || title;
      const arr = Array.isArray(parsed.segments) ? parsed.segments : [];
      segments = arr.map((s: any, i: number) => ({
        id: uid("seg"),
        title: String(s.title || `Part ${i + 1}`),
        speaker: (mode === "two-person" ? (String(s.speaker).toUpperCase() === "B" ? "B" : "A") : "Tutor") as PodcastSegment["speaker"],
        text: String(s.text || "").trim(),
        chapter: String(s.chapter || s.title || `Chapter ${i + 1}`).slice(0, 80),
      })).filter(s => s.text.length > 20);
    } catch {
      segments = heuristicPodcast(doc, mode, style);
    }
  } else {
    segments = heuristicPodcast(doc, mode, style);
  }
  if (segments.length === 0) segments = heuristicPodcast(doc, mode, style);

  const transcript = segments.map(s => `${s.speaker === "A" ? "Host A" : s.speaker === "B" ? "Host B" : "Tutor"}: ${s.text}`).join("\n\n");
  const words = transcript.split(/\s+/).length;
  return {
    episode: {
      id: uid("pod"),
      documentId: doc.id,
      documentName: doc.name,
      createdAt: new Date().toISOString(),
      mode,
      title,
      segments,
      transcript,
      durationEstimateMinutes: Math.max(2, Math.round(words / 150)),
    },
    provider,
    warning: isHeuristic(provider) ? "Podcast script generated using grounded offline mode. Configure an AI provider for more natural narration." : undefined,
  };
}

function heuristicPodcast(doc: DocumentRecord, mode: "solo" | "two-person", style: "full" | "quick"): PodcastSegment[] {
  const sections = doc.sections.slice(0, style === "quick" ? 4 : 8);
  const segs: PodcastSegment[] = [];
  const sp = (i: number): PodcastSegment["speaker"] => mode === "two-person" ? (i % 2 === 0 ? "A" : "B") : "Tutor";

  const introText = mode === "two-person"
    ? `Hey everyone, welcome back to StudSmartDude! Today we're breaking down "${doc.name}" into simple, exam-ready ideas. Ready?`
    : `Welcome to StudSmartDude. In this session, we'll walk through "${doc.name}" step by step, focusing on what matters for your exams.`;
  segs.push({ id: uid("seg"), title: "Intro", speaker: sp(0), text: introText, chapter: "Introduction" });
  if (mode === "two-person") {
    segs.push({ id: uid("seg"), title: "Intro reply", speaker: "B", text: `Absolutely. We'll keep it simple, use examples, and highlight the key VTU exam points. Let's start with the big picture.`, chapter: "Introduction" });
  }

  sections.forEach((sec, i) => {
    const points = extractKeyPoints(sec.content, 3);
    const def = pickDefinition(sec.content);
    const main = def ? def.definition : (points[0] || sec.content.slice(0, 220));
    const extra = points.slice(1).join(" ");
    const examTip = `For exams, remember the definition, key points, and at least one example for ${sec.title}.`;
    if (mode === "two-person") {
      segs.push({ id: uid("seg"), title: sec.title, speaker: "A", text: `Let's talk about ${sec.title}. ${main}`, chapter: sec.title });
      segs.push({ id: uid("seg"), title: `${sec.title} details`, speaker: "B", text: `${extra ? extra + " " : ""}Here's an exam tip: ${examTip}`, chapter: sec.title });
    } else {
      segs.push({ id: uid("seg"), title: sec.title, speaker: "Tutor", text: `Let's understand ${sec.title}. ${main} ${extra ? extra : ""}`, chapter: sec.title });
      segs.push({ id: uid("seg"), title: `${sec.title} exam tip`, speaker: "Tutor", text: examTip, chapter: sec.title });
    }
  });

  const recap = mode === "two-person"
    ? `That was a solid revision. The key is to understand the definitions, remember the main points, and practice writing structured answers.`
    : `Quick recap: focus on definitions, core concepts, examples, and exam keywords. Revise these sections once more before your test.`;
  segs.push({ id: uid("seg"), title: "Recap", speaker: sp(segs.length), text: recap, chapter: "Recap" });
  return segs.slice(0, style === "quick" ? 10 : 16);
}

// ------------------------- VISUAL NOTES -------------------------

export async function generateVisualPack(doc: DocumentRecord, topic?: string): Promise<{ pack: VisualPack; provider: AiConfig; warning?: string }> {
  const index = buildChunkIndex(doc.chunks);
  const focus = topic || doc.sections[0]?.title || doc.name;
  const hits = retrieve(focus, index, 6);
  const context = hits.map((h,i)=>`[${sourceRef(h.chunk)}]\n${h.chunk.content}`).join("\n\n").slice(0, 7000);

  const { text, provider } = await generateText([
    { role: "system", content: systemPromptBase() },
    { role: "user", content: `Create structured visual study notes from the source material.
Topic focus: ${focus}

Return STRICT JSON:
{
  "topic":"...",
  "sections":[{"title":"...","color":"purple|blue|green|orange|pink|yellow|red","icon":"book|lightbulb|star|alert|formula|example|check","points":["..."],"examTip":"..."}],
  "mindMap":{"label":"...","children":[{"label":"...","children":[{"label":"..."}]}]},
  "flowchart":[{"label":"...","detail":"..."}],
  "comparison":{"title":"...","left":"...","right":"...","rows":[{"aspect":"...","left":"...","right":"..."}]} (optional),
  "formulas":[{"term":"...","value":"...","note":"..."}],
  "quickSummary":["..."]
}
Use 4-7 sections. Ground in source. Keep points short.

SOURCE:
${context}` }
  ], { temperature: 0.4, maxTokens: 2200, json: true });

  if (!isHeuristic(provider) && text && text !== "__HEURISTIC_MODE__") {
    try {
      const parsed = JSON.parse(extractJson(text));
      const pack: VisualPack = {
        id: uid("vis"),
        documentId: doc.id,
        documentName: doc.name,
        createdAt: new Date().toISOString(),
        topic: parsed.topic || focus,
        sections: (Array.isArray(parsed.sections) ? parsed.sections : []).slice(0, 8).map((s: any, i: number) => ({
          id: uid("vs"),
          title: String(s.title || `Section ${i+1}`),
          color: (["purple","blue","green","orange","pink","yellow","red"].includes(s.color) ? s.color : ["purple","blue","green","orange","pink","yellow"][i % 6]) as VisualNoteSection["color"],
          icon: String(s.icon || "star"),
          points: Array.isArray(s.points) ? s.points.map(String).slice(0, 6) : [],
          examTip: s.examTip ? String(s.examTip) : undefined,
        })),
        mindMap: normalizeMindMap(parsed.mindMap, focus),
        flowchart: (Array.isArray(parsed.flowchart) ? parsed.flowchart : []).slice(0, 8).map((f: any, i: number) => ({ id: uid("fl"), label: String(f.label || `Step ${i+1}`), detail: f.detail ? String(f.detail) : undefined })),
        comparison: parsed.comparison && Array.isArray(parsed.comparison.rows) ? {
          title: String(parsed.comparison.title || "Comparison"),
          left: String(parsed.comparison.left || "A"),
          right: String(parsed.comparison.right || "B"),
          rows: parsed.comparison.rows.slice(0, 6).map((r: any) => ({ aspect: String(r.aspect||""), left: String(r.left||""), right: String(r.right||"") })),
        } : undefined,
        formulas: (Array.isArray(parsed.formulas) ? parsed.formulas : []).slice(0, 8).map((f: any) => ({ term: String(f.term||""), value: String(f.value||""), note: f.note ? String(f.note) : undefined })),
        quickSummary: Array.isArray(parsed.quickSummary) ? parsed.quickSummary.map(String).slice(0, 8) : [],
      };
      if (pack.sections.length === 0) return { pack: heuristicVisual(doc, focus), provider, warning: "LLM output incomplete; used grounded fallback." };
      return { pack, provider };
    } catch {
      return { pack: heuristicVisual(doc, focus), provider, warning: "LLM output could not be parsed; used grounded offline fallback." };
    }
  }
  return { pack: heuristicVisual(doc, focus), provider, warning: "Generated using grounded offline mode. Configure an AI provider for richer visuals." };
}

function normalizeMindMap(node: any, fallback: string): MindMapNode {
  if (!node || typeof node !== "object") return { label: fallback, children: [] };
  return {
    label: String(node.label || fallback).slice(0, 60),
    children: Array.isArray(node.children) ? node.children.slice(0, 8).map((c: any) => normalizeMindMap(c, "Topic")) : [],
  };
}

function heuristicVisual(doc: DocumentRecord, focus: string): VisualPack {
  const index = buildChunkIndex(doc.chunks);
  const hits = retrieve(focus, index, 6);
  const chunks = hits.length ? hits.map(h=>h.chunk) : doc.chunks.slice(0, 5);
  const context = chunks.map(c=>c.content).join("\n\n");
  const kws = topKeywords(context, 12);
  const points = extractKeyPoints(context, 10);
  const sections: VisualNoteSection[] = [
    { id: uid("vs"), title: "Definitions", color: "purple", icon: "book", points: points.filter(p=>/is defined as|refers to|means|is a/i.test(p)).slice(0,4).concat(points.slice(0,2)).slice(0,4), examTip: "Start answers with a clear definition." },
    { id: uid("vs"), title: "Core Concepts", color: "blue", icon: "lightbulb", points: points.slice(0,5), examTip: "Explain concepts in your own words, then add keywords." },
    { id: uid("vs"), title: "Examples", color: "orange", icon: "example", points: points.filter(p=>/example|such as|for instance|like/i.test(p)).slice(0,4).concat([`Example: relate ${focus} to a real-world scenario from your module.`]).slice(0,4), examTip: "Examples fetch easy marks." },
    { id: uid("vs"), title: "Important Exam Points", color: "pink", icon: "star", points: points.slice(2,7), examTip: "Underline keywords and write in points." },
    { id: uid("vs"), title: "Formulas & Key Terms", color: "yellow", icon: "formula", points: kws.slice(0,8).map(k=>`Key term: ${k}`), examTip: "Revise key terms before the exam." },
    { id: uid("vs"), title: "Common Mistakes", color: "red", icon: "alert", points: ["Don't write vague definitions.", "Don't skip diagrams when asked.", "Don't forget examples and conclusion."], examTip: "A neat structure avoids losing marks." },
  ];
  const mindMap: MindMapNode = {
    label: focus.slice(0, 50),
    children: chunks.slice(0, 5).map(c => ({
      label: c.sectionTitle.slice(0, 40),
      children: extractKeyPoints(c.content, 2).map(p => ({ label: p.slice(0, 50) }))
    }))
  };
  const flowchart: FlowStep[] = [
    { id: uid("fl"), label: "Understand the concept", detail: `Read the definition of ${focus}.` },
    { id: uid("fl"), label: "Learn key points", detail: "Memorize 5-7 main points." },
    { id: uid("fl"), label: "Study example/diagram", detail: "Link theory to an example or diagram." },
    { id: uid("fl"), label: "Practice answer writing", detail: "Write a 5-mark and 10-mark answer." },
    { id: uid("fl"), label: "Quick revision", detail: "Use flashcards and quiz before exam." },
  ];
  return {
    id: uid("vis"),
    documentId: doc.id,
    documentName: doc.name,
    createdAt: new Date().toISOString(),
    topic: focus,
    sections,
    mindMap,
    flowchart,
    formulas: kws.slice(0,6).map(k => ({ term: k, value: `Important term related to ${focus}`, note: "Revise definition" })),
    quickSummary: points.slice(0,6),
  };
}

// ------------------------- FLASHCARDS -------------------------

export async function generateFlashcards(doc: DocumentRecord): Promise<{ set: FlashcardSet; provider: AiConfig; warning?: string }> {
  const index = buildChunkIndex(doc.chunks);
  const context = doc.chunks.slice(0, 10).map(c=>`[${sourceRef(c)}]\n${c.content}`).join("\n\n").slice(0, 8000);
  const { text, provider } = await generateText([
    { role: "system", content: systemPromptBase() },
    { role: "user", content: `Create study flashcards from the source.
Return STRICT JSON: {"cards":[{"front":"...","back":"...","topic":"...","sourceRef":"..."}]}
Make 12-16 cards. Front should be a question/term. Back should be a clear answer.

SOURCE:
${context}` }
  ], { temperature: 0.4, maxTokens: 1800, json: true });

  let cards: Flashcard[] = [];
  if (!isHeuristic(provider) && text && text !== "__HEURISTIC_MODE__") {
    try {
      const parsed = JSON.parse(extractJson(text));
      const arr = Array.isArray(parsed.cards) ? parsed.cards : [];
      cards = arr.slice(0, 20).map((c: any) => ({ id: uid("fc"), front: String(c.front||""), back: String(c.back||""), topic: String(c.topic||"General"), sourceRef: c.sourceRef ? String(c.sourceRef) : undefined })).filter(c=>c.front && c.back);
    } catch { cards = heuristicFlashcards(doc); }
  } else {
    cards = heuristicFlashcards(doc);
  }
  if (cards.length < 6) cards = heuristicFlashcards(doc);

  return {
    set: { id: uid("fcset"), documentId: doc.id, documentName: doc.name, createdAt: new Date().toISOString(), cards },
    provider,
    warning: isHeuristic(provider) ? "Flashcards generated using grounded offline mode." : undefined,
  };
}

function heuristicFlashcards(doc: DocumentRecord): Flashcard[] {
  const cards: Flashcard[] = [];
  for (const sec of doc.sections.slice(0, 12)) {
    const def = pickDefinition(sec.content);
    const points = extractKeyPoints(sec.content, 3);
    if (def) {
      cards.push({ id: uid("fc"), front: `What is ${def.term}?`, back: def.definition, topic: sec.title, sourceRef: sec.title });
    }
    if (points[0]) {
      cards.push({ id: uid("fc"), front: `Explain: ${sec.title}`, back: points.slice(0,3).join(" "), topic: sec.title, sourceRef: sec.title });
    }
  }
  // dedupe and limit
  const seen = new Set<string>();
  return cards.filter(c => { const k=c.front.toLowerCase(); if(seen.has(k)) return false; seen.add(k); return true; }).slice(0, 16);
}

// ------------------------- CHAT (Ask Your Document) -------------------------

export async function answerChat(doc: DocumentRecord, question: string, history: {role:"user"|"assistant";content:string}[]): Promise<{ answer: string; sourceRefs: string[]; provider: AiConfig; warning?: string }> {
  const index = buildChunkIndex(doc.chunks);
  const hits = retrieve(question, index, 5);
  const context = hits.map((h,i)=>`[Source ${i+1} | ${sourceRef(h.chunk)}]\n${h.chunk.content}`).join("\n\n").slice(0, 7000);
  const sourceRefs = hits.map(h=>sourceRef(h.chunk));

  const { text, provider } = await generateText([
    { role: "system", content: systemPromptBase() + "\nAnswer the student's question using the source material. If not found, say so." },
    ...history.slice(-6).map(m => ({ role: m.role, content: m.content } as any)),
    { role: "user", content: `Question: ${question}\n\nSOURCE MATERIAL:\n${context || "No relevant source found."}` }
  ], { temperature: 0.4, maxTokens: 900 });

  if (isHeuristic(provider) || text === "__HEURISTIC_MODE__") {
    const points = extractKeyPoints(hits.map(h=>h.chunk.content).join("\n\n"), 5);
    const answer = points.length
      ? `Based on your document (${sourceRefs.join(", ") || "uploaded material"}):\n\n${points.map(p=>`• ${p}`).join("\n")}\n\n(Generated in grounded offline mode. Configure an AI provider for a more conversational answer.)`
      : `I couldn't find enough relevant information in the uploaded document to answer that confidently. Try asking more specifically about a topic present in the document.`;
    return { answer, sourceRefs, provider, warning: "Grounded offline mode." };
  }

  return { answer: text, sourceRefs, provider };
}
