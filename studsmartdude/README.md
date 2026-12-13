# StudSmartDude

**Learn Smarter. Revise Faster. Score Better.**

StudSmartDude is an AI-powered VTU study platform that turns your uploaded study materials into predicted exam questions, structured answers, interactive quizzes, podcast-style audio notes, and colourful visual learning aids.

> No signup. No login. Open the app and start studying.

## Features

- **Document upload**: PDF, DOCX, PPTX, TXT (multi-file). Text extraction, section detection, chunking.
- **VTU Question Predictor**: AI-generated *practice* questions (2/5/10 marks, short/long, MCQ-style prompts, etc.) with module/subject context.
- **Answer Generator**: Structured, exam-ready answers grounded in your document. Modes: Quick Revision, 2/5/10 marks, Detailed. Extras: simplify, ELI5, examples, flowchart, keywords, revision notes, read aloud.
- **Quiz Arena**: Exactly **15 questions** per generated quiz, sourced from the selected document. Mixed formats, scoring, explanations, topic feedback. Quiz is persisted so refresh doesn't change it.
- **Listen & Learn (Podcast Notes)**: Converts notes into a natural podcast script with Solo Tutor or Two-Person mode, chapter navigation, transcript, and browser TTS playback (with speed/skip controls). Optional server TTS providers.
- **Rainbow Learning Studio**: Colour-coded visual notes, mind maps, flowcharts, comparison tables, flashcards, formula/definition cards. Download/print as PDF.
- **Focus Mode**: Pomodoro timer (15/25/45), distraction-free layout, progress ring.
- **ADHD-friendly**: guided steps, chunked content, progress celebrations, adjustable font size, high-contrast & reduced-motion toggles, dyslexia-friendly font option.
- **Ask Your Document**: chat with your uploaded material (RAG-grounded).
- **Local-first storage**: documents and generated content stored locally in `./data`. Browser localStorage for preferences.

## Tech Stack

- **Frontend**: Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Framer Motion, Lucide icons
- **Backend**: Next.js API routes (Node runtime)
- **Document processing**: `pdf-parse` (PDF), `mammoth` (DOCX), built-in XML parsing for PPTX, plain text
- **AI**: Configurable provider abstraction (`openai` / `gemini` / `ollama` / `heuristic` offline grounded mode). RAG with TF-IDF cosine similarity over document chunks.
- **Audio**: Browser Speech Synthesis (default, no key) + optional OpenAI/ElevenLabs TTS hooks
- **Storage**: Local JSON file store (`./data`) + browser localStorage for preferences

## Setup

### 1. Install

```bash
cd studsmartdude
npm install
```

### 2. Configure (optional but recommended)

```bash
cp .env.example .env.local
# Edit .env.local and set AI_PROVIDER + your API key
```

The app works out of the box in `heuristic` mode (no API key). Heuristic mode generates grounded questions/answers/quizzes directly from your document content. For the highest-quality AI phrasing, configure `openai`, `gemini`, or `ollama`.

### 3. Run

```bash
npm run dev
```

Open **http://localhost:3000**.

### Production

```bash
npm run build
npm run start   # serves on http://localhost:3000
```

## Privacy & Data

- Uploaded documents and generated outputs are stored locally in the `./data` folder on the machine running the app.
- No authentication is required. There are no user accounts.
- When an external AI provider is configured, relevant document excerpts are sent to that provider to generate responses. Use `heuristic` mode for fully local processing.
- You can delete any document (and its generated content) from the UI.

## Notes on VTU Predictions

The "Predict My VTU Exam Questions" feature generates **AI-predicted practice questions** based on your uploaded materials and any syllabus/question papers you provide. It does **not** guarantee actual exam questions and does not claim access to official VTU papers.

## Project Structure

```
studsmartdude/
  src/
    app/            # Next.js App Router pages + API routes
    components/     # UI components
    lib/            # extraction, RAG, AI provider, quiz/podcast/visual generators, store
  data/             # local runtime data (gitignored)
```

## License

MIT (for this project scaffold).