import { Store } from "./store.js";
import { ENABLE_EMBEDDINGS } from "./config.js";
import { embedText, embeddingToBuffer } from "./embeddings.js";

const BATCH_SIZE = 32;

(async () => {
  if (!ENABLE_EMBEDDINGS) {
    console.log("Embeddings disabled (OPENAI_API_KEY not set). Skipping index step.");
    return;
  }

  const store = new Store();

  while (true) {
    const todo = store.chunksMissingEmbeddings(BATCH_SIZE);
    if (!todo.length) break;

    for (const { id, text } of todo) {
      try {
        const embedding = await embedText(text);
        store.insertEmbedding.run(id, embeddingToBuffer(embedding));
      } catch (err) {
        console.error("Embedding error", id, err);
        if (err instanceof Error && err.message.includes("API error")) {
          console.error("Stopping indexer due to API failure.");
          return;
        }
      }
    }
  }

  console.log("Embeddings up to date.");
})();
