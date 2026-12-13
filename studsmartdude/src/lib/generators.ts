import { v4 as uuid } from "uuid";
import {
  DocumentRecord, GeneratedQuestion, GeneratedAnswer, QuestionSet, QuizSet, QuizQuestion,
  PodcastEpisode, PodcastSegment, VisualPack, VisualNoteSection, Flashcard, FlashcardSet, MindMapNode, FlowStep,
} from "./types";
import { buildChunkIndex, retrieve, extractKeyPoints, topKeywords, splitSentences, pickDefinition } from "./rag";
import { generateText, isHeuristic, systemPromptBase, AiConfig } from "./ai";

function uid(prefix: string) { return `${prefix}_${uuid().slice(0, 8)}${Date.now().toString(36).slice(-4)}`; }

function clamp(n: number, a: number, b: number) { return Math.max(a, Math.min(b, n)); }

function sourceRef(chunk: { sectionTitle: string; page?: number }) {
  return chunk.page ? `${chunk.sectionTitle} (p.${chunk.page})` : chunk.sectionTitle;
}

function pickTopics(doc: DocumentRecord, limit = 12): string[] {
  const kws = topKeywords(doc.text, 40);
  // prefer section titles + keywords
  const titles = doc.sections.map((s) => s.title).filter((t) => t.length < 60);
  const merged: string[] = [];
  const seen = new Set<string>();
  for (const t of [...titles, ...kws]) {
    const k = t.toLowerCase().trim();
    if (!k || seen.has(k) || k.length < 3) continue;
    seen.add(k);
    merged.push(t);
    if (merged.length >= limit) break;
  }
  return merged.length ? merged : ["Key concepts"];
}

// ------------------------- QUESTIONS -------------------------

export interface QuestionGenInput {
  doc: DocumentRecord;
  subject: string;
  subjectCode?: string;
  semester?: string;
  module?: string;
  kinds: string[]; // requested kinds/marks
  counts: { marks2: number; marks5: number; marks10: number };
  difficulty: "mixed" | "easy" | "medium" | "hard";
}

export async function generateQuestionSet(input: QuestionGenInput): Promise<{ set: QuestionSet; provider: AiConfig; warning?: string }> {
  const { doc, subject } = input;
  const index = buildChunkIndex(doc.chunks);
  const topics = pickTopics(doc, 14);
  const contextChunks = retrieve([subject, input.module || "", ...topics.slice(0, 6)].join(" "), index, 8);
  const context = contextChunks.map((c, i) => `[Source ${i + 1} | ${sourceRef(c.chunk)}]\n${c.chunk.content}`).join("\n\n").slice(0, 8000);

  const { text, provider } = await generateText([
    { role: "system", content: systemPromptBase() },
    { role: "user", content: `Generate VTU-style PRACTICE exam questions (not guaranteed real exam questions) from the source material below.

Subject: ${subject}
Subject code: ${input.subjectCode || "N/A"}
Semester: ${input.semester || "N/A"}
Module/Scope: ${input.module || "Whole document"}
Difficulty: ${input.difficulty}

Return STRICT JSON (no markdown) with this shape:
{"questions":[{"question":"...","marks":2|5|10,"kind":"short|long|definition|comparison|diagram|numerical","topic":"...","importance":"high|medium|revision","sourceRef":"..."}]}

Requirements:
- Generate ${input.counts.marks2} x 2-mark, ${input.counts.marks5} x 5-mark, ${input.counts.marks10} x 10-mark questions.
- Questions must be answerable from the source material.
- Use VTU phrasing (Define, Explain, With a neat diagram, Derive, Compare, List, etc.) where suitable.
- Spread across topics/modules found in source.
- No duplicates.

SOURCE MATERIAL:
${context}` }
  ], { temperature: 0.5, maxTokens: 2200, json: true });

  let questions: GeneratedQuestion[] = [];
  if (!isHeuristic(provider) && text && text !== "__HEURISTIC_MODE__") {
    try {
      const parsed = JSON.parse(extractJson(text));
      const arr = Array.isArray(parsed.questions) ? parsed.questions : [];
      questions = arr.map((q: any) => normalizeQuestion(q, doc)).filter(Boolean) as GeneratedQuestion[];
    } catch {
      // fall back to heuristic
      questions = heuristicQuestions(doc, input);
    }
  } else {
    questions = heuristicQuestions(doc, input);
  }

  // ensure we have the requested counts (top up heuristically)
  questions = ensureQuestionCounts(questions, doc, input);

  const set: QuestionSet = {
    id: uid("qset"),
    documentId: doc.id,
    subject,
    subjectCode: input.subjectCode,
    semester: input.semester,
    module: input.module,
    createdAt: new Date().toISOString(),
    questions,
    mode: "vtu-prediction",
  };
  return { set, provider, warning: isHeuristic(provider) ? "Generated using grounded offline mode (no LLM API key configured). Configure an AI provider in .env.local for richer phrasing." : undefined };
}

