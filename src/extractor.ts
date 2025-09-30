import * as cheerio from "cheerio";

export function extract(url: string, html: string) {
  const $ = cheerio.load(html);
  const title = $("title").first().text().trim();

  // Most Fortinet doc pages use h1/h2/h3; we’ll chunk by top-level h2 sections, with fallback
  const sections: { heading: string; anchor?: string; text: string }[] = [];
  let current: { heading: string; anchor?: string; text: string } | null = null;

  function pushCurrent() { if (current && current.text.trim()) sections.push(current); }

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
