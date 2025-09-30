import { Store } from "./store.js";
import { ENABLE_EMBEDDINGS } from "./config.js";
import { embedText } from "./embeddings.js";

export type Retrieved = { url: string; heading?: string; text: string };

export class RAG {
  constructor(private store = new Store()) {}

  async retrieve(query: string, versionFilter?: string, k=6): Promise<Retrieved[]> {
    const keywordRows = this.store.getChunksByQuery(query, versionFilter, Math.max(k, 12));
    const combined = new Map<number, { url: string; heading?: string; text: string; score: number }>();

    keywordRows.forEach((r: any, idx: number) => {
      const score = 1 - idx / Math.max(keywordRows.length, 1);
      combined.set(r.id as number, { url: r.url as string, heading: r.heading as (string | undefined), text: r.text as string, score });
    });

    if (ENABLE_EMBEDDINGS && this.store.hasEmbeddings(versionFilter)) {
      try {
        const queryVector = await embedText(query);
        const vecResults = this.store.vectorSearch(queryVector, versionFilter, Math.max(k, 12));
        for (const hit of vecResults) {
          const existing = combined.get(hit.id);
          const score = (existing?.score ?? 0) + Math.max(hit.score, 0);
          combined.set(hit.id, { url: hit.url, heading: hit.heading, text: hit.text, score });
        }
      } catch (err) {
        console.warn("Semantic search unavailable:", err);
      }
    }

    return Array.from(combined.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, k)
      .map(({ url, heading, text }) => ({ url, heading, text }));
  }

  // For now the "generate" step is a simple summarizer/concatenator
  // Your LLM client (e.g., Codex) will usually do the final synthesis. We return
  // the retrieved context + citations so the client can compose a grounded answer.
  async answer(query: string, versionFilter?: string) {
    const hits = await this.retrieve(query, versionFilter, 8);
    const citations = hits.map(h => ({ url: h.url, heading: h.heading?.slice(0,120) }));
    const context = hits.map(h => `[#] ${h.heading || "Section"} — ${h.url}\n${h.text.slice(0, 1200)}`).join("\n\n");
    const guidance = `\n\nUse the CONTEXT sections above to answer: "${query}". Always include citations with exact URLs and headings.`;
    return { context, citations, guidance };
  }
}
