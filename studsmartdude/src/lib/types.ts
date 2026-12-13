export type DocStatus = "uploading" | "processing" | "ready" | "error";

export interface DocumentSection {
  id: string;
  title: string;
  content: string;
  page?: number;
  index: number;
}

export interface DocumentChunk {
  id: string;
  documentId: string;
  sectionTitle: string;
  content: string;
  page?: number;
  index: number;
  tokens: number;
}

export interface DocumentRecord {
  id: string;
  name: string;
  originalName: string;
  subject: string;
  fileType: "pdf" | "docx" | "pptx" | "txt";
  size: number;
  uploadedAt: string;
  status: DocStatus;
  error?: string;
  pageCount?: number;
  wordCount: number;
  sections: DocumentSection[];
  chunks: DocumentChunk[];
  text: string;
  progress: number;
  progressStep: string;
  // generated artifacts (ids / summaries)
  questionSetIds: string[];
  quizIds: string[];
  podcastIds: string[];
  visualIds: string[];
  flashcardIds: string[];
}

export type QuestionMark = 2 | 5 | 10;
export type QuestionKind =
  | "short"
  | "long"
  | "definition"
  | "comparison"
  | "diagram"
  | "numerical"
  | "mcq"
  | "true_false"
  | "fill_blank";

export interface GeneratedQuestion {
  id: string;
  question: string;
  marks: QuestionMark;
  kind: QuestionKind;
  module?: string;
  topic: string;
  importance: "high" | "medium" | "revision";
  answer?: GeneratedAnswer;
  sourceRef?: string;
}

export interface QuestionSet {
  id: string;
  documentId: string;
  subject: string;
  subjectCode?: string;
  semester?: string;
  module?: string;
  createdAt: string;
  questions: GeneratedQuestion[];
  mode: "vtu-prediction";
}

export interface GeneratedAnswer {
  question: string;
  introduction: string;
  explanation: string;
  points: string[];
  steps?: string[];
  example?: string;
  diagram?: string;
  advantages?: string[];
  disadvantages?: string[];
  conclusion: string;
  keywords: string[];
  examTip?: string;
  sourceRefs: string[];
  length: "quick" | "2m" | "5m" | "10m" | "detailed";
  grounded: boolean;
}

export type QuizFormat = "mcq" | "true_false" | "fill_blank" | "match" | "concept";

export interface QuizOption {
  id: string;
  text: string;
}

export interface QuizQuestion {
  id: string;
  index: number;
  format: QuizFormat;
  question: string;
  options: QuizOption[]; // for mcq/tf/concept/match-as-mcq
  correctOptionId: string;
  explanation: string;
  topic: string;
  difficulty: "easy" | "medium" | "hard";
  sourceRef?: string;
}

export interface QuizSet {
  id: string;
  documentId: string;
  documentName: string;
  createdAt: string;
  questions: QuizQuestion[]; // exactly 15
}

export interface QuizAttempt {
  id: string;
  quizId: string;
  documentId: string;
  createdAt: string;
  answers: Record<string, string>; // questionId -> optionId
  score: number;
  total: number;
  completedAt?: string;
  timeTakenSeconds?: number;
}

export interface PodcastSegment {
  id: string;
  title: string;
  speaker: "A" | "B" | "Tutor";
  text: string;
  chapter: string;
}

export interface PodcastEpisode {
  id: string;
  documentId: string;
  documentName: string;
  createdAt: string;
  mode: "solo" | "two-person";
  title: string;
  segments: PodcastSegment[];
  transcript: string;
  durationEstimateMinutes: number;
}

export interface VisualNoteSection {
  id: string;
  title: string;
  color: "purple" | "blue" | "green" | "orange" | "pink" | "yellow" | "red";
  icon: string;
  points: string[];
  examTip?: string;
}

export interface VisualPack {
  id: string;
  documentId: string;
  documentName: string;
  createdAt: string;
  topic: string;
  sections: VisualNoteSection[];
  mindMap: MindMapNode;
  flowchart: FlowStep[];
  comparison?: { title: string; left: string; right: string; rows: { aspect: string; left: string; right: string }[] };
  formulas: { term: string; value: string; note?: string }[];
  quickSummary: string[];
}

export interface MindMapNode {
  label: string;
  color?: string;
  children?: MindMapNode[];
}

export interface FlowStep {
  id: string;
  label: string;
  detail?: string;
}

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  topic: string;
  sourceRef?: string;
}

export interface FlashcardSet {
  id: string;
  documentId: string;
  documentName: string;
  createdAt: string;
  cards: Flashcard[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  sourceRefs?: string[];
}

export interface ChatThread {
  id: string;
  documentId: string;
  messages: ChatMessage[];
  updatedAt: string;
}

export interface StudyProgress {
  xp: number;
  streakDays: number;
  lastStudyDate?: string;
  documentsStudied: number;
  quizzesTaken: number;
  questionsGenerated: number;
  answersGenerated: number;
  totalStudyMinutes: number;
  topicScores: Record<string, { correct: number; total: number }>;
  completedTasks: string[];
}

export interface AppSettings {
  theme: "dark" | "light";
  fontSize: "small" | "medium" | "large" | "xlarge";
  dyslexiaFont: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  focusDefaultMinutes: 25;
  animationIntensity: "full" | "low" | "off";
}
