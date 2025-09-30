import Database from "better-sqlite3";
import { Buffer } from "node:buffer";
import { DB_PATH } from "./config.js";

export type Page = { id?: number; url: string; title?: string; last_modified?: string; crawled_at?: string };
export type Chunk = { id?: number; page_id: number; heading?: string; anchor?: string; text: string; version_tag: string };

export class Store {
  db = new Database(DB_PATH);
  upsertPage = this.db.prepare(`INSERT INTO pages(url,title,last_modified,crawled_at)
    VALUES(@url,@title,@last_modified,@crawled_at)
    ON CONFLICT(url) DO UPDATE SET
      title=excluded.title,
      last_modified=excluded.last_modified,
      crawled_at=excluded.crawled_at
    RETURNING id`);

  insertChunk = this.db.prepare(`INSERT INTO chunks(page_id,heading,anchor,text,version_tag)
    VALUES(@page_id,@heading,@anchor,@text,@version_tag)`);

  deleteChunksForPage = this.db.prepare(`DELETE FROM chunks WHERE page_id=?`);

  deleteEmbeddingsForPage = this.db.prepare(`DELETE FROM embeddings WHERE chunk_id IN (SELECT id FROM chunks WHERE page_id=?)`);

  insertEmbedding = this.db.prepare(`INSERT OR REPLACE INTO embeddings(chunk_id, vector) VALUES(?, ?)`);

  getChunksByQuery(q: string, versionTag?: string, limit=20) {
    const like = `%${q}%`;
    if (versionTag) {
      return this.db.prepare(`SELECT chunks.*, pages.url FROM chunks
        JOIN pages ON pages.id=chunks.page_id
        WHERE chunks.text LIKE ? AND chunks.version_tag=?
        ORDER BY pages.url, chunks.id
        LIMIT ?`).all(like, versionTag, limit);
    }
    return this.db.prepare(`SELECT chunks.*, pages.url FROM chunks
      JOIN pages ON pages.id=chunks.page_id
      WHERE chunks.text LIKE ?
      ORDER BY pages.url, chunks.id
      LIMIT ?`).all(like, limit);
  }

  getChunksByUrl(url: string) {
    return this.db.prepare(`SELECT chunks.*, pages.url FROM chunks JOIN pages ON pages.id=chunks.page_id WHERE pages.url=? ORDER BY id`).all(url);
  }

  resetChunksForPage(pageId: number) {
    this.deleteEmbeddingsForPage.run(pageId);
    this.deleteChunksForPage.run(pageId);
  }

  chunksMissingEmbeddings(limit=100): { id: number; text: string }[] {
    return this.db.prepare(`SELECT chunks.id, chunks.text FROM chunks
      LEFT JOIN embeddings ON embeddings.chunk_id = chunks.id
      WHERE embeddings.chunk_id IS NULL
      LIMIT ?`).all(limit);
  }

  hasEmbeddings(versionTag?: string): boolean {
    if (versionTag) {
      return Boolean(this.db.prepare(`SELECT 1 FROM chunks
        JOIN embeddings ON embeddings.chunk_id = chunks.id
        WHERE chunks.version_tag=?
        LIMIT 1`).get(versionTag));
    }
    return Boolean(this.db.prepare(`SELECT 1 FROM embeddings LIMIT 1`).get());
  }

  vectorSearch(queryVector: Float32Array, versionTag?: string, limit=8): { id: number; url: string; heading?: string; text: string; score: number }[] {
    const rows = versionTag ? this.db.prepare(`SELECT chunks.*, pages.url, embeddings.vector FROM chunks
        JOIN pages ON pages.id = chunks.page_id
        JOIN embeddings ON embeddings.chunk_id = chunks.id
        WHERE chunks.version_tag=?`).all(versionTag)
      : this.db.prepare(`SELECT chunks.*, pages.url, embeddings.vector FROM chunks
        JOIN pages ON pages.id = chunks.page_id
        JOIN embeddings ON embeddings.chunk_id = chunks.id`).all();

    const normA = Math.sqrt(queryVector.reduce((acc, v) => acc + v * v, 0));
    if (!normA) return [];

    const scored = [] as { id: number; url: string; heading?: string; text: string; score: number }[];
    for (const row of rows) {
      const buf: Buffer = row.vector;
      const view = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
      const len = Math.min(queryVector.length, view.length);
      let dot = 0;
      let normB = 0;
      for (let i = 0; i < len; i++) {
        const b = view[i];
        dot += queryVector[i] * b;
        normB += b * b;
      }
      if (!normB) continue;
      const score = dot / (normA * Math.sqrt(normB));
      scored.push({ id: row.id as number, url: row.url as string, heading: row.heading as string | undefined, text: row.text as string, score });
    }

    return scored.sort((a, b) => b.score - a.score).slice(0, limit);
  }
}
