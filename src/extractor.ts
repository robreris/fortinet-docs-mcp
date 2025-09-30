import * as cheerio from "cheerio";

const MAX_SECTION_CHARS = 24000; // ~6k tokens to stay within the 8k context window

function chunkText(text: string): string[] {
  if (text.length <= MAX_SECTION_CHARS) return [text.trim()];

  const chunks: string[] = [];
  const paragraphs = text.split(/\n{2,}/);
  let buffer = "";

  const pushBuffer = () => {
    const trimmed = buffer.trim();
    if (trimmed) chunks.push(trimmed);
    buffer = "";
  };

  for (const rawPara of paragraphs) {
    const para = rawPara.trim();
    if (!para) continue;
    const candidate = buffer ? `${buffer}\n\n${para}` : para;
    if (candidate.length <= MAX_SECTION_CHARS) {
      buffer = candidate;
      continue;
    }

    pushBuffer();
    if (para.length <= MAX_SECTION_CHARS) {
      buffer = para;
      continue;
    }

    for (let i = 0; i < para.length; i += MAX_SECTION_CHARS) {
      chunks.push(para.slice(i, i + MAX_SECTION_CHARS).trim());
    }
  }

  pushBuffer();
  return chunks.length ? chunks : [text.slice(0, MAX_SECTION_CHARS).trim()];
}

export function extract(url: string, html: string) {
  const $ = cheerio.load(html);
  const title = $("title").first().text().trim();

  // Most Fortinet doc pages use h1/h2/h3; we’ll chunk by top-level h2 sections, with fallback
  const sections: { heading: string; anchor?: string; text: string }[] = [];
  let current: { heading: string; anchor?: string; text: string } | null = null;

  function flushCurrent() {
    if (!current) return;
    const baseHeading = current.heading;
    const baseAnchor = current.anchor;
    const text = current.text.trim();
    current = null;
    if (!text) return;

    const parts = chunkText(text);
    parts.forEach((part, idx) => {
      sections.push({
        heading: parts.length > 1 ? `${baseHeading} (part ${idx + 1})` : baseHeading,
        anchor: idx === 0 ? baseAnchor : undefined,
        text: part,
      });
    });
  }

  function pushCurrent() { flushCurrent(); }

  $("h1, h2, h3, p, li, pre").each((_, el) => {
    const tag = el.tagName?.toLowerCase() || "";
    if (tag === "h1" || tag === "h2") {
      pushCurrent();
      const heading = $(el).text().trim();
      const anchor = $(el).attr("id") || undefined;
      current = { heading, anchor, text: "" };
    } else {
      const text = $(el).text();
      if (!current) current = { heading: "Intro", text: "" };
      current.text += "\n" + text;
    }
  });
  pushCurrent();

  return { title, sections };
}
