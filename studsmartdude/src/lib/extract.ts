import { DocumentSection } from "./types";

export interface ExtractionResult {
  text: string;
  sections: DocumentSection[];
  pageCount?: number;
  wordCount: number;
}

function cleanText(input: string): string {
  return input
    .replace(/\r/g, "")
    .replace(/\t/g, " ")
    .replace(/\u00A0/g, " ")
    .replace(/[ ]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function splitIntoSections(text: string, pageCount?: number): DocumentSection[] {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const sections: DocumentSection[] = [];
  let currentTitle = "Introduction";
  let current: string[] = [];
  let index = 0;

  const isHeading = (line: string) => {
    if (line.length < 3 || line.length > 120) return false;
    if (/^(module|unit|chapter|section|topic)\b/i.test(line)) return true;
    if (/^\d+(\.\d+)*[\).\s]+[A-Z]/.test(line) && line.length < 100) return true;
    if (/^[A-Z][A-Z0-9\s\-:]{4,}$/.test(line) && /[A-Z]/.test(line)) return true;
    return false;
  };

  const flush = () => {
    const content = cleanText(current.join("\n"));
    if (content.length < 20) return;
    sections.push({
      id: `sec_${index + 1}`,
      title: currentTitle.slice(0, 120),
      content,
      index,
      page: pageCount ? Math.min(pageCount, Math.floor((index / Math.max(1, sections.length + 1)) * pageCount) + 1) : undefined,
    });
    index++;
  };

  for (const line of lines) {
    if (isHeading(line) && current.length > 2) {
      flush();
      currentTitle = line.replace(/^[#\-\*\s]+/, "").trim();
      current = [];
    } else {
      current.push(line);
    }
  }
  flush();

  if (sections.length === 0) {
    // Fallback: chunk by paragraphs
    const paras = text.split(/\n\n+/).map((p) => p.trim()).filter((p) => p.length > 30);
    let buf: string[] = [];
    let chars = 0;
    let i = 0;
    for (const p of paras) {
      buf.push(p);
      chars += p.length;
      if (chars > 1200) {
        sections.push({ id: `sec_${i + 1}`, title: `Section ${i + 1}`, content: buf.join("\n\n"), index: i });
        i++;
        buf = [];
        chars = 0;
      }
    }
    if (buf.length) sections.push({ id: `sec_${i + 1}`, title: `Section ${i + 1}`, content: buf.join("\n\n"), index: i });
  }

  // assign approximate pages
  if (pageCount && sections.length > 0) {
    sections.forEach((s, i) => {
      s.page = Math.max(1, Math.ceil(((i + 1) / sections.length) * pageCount));
    });
  }

  return sections;
}

export async function extractDocument(buffer: Buffer, fileType: "pdf" | "docx" | "pptx" | "txt", fileName: string): Promise<ExtractionResult> {
  let text = "";
  let pageCount: number | undefined;

  if (fileType === "txt") {
    text = buffer.toString("utf-8");
  } else if (fileType === "pdf") {
    const pdfParse = (await import("pdf-parse")).default as any;
    const data = await pdfParse(buffer);
    text = data.text || "";
    pageCount = data.numpages || undefined;
  } else if (fileType === "docx") {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ buffer });
    text = result.value || "";
    // rough page estimate
    pageCount = Math.max(1, Math.ceil(text.length / 2500));
  } else if (fileType === "pptx") {
    const JSZip = (await import("jszip")).default;
    const zip = await JSZip.loadAsync(buffer);
    const slideFiles = Object.keys(zip.files)
      .filter((k) => k.startsWith("ppt/slides/slide") && k.endsWith(".xml"))
      .sort((a, b) => {
        const na = parseInt(a.match(/slide(\d+)/)?.[1] || "0", 10);
        const nb = parseInt(b.match(/slide(\d+)/)?.[1] || "0", 10);
        return na - nb;
      });
    pageCount = slideFiles.length || undefined;
    const parts: string[] = [];
    for (const sf of slideFiles) {
      const xml = await zip.files[sf].async("string");
      // extract text from <a:t>...</a:t>
      const matches = [...xml.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((m) => m[1]);
      // also notes
      const slideNum = sf.match(/slide(\d+)/)?.[1];
      let noteText = "";
      if (slideNum) {
        const noteFile = `ppt/notesSlides/notesSlide${slideNum}.xml`;
        if (zip.files[noteFile]) {
          const nxml = await zip.files[noteFile].async("string");
          noteText = [...nxml.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((m) => m[1]).join(" ");
        }
      }
      const slideText = matches.join(" ").replace(/\s+/g, " ").trim();
      if (slideText) {
        parts.push(`Slide ${slideNum || parts.length + 1}: ${slideText}`);
        if (noteText.trim()) parts.push(`Notes: ${noteText.replace(/\s+/g, " ").trim()}`);
      }
    }
    text = parts.join("\n\n");
  } else {
    throw new Error(`Unsupported file type: ${fileType}`);
  }

  text = cleanText(text);
  if (!text || text.length < 20) {
    throw new Error("Could not extract readable text from this file. It may be scanned/image-only or corrupted. Try uploading a text-based PDF/DOCX/PPTX/TXT.");
  }

  // remove common PPT artifacts
  text = text.replace(/Click to edit Master title style/gi, "").replace(/Click to edit Master text styles/gi, "");
  text = cleanText(text);

  const sections = splitIntoSections(text, pageCount);
  const wordCount = text.split(/\s+/).filter(Boolean).length;

  return { text, sections, pageCount, wordCount };
}

export function chunkDocument(documentId: string, sections: DocumentSection[]): { id: string; documentId: string; sectionTitle: string; content: string; page?: number; index: number; tokens: number }[] {
  const chunks: { id: string; documentId: string; sectionTitle: string; content: string; page?: number; index: number; tokens: number }[] = [];
  let idx = 0;
  for (const section of sections) {
    const paras = section.content.split(/\n\n+/).map((p) => p.trim()).filter(Boolean);
    let buf: string[] = [];
    let size = 0;
    const flush = () => {
      const content = buf.join("\n\n").trim();
      if (content.length < 40) return;
      chunks.push({
        id: `${documentId}_chk_${idx + 1}`,
        documentId,
        sectionTitle: section.title,
        content,
        page: section.page,
        index: idx,
        tokens: Math.ceil(content.length / 4),
      });
      idx++;
    };
    for (const p of paras) {
      buf.push(p);
      size += p.length;
      if (size >= 1200) { flush(); buf = []; size = 0; }
    }
    if (buf.length) { flush(); }
    if (paras.length === 0 && section.content.length > 40) {
      // fallback split by size
      for (let i = 0; i < section.content.length; i += 1200) {
        const content = section.content.slice(i, i + 1200).trim();
        if (content.length < 40) continue;
        chunks.push({ id: `${documentId}_chk_${idx + 1}`, documentId, sectionTitle: section.title, content, page: section.page, index: idx, tokens: Math.ceil(content.length / 4) });
        idx++;
      }
    }
  }
  // if no sections produced chunks, chunk whole thing
  if (chunks.length === 0 && sections.length === 0) return [];
  return chunks;
}
