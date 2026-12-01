import { describe, expect, it } from "vitest";
import { parseArticle, parseFrontMatter, renderMarkdown, searchArticles, visibleTo } from "./markdown";

const all = () => "/help/x/y";
const none = () => null;

describe("front matter", () => {
  it("reads title, keywords, roles and order", () => {
    const a = parseArticle("---\ntitle: Pay farmers\nsummary: How\nkeywords: pay, bank,  mpesa\nroles: ADMIN, CENTER_MANAGER\norder: 2\n---\nBody here", "payments", "pay");
    expect(a).toMatchObject({ title: "Pay farmers", keywords: ["pay", "bank", "mpesa"], roles: ["ADMIN", "CENTER_MANAGER"], order: 2, body: "Body here" });
  });
  it("works with Windows line endings and rejects missing blocks or titles", () => {
    expect(parseFrontMatter("---\r\ntitle: A\r\n---\r\nB")?.meta.title).toBe("A");
    expect(parseArticle("no front matter", "c", "s")).toBeNull();
    expect(parseArticle("---\nsummary: x\n---\nB", "c", "s")).toBeNull();
  });
});

describe("renderMarkdown", () => {
  it("makes headings with ids, a table of contents, lists, tips and tables", () => {
    const r = renderMarkdown("## First step\n\nHello **bold** and `code`.\n\n- one\n- two\n\n1. a\n2. b\n\n> Tip: be careful\n\n| A | B |\n|---|---|\n| 1 | 2 |", all);
    expect(r.toc).toEqual([{ id: "first-step", title: "First step" }]);
    expect(r.html).toContain('<h2 id="first-step">First step</h2>');
    expect(r.html).toContain("<strong>bold</strong>");
    expect(r.html).toContain("<code>code</code>");
    expect(r.html).toContain("<ul><li>one</li><li>two</li></ul>");
    expect(r.html).toContain("<ol><li>a</li><li>b</li></ol>");
    expect(r.html).toContain("alert-info");
    expect(r.html).toContain("<th>A</th>");
  });
  it("gives repeated headings different ids", () => {
    expect(renderMarkdown("## Same\n\n## Same", all).toc.map((t) => t.id)).toEqual(["same", "same-2"]);
  });
  it("escapes raw HTML and refuses unsafe links", () => {
    const r = renderMarkdown('<script>alert(1)</script> [x](javascript:alert(1)) [y](https://example.com) [z](/farmers) "q"', all);
    expect(r.html).not.toContain("<script>");
    expect(r.html).toContain("&lt;script&gt;");
    expect(r.html).not.toContain("javascript:");
    expect(r.html).toContain('href="https://example.com"');
    expect(r.html).toContain('rel="noopener noreferrer"');
    expect(r.html).toContain('href="/farmers"');
  });
  it("links to other articles, and drops the link when the article does not exist", () => {
    expect(renderMarkdown("See [pay](help:payments/pay).", all).html).toContain('<a href="/help/x/y">pay</a>');
    const gone = renderMarkdown("See [pay](help:payments/pay).", none).html;
    expect(gone).not.toContain("<a ");
    expect(gone).toContain("See pay.");
  });
});

describe("search", () => {
  const mk = (title: string, body: string, keywords: string[] = []) => parseArticle(`---\ntitle: ${title}\nkeywords: ${keywords.join(",")}\n---\n${body}`, "c", title.toLowerCase())!;
  const arts = [mk("Record a delivery", "Choose the farmer and enter litres."), mk("Pay farmers", "The bank pays by mobile money.", ["mpesa"]), mk("Receipts", "Print a receipt for the farmer.")];
  it("needs every word and ranks title matches first", () => {
    expect(searchArticles(arts, "farmer").map((h) => h.article.title)).toEqual(["Pay farmers", "Record a delivery", "Receipts"]);
    expect(searchArticles(arts, "farmer litres").map((h) => h.article.title)).toEqual(["Record a delivery"]);
  });
  it("finds keywords and returns a snippet", () => {
    const h = searchArticles(arts, "mpesa");
    expect(h).toHaveLength(1);
    expect(h[0].snippet.length).toBeGreaterThan(5);
  });
  it("returns nothing for empty or one-letter searches", () => {
    expect(searchArticles(arts, "")).toEqual([]);
    expect(searchArticles(arts, "a")).toEqual([]);
  });
});

describe("visibleTo", () => {
  it("hides role-limited articles from other roles", () => {
    const a = parseArticle("---\ntitle: A\nroles: ADMIN\n---\nx", "c", "a")!;
    const b = parseArticle("---\ntitle: B\n---\nx", "c", "b")!;
    expect(visibleTo([a, b], "OPERATOR").map((x) => x.title)).toEqual(["B"]);
    expect(visibleTo([a, b], "ADMIN")).toHaveLength(2);
  });
});
