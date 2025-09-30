import { StdioServer } from "@modelcontextprotocol/sdk/server/index.js";
import type { Tool, Resource } from "@modelcontextprotocol/sdk/types.js";
import { Store } from "./store.js";
import { RAG } from "./rag.js";

const store = new Store();
const rag = new RAG(store);

const searchDocs: Tool = {
  name: "search_docs",
  description: "Hybrid (keyword-first) search across FortiGate Azure 7.6.0 + FortiOS CLI 7.6.4 docs",
  input_schema: {
    type: "object",
    properties: {
      query: { type: "string" },
      version: { type: "string", description: "Optional version tag filter: fg-azure-7.6.0 | fortios-cli-7.6.4" },
      top_k: { type: "number", default: 8 }
    },
    required: ["query"]
  },
  handler: async (input) => {
    const { query, version, top_k=8 } = input as any;
    const rows = await rag.retrieve(query, version, top_k);
    return { content: rows.map(r => ({ url: r.url, heading: r.heading, preview: r.text.slice(0, 220) })) };
  }
};

const getPage: Tool = {
  name: "get_page",
  description: "Return all chunks for a specific page URL (optionally filter by heading)",
  input_schema: {
    type: "object",
    properties: { url: { type: "string" }, heading: { type: "string" } },
    required: ["url"]
  },
  handler: async (input) => {
    const { url, heading } = input as any;
    const rows = store.getChunksByUrl(url).filter((r: any) => !heading || r.heading === heading);
    return { content: rows.map((r: any) => ({ url, heading: r.heading, text: r.text })) };
  }
};

const askDocs: Tool = {
  name: "ask_docs",
  description: "RAG helper. Retrieve top sections + return a context bundle and citations for the client to synthesize an answer.",
  input_schema: {
    type: "object",
    properties: {
      question: { type: "string" },
      version: { type: "string", description: "fg-azure-7.6.0 | fortios-cli-7.6.4 | omit for both" }
    },
    required: ["question"]
  },
  handler: async (input) => {
    const { question, version } = input as any;
    const { context, citations, guidance } = await rag.answer(question, version);
    return { content: { context, citations, guidance } };
  }
};

const fortiSearchResource: Resource = {
  uri: "forti://search",
  name: "Fortinet docs search (tip)",
  description: "Use the tools: search_docs, get_page, ask_docs",
  mimeType: "application/json",
  read: async () => ({ text: JSON.stringify({ tools: ["search_docs", "get_page", "ask_docs"] }) })
};

async function main() {
  const server = new StdioServer({
    name: "fortinet-docs-mcp",
    version: "0.1.0",
    resources: [fortiSearchResource],
    tools: [searchDocs, getPage, askDocs],
    prompts: []
  });
  await server.connect();
}

main().catch(err => { console.error(err); process.exit(1); });