function extractJson(text: string): string {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) return text.slice(start, end + 1);
  const s = text.indexOf("[");
  const e = text.lastIndexOf("]");
  if (s >= 0 && e > s) return text.slice(s, e + 1);
  return text;
}

function normalizeQuestion(q: any, doc: DocumentRecord): GeneratedQuestion | null {
  if (!q || typeof q.question !== "string") return null;
  const marks = [2,5,10].includes(Number(q.marks)) ? (Number(q.marks) as 2|5|10) : 5;
  const kind = (["short","long","definition","comparison","diagram","numerical"].includes(q.kind) ? q.kind : (marks === 2 ? "short" : "long")) as GeneratedQuestion["kind"];
  return {
    id: uid("q"),
    question: String(q.question).trim(),
    marks,
    kind,
    module: q.module,
    topic: String(q.topic || "General").slice(0, 80),
    importance: (["high","medium","revision"].includes(q.importance) ? q.importance : "medium"),
    sourceRef: q.sourceRef ? String(q.sourceRef).slice(0, 120) : doc.sections[0]?.title,
  };
}

function heuristicQuestions(doc: DocumentRecord, input: QuestionGenInput): GeneratedQuestion[] {
  const topics = pickTopics(doc, 18);
  const sections = doc.sections.length ? doc.sections : [{ id: "s1", title: doc.name, content: doc.text, index: 0 }];
  const out: GeneratedQuestion[] = [];
  const used = new Set<string>();

  const mk = (question: string, marks: 2|5|10, kind: GeneratedQuestion["kind"], topic: string, importance: GeneratedQuestion["importance"], sourceRef?: string) => {
    const key = question.toLowerCase().replace(/\s+/g, " ").trim();
    if (used.has(key)) return;
    used.add(key);
    out.push({ id: uid("q"), question, marks, kind, topic, importance, sourceRef });
  };

  for (let i = 0; i < sections.length && out.length < 40; i++) {
    const sec = sections[i];
    const t = topics[i % topics.length] || sec.title;
    const def = pickDefinition(sec.content);
    const points = extractKeyPoints(sec.content, 4);
    const p0 = points[0] || sec.content.slice(0, 120);

    mk(`Define ${t} and explain its significance.`, 2, "definition", t, "high", sec.title);
    mk(`Explain ${t} with a neat diagram.`, 5, "diagram", t, "high", sec.title);
    mk(`Describe the key concepts of ${sec.title}.`, 5, "long", sec.title, "medium", sec.title);
    mk(`List and explain the important points related to ${t}.`, 5, "long", t, "medium", sec.title);
    mk(`Discuss ${sec.title} in detail with examples.`, 10, "long", sec.title, "high", sec.title);
    if (def) mk(`Define ${def.term}.`, 2, "definition", def.term, "high", sec.title);
    if (points.length >= 2) mk(`Compare and contrast the main aspects of ${t}.`, 5, "comparison", t, "medium", sec.title);
    if (/\b(process|steps|algorithm|method|procedure|working)\b/i.test(sec.content)) mk(`Explain the working/process of ${t} with steps.`, 10, "long", t, "high", sec.title);
    if (/\b(formula|equation|calculate|compute|derive)\b/i.test(sec.content)) mk(`Derive/solve a problem based on ${t} and explain the steps.`, 10, "numerical", t, "medium", sec.title);
    // short from point
    const shortTopic = t.split(/\s+/).slice(0, 4).join(" ");
    mk(`Write a short note on ${shortTopic}.`, 2, "short", shortTopic, "revision", sec.title);
  }
  return out;
}

