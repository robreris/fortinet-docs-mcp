import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { Store } from "./store.js";
import { RAG } from "./rag.js";

const store = new Store();
const rag = new RAG(store);
const server = new McpServer({
  name: "fortinet-docs-mcp",
  version: "0.1.0",
});

server.registerResource(
  "fortinet-docs-tip",
  "forti://search",
  {
    description: "Tip: use search_docs, get_page, ask_docs",
    mimeType: "application/json",
  },
  async (uri) => ({
    contents: [
      {
        uri: uri.toString(),
        mimeType: "application/json",
        text: JSON.stringify({ tools: ["search_docs", "get_page", "ask_docs"] }, null, 2),
      },
    ],
  })
);

server.registerTool(
  "search_docs",
  {
    description: "Hybrid (keyword-first) search across FortiGate Azure 7.6.0 + FortiOS CLI 7.6.4 docs",
    inputSchema: {
      query: z.string().describe("Search keywords"),
      version: z
        .string()
        .describe("Optional version tag filter: fg-azure-7.6.0 | fortios-cli-7.6.4")
        .optional(),
      top_k: z
        .number()
        .int()
        .min(1)
        .max(50)
        .describe("Maximum sections to return (default 8)")
        .optional(),
    },
    outputSchema: {
      results: z.array(
        z.object({
          url: z.string(),
          heading: z.string().optional(),
          preview: z.string(),
        })
      ),
    },
  },
  async ({ query, version, top_k }) => {
    const limit = top_k ?? 8;
    const rows = await rag.retrieve(query, version, limit);
    return {
      content: [
        {
          type: "text",
          text: rows.length
            ? `Found ${rows.length} sections for "${query}".`
            : `No sections found for "${query}".`,
        },
      ],
      structuredContent: {
        results: rows.map((r) => ({
          url: r.url,
          heading: r.heading,
          preview: r.text.slice(0, 220),
        })),
      },
    };
  }
);

server.registerTool(
  "get_page",
  {
    description: "Return all chunks for a specific page URL (optionally filter by heading)",
    inputSchema: {
      url: z.string().url().describe("Exact Fortinet docs URL"),
      heading: z.string().describe("Optional exact heading to filter on").optional(),
    },
    outputSchema: {
      url: z.string(),
      sections: z.array(
        z.object({
          heading: z.string().optional(),
          text: z.string(),
        })
      ),
    },
  },
  async ({ url, heading }) => {
    const rows = store
      .getChunksByUrl(url)
      .filter((r: any) => !heading || r.heading === heading)
      .map((r: any) => ({ heading: r.heading as string | undefined, text: r.text as string }));

    return {
      content: [
        {
          type: "text",
          text: rows.length
            ? `Returned ${rows.length} sections for ${url}.`
            : `No sections stored for ${url}${heading ? ` matching heading "${heading}"` : ""}.`,
        },
      ],
      structuredContent: {
        url,
        sections: rows,
      },
    };
  }
);

server.registerTool(
  "ask_docs",
  {
    description: "RAG helper: retrieve top sections and guidance so the client can synthesize an answer with citations.",
    inputSchema: {
      question: z.string(),
      version: z
        .string()
        .describe("fg-azure-7.6.0 | fortios-cli-7.6.4 | omit for both")
        .optional(),
    },
    outputSchema: {
      context: z.string(),
      citations: z.array(
        z.object({
          url: z.string(),
          heading: z.string().optional(),
        })
      ),
      guidance: z.string(),
    },
  },
  async ({ question, version }) => {
    const { context, citations, guidance } = await rag.answer(question, version);
    return {
      content: [
        {
          type: "text",
          text: `Retrieved ${citations.length} sections for question: "${question}".`,
        },
      ],
      structuredContent: {
        context,
        citations,
        guidance,
      },
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(err => { console.error(err); process.exit(1); });
