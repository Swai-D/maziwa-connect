/** Help articles: Markdown files with a small front-matter block, turned into safe HTML. Raw HTML in the files is escaped.
 *  Pure functions (no file or database access), so they are easy to test. */

export type Article = {
  category: string;
  slug: string;
  title: string;
  summary: string;
  keywords: string[];
  /** Roles that see the article. Empty = everyone. */
  roles: string[];
  order: number;
  body: string;
  /** Language the text is in. English is used when an article has no translation yet. */
  lang: string;
};

/** Split "---\nkey: value\n---\nbody". Null when the block is missing. */
export function parseFrontMatter(raw: string): { meta: Record<string, string>; body: string } | null {
  const m = raw.replace(/\r\n?/g, "\n").match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return null;
  const meta: Record<string, string> = {};
  for (const line of m[1].split("\n")) {
    const i = line.indexOf(":");
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { meta, body: m[2].trim() };
}

const list = (v: string | undefined) => (v ?? "").split(",").map((x) => x.trim()).filter(Boolean);

export function parseArticle(raw: string, category: string, slug: string, lang = "en"): Article | null {
  const p = parseFrontMatter(raw);
  if (!p || !p.meta.title) return null;
  return { category, slug, title: p.meta.title, summary: p.meta.summary ?? "", keywords: list(p.meta.keywords), roles: list(p.meta.roles), order: Number(p.meta.order) || 100, body: p.body, lang };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const slugify = (s: string) => s.toLowerCase().replace(/<[^>]+>/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "section";

/** Where a [text](help:category/slug) link goes; null when that article does not exist (the link is dropped). */
export type LinkTarget = (category: string, slug: string) => string | null;

function inline(text: string, target: LinkTarget): string {
  let h = esc(text);
  h = h.replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
  return h.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, url: string) => {
    const help = url.match(/^help:([a-z0-9-]+)\/([a-z0-9-]+)$/);
    if (help) {
      const to = target(help[1], help[2]);
      return to ? `<a href="${esc(to)}">${label}</a>` : label;
    }
    if (/^https?:\/\/[^\s"<>]+$/.test(url)) return `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    if (/^\/[a-z0-9\-/]*$/i.test(url)) return `<a href="${url}">${label}</a>`;
    return label; // anything else (javascript:, data:, odd characters) is shown as plain text
  });
}

const BULLET = /^\s*([-*]|\d+\.)\s+/;

/** Headings (## and ###), paragraphs, bullet and numbered lists, > tips, | tables |, --- rules. */
export function renderMarkdown(md: string, target: LinkTarget): { html: string; toc: { id: string; title: string }[] } {
  const L = md.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  const toc: { id: string; title: string }[] = [];
  const used = new Set<string>();
  let i = 0;
  while (i < L.length) {
    const l = L[i];
    if (!l.trim()) { i++; continue; }
    const head = l.match(/^(#{2,3})\s+(.+)$/);
    if (head) {
      const title = head[2].trim();
      if (head[1] === "##") {
        let id = slugify(title);
        for (let n = 2; used.has(id); n++) id = `${slugify(title)}-${n}`;
        used.add(id);
        toc.push({ id, title });
        out.push(`<h2 id="${id}">${inline(title, target)}</h2>`);
      } else out.push(`<h3>${inline(title, target)}</h3>`);
      i++;
      continue;
    }
    if (/^---+$/.test(l.trim())) { out.push("<hr>"); i++; continue; }
    if (/^>/.test(l)) {
      const b: string[] = [];
      while (i < L.length && /^>/.test(L[i])) b.push(L[i++].replace(/^>\s?/, ""));
      out.push(`<div class="alert alert-info py-2">${inline(b.join(" "), target)}</div>`);
      continue;
    }
    if (/^\|/.test(l) && /^\|[\s:|-]+\|?\s*$/.test(L[i + 1] ?? "")) {
      const cells = (r: string) => r.trim().replace(/^\||\|$/g, "").split("|").map((x) => x.trim());
      const header = cells(l);
      i += 2;
      const rows: string[][] = [];
      while (i < L.length && /^\|/.test(L[i])) rows.push(cells(L[i++]));
      out.push(`<div class="table-responsive"><table class="table table-sm"><thead><tr>${header.map((x) => `<th>${inline(x, target)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x) => `<td>${inline(x, target)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
      continue;
    }
    if (BULLET.test(l)) {
      const ordered = /^\s*\d+\./.test(l);
      const items: string[] = [];
      while (i < L.length && BULLET.test(L[i])) items.push(L[i++].replace(BULLET, ""));
      const tag = ordered ? "ol" : "ul";
      out.push(`<${tag}>${items.map((x) => `<li>${inline(x, target)}</li>`).join("")}</${tag}>`);
      continue;
    }
    const p: string[] = [];
    while (i < L.length && L[i].trim() && !/^(#{2,3}\s|>|\||---+$)/.test(L[i]) && !BULLET.test(L[i])) p.push(L[i++]);
    out.push(`<p>${inline(p.join(" "), target)}</p>`);
  }
  return { html: out.join("\n"), toc };
}

export type Hit = { article: Article; snippet: string };

/** Every word typed must appear somewhere. Title matches count most, then keywords, summary and the text. */
export function searchArticles(articles: Article[], term: string): Hit[] {
  const words = term.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);
  if (!words.length) return [];
  const hits: { score: number; hit: Hit }[] = [];
  for (const a of articles) {
    const title = a.title.toLowerCase();
    const keys = a.keywords.join(" ").toLowerCase();
    const summary = a.summary.toLowerCase();
    const body = a.body.toLowerCase();
    let score = 0;
    let all = true;
    for (const w of words) {
      const s = (title.includes(w) ? 10 : 0) + (keys.includes(w) ? 6 : 0) + (summary.includes(w) ? 3 : 0) + (body.includes(w) ? 1 : 0);
      if (!s) { all = false; break; }
      score += s;
    }
    if (!all) continue;
    const plain = a.body.replace(/[#*|>`\n]+/g, " ").replace(/\s+/g, " ").trim();
    const at = plain.toLowerCase().indexOf(words[0]);
    const snippet = at < 0 ? a.summary || plain.slice(0, 170) : `${at > 40 ? "… " : ""}${plain.slice(Math.max(0, at - 40), Math.max(0, at - 40) + 170)}`;
    hits.push({ score, hit: { article: a, snippet } });
  }
  return hits.sort((x, y) => y.score - x.score).map((h) => h.hit);
}

/** Articles a role may read. */
export const visibleTo = (articles: Article[], role: string) => articles.filter((a) => a.roles.length === 0 || a.roles.includes(role));