function ensureQuestionCounts(questions: GeneratedQuestion[], doc: DocumentRecord, input: QuestionGenInput): GeneratedQuestion[] {
  const want2 = input.counts.marks2;
  const want5 = input.counts.marks5;
  const want10 = input.counts.marks10;
  const by = (m: 2|5|10) => questions.filter((q) => q.marks === m);
  const out: GeneratedQuestion[] = [];
  const take = (m: 2|5|10, n: number) => { for (const q of by(m)) { if (out.filter(x=>x.marks===m).length >= n) break; if (!out.find(x=>x.question===q.question)) out.push(q); } };
  take(2, want2); take(5, want5); take(10, want10);

  // top up
  const pool = heuristicQuestions(doc, input);
  for (const m of [2,5,10] as const) {
    const want = m === 2 ? want2 : m === 5 ? want5 : want10;
    for (const q of pool) {
      if (q.marks !== m) continue;
      if (out.filter(x=>x.marks===m).length >= want) break;
      if (out.find(x=>x.question.toLowerCase()===q.question.toLowerCase())) continue;
      out.push(q);
    }
  }

  // trim to requested counts and stable order
  const final: GeneratedQuestion[] = [];
  for (const m of [2,5,10] as const) {
    const want = m === 2 ? want2 : m === 5 ? want5 : want10;
    final.push(...out.filter(q=>q.marks===m).slice(0, want));
  }
  // label module
  final.forEach((q, i) => { if (!q.module && input.module) q.module = input.module; q.id = q.id || uid("q"); });
  return final;
}

// ------------------------- ANSWERS -------------------------

export interface AnswerGenInput {
  doc: DocumentRecord;
  question: string;
  length: "quick" | "2m" | "5m" | "10m" | "detailed";
  mode?: "normal" | "eli5" | "simplify" | "examples";
}

export async function generateAnswer(input: AnswerGenInput): Promise<{ answer: GeneratedAnswer; provider: AiConfig; warning?: string }> {
  const { doc, question } = input;
  const index = buildChunkIndex(doc.chunks);
  const hits = retrieve(question, index, 5);
  const context = hits.map((h, i) => `[Source ${i + 1} | ${sourceRef(h.chunk)}]\n${h.chunk.content}`).join("\n\n").slice(0, 7000);
  const sourceRefs = hits.map((h) => sourceRef(h.chunk));

  const lengthGuide: Record<string, string> = {
    quick: "Very short revision answer (3-5 bullet points).",
    "2m": "2-mark answer: definition + 2-3 key points, ~60-100 words.",
    "5m": "5-mark answer: intro, 5-7 key points, example, conclusion, ~150-250 words.",
    "10m": "10-mark answer: intro, detailed explanation, headings/subpoints, example, advantages/disadvantages if relevant, diagram description, conclusion, ~350-500 words.",
    detailed: "Detailed learning answer: clear intro, deep explanation, steps, examples, common mistakes, summary, ~400-700 words.",
  };
  const modeGuide = input.mode === "eli5" ? "Explain like I'm a beginner using simple analogies." :
    input.mode === "simplify" ? "Simplify the language. Short sentences." :
    input.mode === "examples" ? "Focus on real-world examples and applications." : "Use clear exam-ready academic language.";

  const { text, provider } = await generateText([
    { role: "system", content: systemPromptBase() },
    { role: "user", content: `Answer the following question using ONLY the source material. If the source is insufficient, say what is missing.

Question: ${question}
Required length/style: ${lengthGuide[input.length]}
Mode: ${modeGuide}

Return STRICT JSON (no markdown) with shape:
{
  "introduction": "...",
  "explanation": "...",
  "points": ["..."],
  "steps": ["..."] (optional),
  "example": "..." (optional),
  "diagram": "ASCII/mermaid-like text description or flowchart steps" (optional),
  "advantages": ["..."] (optional),
  "disadvantages": ["..."] (optional),
  "conclusion": "...",
  "keywords": ["..."],
  "examTip": "...",
  "grounded": true
}

SOURCE MATERIAL:
${context || "NO SOURCE MATERIAL FOUND."}` }
  ], { temperature: 0.4, maxTokens: 1800, json: true });

  let answer: GeneratedAnswer;
  if (!isHeuristic(provider) && text && text !== "__HEURISTIC_MODE__") {
    try {
      const parsed = JSON.parse(extractJson(text));
      answer = {
        question,
        introduction: String(parsed.introduction || "").trim(),
        explanation: String(parsed.explanation || "").trim(),
        points: Array.isArray(parsed.points) ? parsed.points.map(String).slice(0, 12) : [],
        steps: Array.isArray(parsed.steps) ? parsed.steps.map(String).slice(0, 12) : undefined,
        example: parsed.example ? String(parsed.example) : undefined,
        diagram: parsed.diagram ? String(parsed.diagram) : undefined,
        advantages: Array.isArray(parsed.advantages) ? parsed.advantages.map(String).slice(0, 8) : undefined,
        disadvantages: Array.isArray(parsed.disadvantages) ? parsed.disadvantages.map(String).slice(0, 8) : undefined,
        conclusion: String(parsed.conclusion || "").trim(),
        keywords: Array.isArray(parsed.keywords) ? parsed.keywords.map(String).slice(0, 12) : topKeywords(context, 8),
        examTip: parsed.examTip ? String(parsed.examTip) : undefined,
        sourceRefs,
        length: input.length,
        grounded: parsed.grounded !== false,
      };
      if (!answer.introduction && !answer.explanation && answer.points.length === 0) {
        answer = heuristicAnswer(input, hits.map(h=>h.chunk));
      }
    } catch {
      answer = heuristicAnswer(input, hits.map(h=>h.chunk));
    }
  } else {
    answer = heuristicAnswer(input, hits.map(h=>h.chunk));
  }

  return { answer, provider, warning: isHeuristic(provider) ? "Answer generated using grounded offline mode (no LLM API key configured). Configure an AI provider for richer phrasing." : undefined };
}

