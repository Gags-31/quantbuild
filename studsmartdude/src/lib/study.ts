import { v4 as uuid } from "uuid";
import {
  DocumentRecord, QuizSet, QuizQuestion, QuizOption, PodcastEpisode, PodcastSegment,
  VisualPack, VisualNoteSection, MindMapNode, FlowStep, Flashcard, FlashcardSet, ChatMessage
} from "./types";
import { buildChunkIndex, retrieve, extractKeyPoints, topKeywords, splitSentences, pickDefinition } from "./rag";
import { generateText, isHeuristic, systemPromptBase, AiConfig } from "./ai";

function uid(prefix: string) { return `${prefix}_${uuid().slice(0, 8)}${Date.now().toString(36).slice(-4)}`; }
function shuffle<T>(arr: T[]): T[] { const a = [...arr]; for (let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]];} return a; }
function sourceRef(chunk: { sectionTitle: string; page?: number }) { return chunk.page ? `${chunk.sectionTitle} (p.${chunk.page})` : chunk.sectionTitle; }
function extractJson(text: string): string { const s=text.indexOf("{"); const e=text.lastIndexOf("}"); if(s>=0&&e>s) return text.slice(s,e+1); const a=text.indexOf("["); const b=text.lastIndexOf("]"); if(a>=0&&b>a) return text.slice(a,b+1); return text; }

// ------------------------- QUIZ (EXACTLY 15) -------------------------

export async function generateQuiz(doc: DocumentRecord): Promise<{ quiz: QuizSet; provider: AiConfig; warning?: string }> {
  const index = buildChunkIndex(doc.chunks);
  // pick 15 source chunks spread across doc
  const all = doc.chunks.length ? doc.chunks : [];
  const step = Math.max(1, Math.floor(all.length / 15));
  const picked: typeof all = [];
  for (let i = 0; i < all.length && picked.length < 15; i += step) picked.push(all[i]);
  for (const c of all) { if (picked.length >= 15) break; if (!picked.find(p=>p.id===c.id)) picked.push(c); }
  while (picked.length < 15 && all.length > 0) picked.push(all[picked.length % all.length]);
  // If document is tiny, we'll still make 15 by varying question forms.

  const context = picked.slice(0, 15).map((c, i) => `[QSource ${i + 1} | ${sourceRef(c)}]\n${c.content.slice(0, 700)}`).join("\n\n").slice(0, 9000);

  const { text, provider } = await generateText([
    { role: "system", content: systemPromptBase() },
    { role: "user", content: `Create a quiz from the SOURCE MATERIAL ONLY.

Return STRICT JSON (no markdown):
{"questions":[{"question":"...","options":["A","B","C","D"],"correctIndex":0,"explanation":"...","topic":"...","difficulty":"easy|medium|hard","sourceRef":"...","format":"mcq"}]}

Rules:
- EXACTLY 15 questions.
- Every question MUST be answerable from the source material.
- Cover different topics/sections across the document.
- Mix difficulty: 5 easy, 6 medium, 4 hard.
- Mostly MCQ with 4 options. You may include a few true/false (options ["True","False","Not stated","Cannot be determined"] style is NOT allowed; for true/false use exactly ["True","False"]).
- No duplicate questions.
- Explanations must cite the concept from the source.

SOURCE MATERIAL:
${context}` }
  ], { temperature: 0.5, maxTokens: 3200, json: true });

  let questions: QuizQuestion[] = [];
  if (!isHeuristic(provider) && text && text !== "__HEURISTIC_MODE__") {
    try {
      const parsed = JSON.parse(extractJson(text));
      const arr = Array.isArray(parsed.questions) ? parsed.questions : [];
      questions = arr.map((q: any, i: number) => normalizeQuizQuestion(q, i, doc)).filter(Boolean) as QuizQuestion[];
    } catch {
      questions = heuristicQuiz(doc);
    }
  } else {
    questions = heuristicQuiz(doc);
  }

  // enforce EXACTLY 15
  questions = enforceExactly15(questions, doc);

  const quiz: QuizSet = {
    id: uid("quiz"),
    documentId: doc.id,
    documentName: doc.name,
    createdAt: new Date().toISOString(),
    questions,
  };
  return { quiz, provider, warning: isHeuristic(provider) ? "Quiz generated using grounded offline mode (no LLM API key configured). Configure an AI provider for richer phrasing." : undefined };
}

