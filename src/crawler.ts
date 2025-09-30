import { request } from "undici";
import pLimit from "p-limit";
import { ROOTS, CRAWL } from "./config.js";
import { Store } from "./store.js";
import { extract } from "./extractor.js";

const store = new Store();
const visited = new Set<string>();
const queue: string[] = [ROOTS.azureEntry, ROOTS.cliEntry];
const limit = pLimit(CRAWL.concurrency);

function inScope(href: string) {
  return (
    href.startsWith(ROOTS.azureBase) ||
    href.startsWith(ROOTS.cliBase)
  );
}

async function fetchPage(url: string) {
  const res = await request(url, { headers: { "user-agent": CRAWL.userAgent } });
  const html = await res.body.text();
  const lastMod = res.headers["last-modified"] as string | undefined;
  return { html, lastMod };
}

async function crawlOne(url: string) {
  if (visited.has(url) || visited.size >= CRAWL.maxPages) return;
  visited.add(url);
  try {
    const { html, lastMod } = await fetchPage(url);
    const { title, sections } = extract(url, html);
    const pageRow = store.upsertPage.get({ url, title, last_modified: lastMod, crawled_at: new Date().toISOString() }) as { id: number } | undefined;
    if (!pageRow?.id) throw new Error(`Failed to upsert page for ${url}`);
    const pageId = pageRow.id;

    // Replace existing chunks for idempotence (and drop stale embeddings)
    store.resetChunksForPage(pageId);

    const version_tag = url.includes("fortigate-public-cloud/7.6.0") ? "fg-azure-7.6.0" : "fortios-cli-7.6.4";
    for (const s of sections) {
      store.insertChunk.run({ page_id: pageId, heading: s.heading, anchor: s.anchor, text: s.text, version_tag });
    }

    // discover links
    const links = Array.from(html.matchAll(/href=\"([^\"]+)\"/g)).map(m => m[1]);
    for (const href of links) {
      if (!href || href.startsWith("#") || href.startsWith("javascript:")) continue;
      let absolute: string;
      try {
        absolute = new URL(href, url).toString();
      } catch {
        continue;
      }
      if (!absolute.startsWith("http")) continue;
      if (inScope(absolute)) queue.push(absolute);
    }
  } catch (e) {
    console.error("crawl error", url, e);
  }
}

(async () => {
  const tasks = [] as Promise<void>[];
  while (queue.length) {
    const next = queue.shift()!;
    tasks.push(limit(() => crawlOne(next)));
    if (tasks.length % 20 === 0) await Promise.all(tasks.splice(0));
  }
  await Promise.all(tasks);
  console.log("Crawl done. Pages:", visited.size);
})();