function heuristicAnswer(input: AnswerGenInput, chunks: { content: string; sectionTitle: string; page?: number }[]): GeneratedAnswer {
  const context = chunks.map(c => c.content).join("\n\n");
  const refs = chunks.map(sourceRef);
  const points = extractKeyPoints(context, input.length === "2m" ? 4 : input.length === "quick" ? 4 : input.length === "5m" ? 7 : 10);
  const kws = topKeywords(context, 10);
  const def = pickDefinition(context);
  const intro = def ? def.definition : (points[0] || `This answer is based on the uploaded study material for: ${input.question}`);
  const explanation = points.slice(0, input.length === "10m" || input.length === "detailed" ? 6 : 4).join(" ");
  const example = points.find(p => /example|for instance|such as|like/i.test(p)) || (context.match(/(?:for example|for instance|e\.g\.)[^.!?]{10,160}[.!?]/i)?.[0]);
  const steps = /\b(step|process|algorithm|procedure|method)\b/i.test(context)
    ? points.filter(p => /step|first|then|next|finally|process|procedure/i.test(p)).slice(0, 6)
    : undefined;
  const conclusion = `In summary, ${input.question.replace(/^(define|explain|describe|discuss|what is|list)\s+/i, "").replace(/\?$/, "")} is an important concept covered in the provided material and should be understood with its key points${example ? " and examples" : ""}.`;
  const examTip = input.length === "2m" ? "Write a crisp definition and 2-3 key points." :
    input.length === "5m" ? "Start with a definition, give 5 key points, add an example, and end with a conclusion." :
    "Use headings, underline keywords, include a diagram/example, and end with a conclusion.";
  const grounded = context.trim().length > 40;
  return {
    question: input.question,
    introduction: intro,
    explanation: explanation || (grounded ? context.slice(0, 500) : "The uploaded document does not contain enough information to answer this question fully. Please upload a more relevant section or document."),
    points: points.length ? points : ["Source material did not provide enough extractable points for this question."],
    steps: steps && steps.length ? steps : undefined,
    example: example || undefined,
    diagram: /\b(diagram|flow|architecture|block)\b/i.test(input.question) ? "Diagram (text): [Input/Start] -> [Main Process/Components] -> [Output/End]. Refer to the labelled diagram in your notes for full marks." : undefined,
    conclusion,
    keywords: kws,
    examTip,
    sourceRefs: refs.length ? refs : ["No matching source section found"],
    length: input.length,
    grounded,
  };
}
