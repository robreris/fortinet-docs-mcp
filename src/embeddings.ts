import { Buffer } from "node:buffer";
import { ENABLE_EMBEDDINGS, EMBEDDING_MODEL } from "./config.js";

const OPENAI_EMBED_URL = "https://api.openai.com/v1/embeddings";

export async function embedText(text: string): Promise<Float32Array> {
  if (!ENABLE_EMBEDDINGS) throw new Error("Semantic embeddings disabled: set OPENAI_API_KEY");
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY environment variable is required for embeddings");

  const payload = {
    input: text,
    model: EMBEDDING_MODEL,
  };

  const res = await fetch(OPENAI_EMBED_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`OpenAI embeddings API error ${res.status}: ${detail}`);
  }

  const data = await res.json();
  const values = data?.data?.[0]?.embedding;
  if (!Array.isArray(values)) {
    throw new Error("Unexpected embedding response shape");
  }

  return Float32Array.from(values as number[]);
}

export function embeddingToBuffer(vec: Float32Array): Buffer {
  return Buffer.from(vec.buffer.slice(vec.byteOffset, vec.byteOffset + vec.byteLength));
}
