import Link from "next/link";
import { intlLocale } from "@/i18n";
import LanguageSwitcher from "@/i18n/LanguageSwitcher";
import { getT } from "@/i18n/server";
import { renderMarkdown } from "@/lib/help/markdown";
import { loadLegal } from "@/lib/legal/content";
import { LEGAL_DOCS, legalReviewed, legalVars, type LegalDoc } from "@/lib/legal/core";

/** Title for the browser tab; shared by both pages. */
export async function legalMetadata(doc: LegalDoc) {
  const { locale } = await getT();
  const text = loadLegal(doc, locale);
  return { title: `${text?.title ?? doc} · ${legalVars(process.env, locale).service}` };
}

/** A public legal page: no sign-in needed, in the reader's language, with a contents list on wide screens. */
export default async function LegalPage({ doc }: { doc: LegalDoc }) {
  const { t, locale } = await getT();
  const text = loadLegal(doc, locale);
  if (!text) return null;
  // No [help:...] links in legal texts, so no link target is needed; plain /privacy and /terms links are handled by the renderer.
  const { html, toc } = renderMarkdown(text.body, () => null);
  const date = text.updated ? new Date(`${text.updated}T00:00:00Z`).toLocaleDateString(intlLocale(locale), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "";
  const others = LEGAL_DOCS.filter((d) => d !== doc);

  return (
    <div className="container py-4 py-lg-5" style={{ maxWidth: 1040 }}>
      <header className="d-flex justify-content-between align-items-center mb-4">
        <Link href="/login" className="text-decoration-none fw-semibold">
          <i className="bx bx-chevron-left" /> {t("legal.backToSignIn")}
        </Link>
        <LanguageSwitcher />
      </header>

      <h1 className="h2 mb-1">{text.title}</h1>
      <p className="text-muted mb-1">{text.summary}</p>
      <p className="text-muted small mb-3">{t("legal.updated", { date, version: text.version })}</p>

      {!legalReviewed(process.env) && <div className="alert alert-warning py-2" role="note">{t("legal.draft")}</div>}
      {text.lang !== locale && <div className="alert alert-info py-2">{t("legal.notTranslated")}</div>}

      <div className="row">
        <div className="col-lg-9">
          <div className="card">
            {/* html comes from renderMarkdown, which escapes everything it does not generate itself. */}
            <div className="card-body" style={{ lineHeight: 1.7 }} dangerouslySetInnerHTML={{ __html: html }} />
          </div>
        </div>
        {toc.length > 1 && (
          <aside className="col-lg-3 d-none d-lg-block">
            <div className="card position-sticky" style={{ top: 16 }}>
              <div className="card-body">
                <h6 className="card-title">{t("legal.onThisPage")}</h6>
                <ul className="list-unstyled mb-0 small">
                  {toc.map((x) => (
                    <li key={x.id} className="mb-1"><a href={`#${x.id}`}>{x.title}</a></li>
                  ))}
                </ul>
              </div>
            </div>
          </aside>
        )}
      </div>

      <footer className="mt-4 small text-muted">
        <span className="me-2">{t("legal.otherDocs")}:</span>
        {others.map((d) => (
          <Link key={d} href={`/${d}`} className="me-3">{t(d === "privacy" ? "footer.privacy" : "footer.terms")}</Link>
        ))}
      </footer>
    </div>
  );
}