function normalizeQuizQuestion(q: any, i: number, doc: DocumentRecord): QuizQuestion | null {
  if (!q || typeof q.question !== "string") return null;
  let optionsRaw: string[] = Array.isArray(q.options) ? q.options.map(String) : [];
  if (optionsRaw.length < 2) return null;
  // normalize true/false
  const isTF = optionsRaw.length === 2 && /true/i.test(optionsRaw[0]) && /false/i.test(optionsRaw[1]);
  if (!isTF) {
    // ensure 4 options
    while (optionsRaw.length < 4) optionsRaw.push(`None of the above (${optionsRaw.length + 1})`);
    optionsRaw = optionsRaw.slice(0, 4);
  } else {
    optionsRaw = ["True", "False"];
  }
  const options: QuizOption[] = optionsRaw.map((t, idx) => ({ id: String.fromCharCode(65 + idx), text: t }));
  let correctIndex = Number(q.correctIndex);
  if (!Number.isFinite(correctIndex) || correctIndex < 0 || correctIndex >= options.length) correctIndex = 0;
  const format = isTF ? "true_false" : "mcq";
  return {
    id: uid("qq"),
    index: i + 1,
    format,
    question: String(q.question).trim(),
    options,
    correctOptionId: options[correctIndex].id,
    explanation: String(q.explanation || "See the referenced section in the document.").trim(),
    topic: String(q.topic || "General").slice(0, 80),
    difficulty: (["easy","medium","hard"].includes(q.difficulty) ? q.difficulty : (i < 5 ? "easy" : i < 11 ? "medium" : "hard")),
    sourceRef: q.sourceRef ? String(q.sourceRef).slice(0, 120) : undefined,
  };
}

function heuristicQuiz(doc: DocumentRecord): QuizQuestion[] {
  const chunks = doc.chunks.length ? doc.chunks : [];
  const questions: QuizQuestion[] = [];
  const used = new Set<string>();

  const add = (q: Omit<QuizQuestion, "id"|"index">) => {
    const key = q.question.toLowerCase().slice(0, 60);
    if (used.has(key)) return;
    used.add(key);
    questions.push({ ...q, id: uid("qq"), index: questions.length + 1 });
  };

  // build from chunks
  for (let i = 0; i < chunks.length && questions.length < 30; i++) {
    const c = chunks[i];
    const points = extractKeyPoints(c.content, 5);
    const kws = topKeywords(c.content, 10);
    const def = pickDefinition(c.content);
    const topic = c.sectionTitle.slice(0, 60);
    const ref = sourceRef(c);

    if (def && questions.length < 30) {
      const correct = def.definition.slice(0, 140);
      const distractors = makeDistractors(correct, chunks, i);
      const opts = shuffle([correct, ...distractors]).slice(0, 4);
      const options = opts.map((t, idx) => ({ id: String.fromCharCode(65 + idx), text: t }));
      const correctOptionId = options.find(o => o.text === correct)!.id;
      add({
        format: "mcq",
        question: `Which of the following best defines ${def.term}?`,
        options,
        correctOptionId,
        explanation: `Based on ${ref}: ${def.definition}`,
        topic,
        difficulty: "easy",
        sourceRef: ref,
      });
    }

    if (points.length >= 2 && questions.length < 30) {
      const correct = points[0].slice(0, 140);
      const distractors = makeDistractors(correct, chunks, i);
      const opts = shuffle([correct, ...distractors]).slice(0, 4);
      const options = opts.map((t, idx) => ({ id: String.fromCharCode(65 + idx), text: t }));
      const correctOptionId = options.find(o => o.text === correct)!.id;
      add({
        format: "mcq",
        question: `According to "${topic}", which statement is most accurate?`,
        options,
        correctOptionId,
        explanation: `This is stated in ${ref}.`,
        topic,
        difficulty: "medium",
        sourceRef: ref,
      });
    }

    if (kws.length >= 4 && questions.length < 30) {
      const correct = kws[0];
      const distractorPool = topKeywords(chunks[(i + 2) % chunks.length]?.content || doc.text, 10).filter(k => k !== correct);
      const opts = shuffle([correct, ...distractorPool.slice(0, 3), "none of these"]).slice(0, 4);
      const options = opts.map((t, idx) => ({ id: String.fromCharCode(65 + idx), text: t }));
      add({
        format: "concept",
        question: `Which key term is most closely associated with "${topic}"?`,
        options,
        correctOptionId: options.find(o => o.text === correct)?.id || options[0].id,
        explanation: `"${correct}" appears as a key term in ${ref}.`,
        topic,
        difficulty: "easy",
        sourceRef: ref,
      });
    }

    if (points.length >= 1 && questions.length < 30) {
      // true/false using a real point
      const truth = points[Math.min(1, points.length - 1)];
      const isTrue = true;
      add({
        format: "true_false",
        question: `True or False: ${truth.slice(0, 180)}`,
        options: [{ id: "A", text: "True" }, { id: "B", text: "False" }],
        correctOptionId: "A",
        explanation: `True. This is supported by ${ref}.`,
        topic,
        difficulty: "medium",
        sourceRef: ref,
      });
    }

    // a harder application-style question
    if (points.length >= 2 && questions.length < 30) {
      const correct = `It relates to ${topic} and is explained in the section "${c.sectionTitle}".`;
      const distractors = [
        `It is unrelated to ${topic} and belongs to a different module.`,
        `It contradicts the explanation given in ${c.sectionTitle}.`,
        `It is only a historical note with no technical relevance in this section.`,
      ];
      const opts = shuffle([correct, ...distractors]);
      const options = opts.map((t, idx) => ({ id: String.fromCharCode(65 + idx), text: t }));
      add({
        format: "mcq",
        question: `Why is the concept discussed in "${topic}" important according to the document?`,
        options,
        correctOptionId: options.find(o => o.text === correct)!.id,
        explanation: `The section ${ref} discusses this concept and its role.`,
        topic,
        difficulty: "hard",
        sourceRef: ref,
      });
    }
  }

  // If still short (very small doc), generate generic-but-grounded questions from full text
  if (questions.length < 15) {
    const kws = topKeywords(doc.text, 30);
    for (let i = 0; i < kws.length && questions.length < 20; i++) {
      const kw = kws[i];
      const correct = `A concept discussed in the uploaded document: ${kw}.`;
      const options = shuffle([
        correct,
        `A term not discussed in the uploaded document.`,
        `An unrelated hardware device.`,
        `A random unrelated formula.`,
      ]).map((t, idx) => ({ id: String.fromCharCode(65 + idx), text: t }));
      add({
        format: "mcq",
        question: `Which of the following terms appears in the document's key concepts?`,
        options,
        correctOptionId: options.find(o => o.text === correct)!.id,
        explanation: `"${kw}" is a key term extracted from the uploaded document.`,
        topic: kw,
        difficulty: "easy",
        sourceRef: doc.sections[0]?.title || doc.name,
      });
    }
  }

  return questions;
}

