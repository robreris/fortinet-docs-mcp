# Fortinet Docs MCP Server + Codex CLI Integration

This mini‑project shows a working pattern for an MCP server that wraps:

- **FortiGate Public Cloud 7.6.0 – Azure Administration Guide** (entry: `About FortiGate‑VM for Azure` and *adjacent Azure sections*), and
- **FortiOS 7.6.4 – CLI Reference**

It includes a tiny crawler + indexer, an MCP server exposing `search_docs`, `get_page`, and `ask_docs` (RAG with citations), and a sample OpenAI **Codex CLI** config to attach the MCP server.

> **Citations / Sources (for verification in use):**
>
> - FortiGate Azure Admin Guide 7.6.0 (entry): https://docs.fortinet.com/document/fortigate-public-cloud/7.6.0/azure-administration-guide/128029/about-fortigate-vm-for-azure
> - Azure Admin Guide overview & HA pages: https://docs.fortinet.com/document/fortigate-public-cloud/7.6.0/azure-administration-guide/522708/overview , https://docs.fortinet.com/document/fortigate-public-cloud/7.6.0/azure-administration-guide/983245/ha-for-fortigate-vm-on-azure , https://docs.fortinet.com/document/fortigate-public-cloud/7.6.0/azure-administration-guide/609353/azure-routing-and-network-interfaces
> - FortiOS 7.6.4 CLI Reference: https://docs.fortinet.com/document/fortigate/7.6.4/cli-reference/84566/fortios-cli-reference
> - MCP docs (OpenAI / official): https://modelcontextprotocol.io/docs/sdk , https://openai.github.io/openai-agents-js/guides/mcp , https://openai.github.io/openai-agents-python/mcp , https://platform.openai.com/docs/mcp
> - Codex CLI can connect to MCP servers: https://openai.com/index/introducing-upgrades-to-codex/

---

## Project layout

```
fortinet-mcp/
├─ src/
│  ├─ config.ts
│  ├─ crawler.ts
│  ├─ extractor.ts
│  ├─ indexer.ts
│  ├─ store.ts
│  ├─ rag.ts
│  └─ server.ts
├─ schema.sql
├─ package.json
├─ tsconfig.json
├─ README.md
└─ codex.mcp.example.json
```

---

## Quick start

1) **Prereqs**
- Node 20+
- pnpm or npm installed globally
- (Optional semantic search) set `OPENAI_API_KEY` so the indexer can call the OpenAI embeddings API
- (Optional) set `OPENAI_EMBEDDING_MODEL` to override the default `text-embedding-3-small`

2) **Install**
```bash
pnpm install
# or: npm install
```
> `package.json` already lists every dependency; no manual `pnpm add` steps required.

3) **Create DB**
```bash
sqlite3 fortinet.db < schema.sql
```

4) **Crawl and index**
```bash
pnpm tsx src/crawler.ts
pnpm tsx src/indexer.ts
```
> When `OPENAI_API_KEY` is present the indexer uploads each chunk to the embeddings API (using `OPENAI_EMBEDDING_MODEL` when provided, otherwise `text-embedding-3-small`). Without the key the step is a no-op and search stays keyword-only.

5) **Run MCP server (stdio)**
```bash
pnpm tsx src/server.ts
```

6) **Attach to OpenAI Codex CLI**
- Copy `codex.mcp.example.json` into Codex’s MCP config directory (or merge its block). Launch Codex CLI; the agent will discover `fortinet-docs-mcp` and expose `search_docs`, `get_page`, and `ask_docs`.

Example Codex MCP config block:

```toml
[servers.fortinet-docs-mcp]
enabled = true

[servers.fortinet-docs-mcp.transport]
type = "stdio"
command = "pnpm"
args = ["tsx", "src/server.ts"]
# Add environment variables here if needed, e.g.:
# env = { "OPENAI_API_KEY" = "..." }
```

## MCP Server – Data Flow

```mermaid
flowchart TD
    A[Fortinet Docs<br/>Azure 7.6.0 & FortiOS CLI 7.6.4] --> B[Crawler]
    B --> C[(SQLite: pages & chunks)]
    C --> D[Index Step]
    D --> C
    C --> E[MCP Server<br/>fortinet-docs-mcp]
    E --> F[Codex CLI]

    F -->|tool call / question| E
    E -->|chunks + citations| F
```

## Example queries

- Generate Terraform for FortiGate‑VM (7.6.0) with two NICs in Azure and the FortiOS 7.6.4 CLI to configure WAN/LAN, static routes, and an allow policy. Cite the docs.
- Describe HA options for FortiGate‑VM on Azure and the failover behavior. Cite sections.

---
