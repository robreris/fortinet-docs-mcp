-- Basic content + chunk store
CREATE TABLE IF NOT EXISTS pages (
  id INTEGER PRIMARY KEY,
  url TEXT UNIQUE,
  title TEXT,
  last_modified TEXT,
  crawled_at TEXT
);

CREATE TABLE IF NOT EXISTS chunks (
  id INTEGER PRIMARY KEY,
  page_id INTEGER NOT NULL,
  heading TEXT,
  anchor TEXT,
  text TEXT NOT NULL,
  version_tag TEXT,           -- e.g. "fg-azure-7.6.0" or "fortios-cli-7.6.4"
  FOREIGN KEY(page_id) REFERENCES pages(id)
);

-- Optional semantic search
CREATE TABLE IF NOT EXISTS embeddings (
  chunk_id INTEGER PRIMARY KEY,
  vector BLOB NOT NULL,
  FOREIGN KEY(chunk_id) REFERENCES chunks(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_chunks_version ON chunks(version_tag);
CREATE INDEX IF NOT EXISTS idx_chunks_heading ON chunks(heading);
