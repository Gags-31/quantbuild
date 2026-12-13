import fs from "fs";
import path from "path";
import { DocumentRecord, QuestionSet, QuizSet, QuizAttempt, PodcastEpisode, VisualPack, FlashcardSet, ChatThread, StudyProgress } from "./types";

export interface DbShape {
  documents: DocumentRecord[];
  questionSets: QuestionSet[];
  quizSets: QuizSet[];
  quizAttempts: QuizAttempt[];
  podcasts: PodcastEpisode[];
  visuals: VisualPack[];
  flashcards: FlashcardSet[];
  chats: ChatThread[];
  progress: StudyProgress;
}

const defaultProgress: StudyProgress = {
  xp: 0,
  streakDays: 0,
  documentsStudied: 0,
  quizzesTaken: 0,
  questionsGenerated: 0,
  answersGenerated: 0,
  totalStudyMinutes: 0,
  topicScores: {},
  completedTasks: [],
};

function dataDir(): string {
  const dir = process.env.STUDSMARTDUDE_DATA_DIR
    ? path.resolve(process.env.STUDSMARTDUDE_DATA_DIR)
    : path.join(process.cwd(), "data");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const uploads = path.join(dir, "uploads");
  if (!fs.existsSync(uploads)) fs.mkdirSync(uploads, { recursive: true });
  return dir;
}

function dbPath(): string {
  return path.join(dataDir(), "db.json");
}

function emptyDb(): DbShape {
  return {
    documents: [],
    questionSets: [],
    quizSets: [],
    quizAttempts: [],
    podcasts: [],
    visuals: [],
    flashcards: [],
    chats: [],
    progress: { ...defaultProgress },
  };
}

export function readDb(): DbShape {
  const p = dbPath();
  if (!fs.existsSync(p)) {
    const db = emptyDb();
    fs.writeFileSync(p, JSON.stringify(db, null, 2), "utf-8");
    return db;
  }
  try {
    const raw = fs.readFileSync(p, "utf-8");
    const parsed = JSON.parse(raw) as Partial<DbShape>;
    return { ...emptyDb(), ...parsed, progress: { ...defaultProgress, ...(parsed.progress || {}) } };
  } catch {
    const db = emptyDb();
    fs.writeFileSync(p, JSON.stringify(db, null, 2), "utf-8");
    return db;
  }
}

export function writeDb(db: DbShape): void {
  const p = dbPath();
  const tmp = p + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), "utf-8");
  fs.renameSync(tmp, p);
}

export function updateDb<T>(mutator: (db: DbShape) => T): T {
  const db = readDb();
  const result = mutator(db);
  writeDb(db);
  return result;
}

export function uploadsDir(): string {
  return path.join(dataDir(), "uploads");
}

export function saveUpload(fileName: string, buffer: Buffer): string {
  const safe = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const full = path.join(uploadsDir(), `${Date.now()}_${safe}`);
  fs.writeFileSync(full, buffer);
  return full;
}

export function deleteUpload(filePath: string): void {
  try {
    if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // ignore
  }
}

export function getDocument(db: DbShape, id: string): DocumentRecord | undefined {
  return db.documents.find((d) => d.id === id);
}

export function awardXp(db: DbShape, amount: number, reason?: string): void {
  db.progress.xp += amount;
  // update streak
  const today = new Date().toISOString().slice(0, 10);
  if (db.progress.lastStudyDate !== today) {
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    if (db.progress.lastStudyDate === yesterday) db.progress.streakDays += 1;
    else if (!db.progress.lastStudyDate) db.progress.streakDays = 1;
    else db.progress.streakDays = 1;
    db.progress.lastStudyDate = today;
  }
  if (reason && !db.progress.completedTasks.includes(reason)) {
    // keep task log bounded
    db.progress.completedTasks.push(reason);
    if (db.progress.completedTasks.length > 200) db.progress.completedTasks = db.progress.completedTasks.slice(-200);
  }
}
