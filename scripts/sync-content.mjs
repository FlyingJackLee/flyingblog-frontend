import { mkdir, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

const API_BASE = process.env.WAGTAIL_API_BASE_URL || "http://localhost:8000/api/cms/v2";
const OUT_DIR = path.resolve("src/content");
const PAGE_LIMIT = 20;

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(
      `Failed to fetch ${url}: ${response.status} ${response.statusText}${detail ? `\n${detail}` : ""}`,
    );
  }
  return response.json();
}

async function fetchAllPages(type) {
  const items = [];
  let offset = 0;
  let totalCount = Infinity;

  while (items.length < totalCount) {
    const data = await fetchJson(
      `${API_BASE}/pages/?type=${encodeURIComponent(type)}&fields=*&limit=${PAGE_LIMIT}&offset=${offset}`,
    );
    items.push(...data.items);
    totalCount = data.meta?.total_count ?? items.length;
    offset += PAGE_LIMIT;

    if (!data.items.length) {
      break;
    }
  }

  return items;
}

function yamlString(value = "") {
  return JSON.stringify(String(value));
}

function frontmatter(page, kind) {
  const category = page.category_payload
    ? `\ncategory:\n  name: ${yamlString(page.category_payload.name || "")}\n  slug: ${yamlString(page.category_payload.slug || "")}`
    : "";
  const authors = Array.isArray(page.author_names)
    ? page.author_names.filter(Boolean)
    : [];

  return `---
title: ${yamlString(page.title)}
slug: ${yamlString(page.meta.slug)}
summary: ${yamlString(page.summary || "")}
kind: ${yamlString(kind)}
authors: [${authors.map(yamlString).join(", ")}]
publishedAt: ${yamlString(page.first_published_at || page.meta?.first_published_at || "")}
updatedAt: ${yamlString(page.last_published_at || "")}
reportDate: ${yamlString(page.report_date || "")}
seoDescription: ${yamlString(page.seo_description || "")}${category}
---
`;
}

function transformMdx(source = "") {
  let usesMermaid = false;
  const body = source.replace(/```mermaid\s*([\s\S]*?)```/g, (_, chart) => {
    usesMermaid = true;
    return `<Mermaid chart={${JSON.stringify(chart.trim())}} />`;
  });

  if (!usesMermaid) {
    return body;
  }

  return `import Mermaid from "../../components/Mermaid.astro";\n\n${body}`;
}

async function syncType(type, kind, collectionName) {
  const target = path.join(OUT_DIR, collectionName);
  await mkdir(target, { recursive: true });

  const items = (await fetchAllPages(type)).sort(
    (a, b) =>
      Date.parse(b.first_published_at || b.meta?.first_published_at || "") -
      Date.parse(a.first_published_at || a.meta?.first_published_at || ""),
  );

  const filenames = new Set(items.map((page) => `${page.meta.slug}.mdx`));

  await Promise.all(
    items.map((page) => {
      const body = `${frontmatter(page, kind)}\n${transformMdx(page.body_mdx)}\n`;
      return writeFile(path.join(target, `${page.meta.slug}.mdx`), body, "utf8");
    }),
  );

  const existingEntries = await readdir(target, { withFileTypes: true });
  await Promise.all(
    existingEntries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".mdx") && !filenames.has(entry.name))
      .map((entry) => unlink(path.join(target, entry.name))),
  );

  console.log(`Synced ${items.length} ${collectionName} entries`);
}

async function main() {
  await syncType("blog.BlogPostPage", "post", "posts");
  await syncType("blog.DailyReportPage", "daily", "daily");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
