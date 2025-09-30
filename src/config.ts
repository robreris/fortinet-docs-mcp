export const ROOTS = {
  azureEntry: "https://docs.fortinet.com/document/fortigate-public-cloud/7.6.0/azure-administration-guide/128029/about-fortigate-vm-for-azure",
  azureBase:  "https://docs.fortinet.com/document/fortigate-public-cloud/7.6.0/azure-administration-guide/",
  cliEntry:   "https://docs.fortinet.com/document/fortigate/7.6.4/cli-reference/84566/fortios-cli-reference",
  cliBase:    "https://docs.fortinet.com/document/fortigate/7.6.4/"
};

export const VERSION_TAGS = {
  azure: "fg-azure-7.6.0",
  cli:   "fortios-cli-7.6.4"
};

export const CRAWL = {
  maxPages: 400,
  concurrency: 4,
  userAgent: "fortinet-mcp-crawler/0.1 (+https://example.local)"
};

export const DB_PATH = process.env.DB_PATH || "fortinet.db";
export const ENABLE_EMBEDDINGS = Boolean(process.env.OPENAI_API_KEY);
export const EMBEDDING_MODEL = process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small";
