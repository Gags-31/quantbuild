import { DocumentChunk } from "./types";

export interface ScoredChunk {
  chunk: DocumentChunk;
  score: number;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOP.has(t));
}

const STOP = new Set([
  "the","and","for","with","that","this","from","are","was","were","have","has","had","not","but","can","will","its","into","than","then","them","they","you","your","our","out","use","used","using","also","such","each","which","their","there","about","when","where","what","how","why","who","all","any","both","more","most","other","some","over","under","between","very","into","through","during","before","after","above","below","same","being","been","does","did","done","make","made","like","just","only","know","show","shown","may","might","should","could","would","these","those","while","per","via","etc","define","explain","what","list","describe"
]);

function termFreq(tokens: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of tokens) m.set(t, (m.get(t) || 0) + 1);
  return m;
}

export function buildChunkIndex(chunks: DocumentChunk[]) {
  const docs = chunks.map((c) => {
    const tokens = tokenize(c.content + " " + c.sectionTitle);
    return { chunk: c, tokens, tf: termFreq(tokens) };
  });
  const df = new Map<string, number>();
  for (const d of docs) {
    for (const term of new Set(d.tokens)) df.set(term, (df.get(term) || 0) + 1);
  }
  const N = Math.max(1, docs.length);
  return { docs, df, N };
}

export type ChunkIndex = ReturnType<typeof buildChunkIndex>;

function scoreDoc(queryTf: Map<string, number>, queryTokens: string[], doc: ChunkIndex["docs"][number], index: ChunkIndex): number {
  let score = 0;
  for (const [term, qCount] of queryTf) {
    const dCount = doc.tf.get(term) || 0;
    if (!dCount) continue;
    const idf = Math.log(1 + index.N / (1 + (index.df.get(term) || 0)));
    score += (qCount * idf) * (dCount * idf);
  }
  // small phrase/overlap boost
  const overlap = queryTokens.filter((t) => doc.tf.has(t)).length;
  score += overlap * 0.15;
  return score;
}

export function retrieve(query: string, index: ChunkIndex, topK = 6): ScoredChunk[] {
  const qTokens = tokenize(query);
  if (qTokens.length === 0) return index.docs.slice(0, topK).map((d) => ({ chunk: d.chunk, score: 0 }));
  const qTf = termFreq(qTokens);
  const scored = index.docs.map((d) => ({ chunk: d.chunk, score: scoreDoc(qTf, qTokens, d, index) }));
  scored.sort((a, b) => b.score - a.score);
  const filtered = scored.filter((s) => s.score > 0);
  return (filtered.length ? filtered : scored).slice(0, topK);
}

export function retrieveForTopics(topics: string[], index: ChunkIndex, perTopic = 2): ScoredChunk[] {
  const seen = new Set<string>();
  const out: ScoredChunk[] = [];
  for (const t of topics) {
    for (const s of retrieve(t, index, perTopic)) {
      if (seen.has(s.chunk.id)) continue;
      seen.add(s.chunk.id);
      out.push(s);
    }
  }
  return out;
}

export function topKeywords(text: string, limit = 20): string[] {
  const tokens = tokenize(text);
  const tf = termFreq(tokens);
  return [...tf.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([k]) => k);
}

export function splitSentences(text: string): string[] {
  return text
    .replace(/\n+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-Z0-9])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 25 && s.length < 400);
}

export function extractKeyPoints(text: string, max = 8): string[] {
  const sentences = splitSentences(text);
  // score sentences by keyword density
  const keywords = new Set(topKeywords(text, 25));
  const scored = sentences.map((s) => {
    const toks = tokenize(s);
    const hit = toks.filter((t) => keywords.has(t)).length;
    const bonus = /\b(is defined as|refers to|is a|are|consists of|used to|provides|enables|ensures|means|called|known as|important|advantage|disadvantage|step|process)\b/i.test(s) ? 2 : 0;
    return { s, score: hit + bonus };
  });
  scored.sort((a, b) => b.score - a.score);
  const picked: string[] = [];
  const seen = new Set<string>();
  for (const { s } of scored) {
    const key = s.toLowerCase().slice(0, 40);
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(s);
    if (picked.length >= max) break;
  }
  // fallback
  if (picked.length === 0) {
    return text.split(/\n/).map((l) => l.trim()).filter((l) => l.length > 30).slice(0, max);
  }
  return picked;
}

export function pickDefinition(text: string): { term: string; definition: string } | null {
  const m = text.match(/\b([A-Z][A-Za-z0-9\- ]{2,40})\s+(?:is defined as|is|refers to|means)\s+([^.!?]{20,220}[.!?])/);
  if (m) return { term: m[1].trim(), definition: m[0].trim() };
  return null;
}