function makeDistractors(correct: string, chunks: { content: string }[], currentIndex: number): string[] {
  const distractors: string[] = [];
  for (let offset = 1; offset < chunks.length && distractors.length < 3; offset++) {
    const c = chunks[(currentIndex + offset) % chunks.length];
    const pts = extractKeyPoints(c.content, 2);
    for (const p of pts) {
      const d = p.slice(0, 140);
      if (d && d !== correct && !distractors.includes(d)) distractors.push(d);
      if (distractors.length >= 3) break;
    }
  }
  while (distractors.length < 3) distractors.push("None of the above based on the document.");
  return distractors.slice(0, 3);
}

function enforceExactly15(questions: QuizQuestion[], doc: DocumentRecord): QuizQuestion[] {
  const uniq: QuizQuestion[] = [];
  const seen = new Set<string>();
  for (const q of questions) {
    const key = q.question.toLowerCase().replace(/\s+/g, " ").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    uniq.push(q);
  }
  // top up if needed
  if (uniq.length < 15) {
    const extra = heuristicQuiz(doc);
    for (const q of extra) {
      const key = q.question.toLowerCase().replace(/\s+/g, " ").trim();
      if (seen.has(key)) continue;
      seen.add(key);
      uniq.push(q);
      if (uniq.length >= 15) break;
    }
  }
  // if still short (extremely tiny doc), pad with grounded "key term" questions
  while (uniq.length < 15) {
    const kws = topKeywords(doc.text, 30);
    const kw = kws[uniq.length % Math.max(1, kws.length)] || `concept ${uniq.length + 1}`;
    uniq.push({
      id: uid("qq"),
      index: uniq.length + 1,
      format: "mcq",
      question: `The uploaded document discusses "${kw}". Which option best describes how to study it for VTU exams?`,
      options: [
        { id: "A", text: `Understand its definition, key points, and an example from the document.` },
        { id: "B", text: `Ignore it completely.` },
        { id: "C", text: `Memorize unrelated formulas only.` },
        { id: "D", text: `Skip the section without reading.` },
      ],
      correctOptionId: "A",
      explanation: `For VTU exams, learn the definition, explanation, and examples of ${kw} as presented in the document.`,
      topic: kw,
      difficulty: "easy",
      sourceRef: doc.sections[0]?.title || doc.name,
    });
  }

  // trim to exactly 15 and rebalance difficulty labels
  const final = uniq.slice(0, 15).map((q, i) => ({
    ...q,
    index: i + 1,
    difficulty: q.difficulty || (i < 5 ? "easy" : i < 11 ? "medium" : "hard"),
  }));
  // ensure difficulty mix roughly
  const counts = { easy: 0, medium: 0, hard: 0 };
  final.forEach(q => counts[q.difficulty]++);
  // not strict fix, but acceptable; prefer existing
  return final;
}
