import Link from "next/link";
import { requireSession } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import { HELP_CATEGORIES } from "@/lib/help/categories";
import { loadArticles } from "@/lib/help/content";
import { searchArticles, visibleTo } from "@/lib/help/markdown";
import PageTitle from "../PageTitle";
import ContactBox from "./ContactBox";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("help.pageTitle")} · Maziwa Connect` };
}
export const dynamic = "force-dynamic";

export default async function HelpPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const session = await requireSession({ readsOnly: true });
  const { t, locale } = await getT();
  const { q } = await searchParams;
  const term = (q ?? "").trim().slice(0, 80);
  const articles = visibleTo(loadArticles(locale), session.role);
  const hits = term.length >= 2 ? searchArticles(articles, term) : [];
  const cats = HELP_CATEGORIES.map((c) => ({ ...c, list: articles.filter((a) => a.category === c.key) })).filter((c) => c.list.length > 0);
  return (
    <>
      <PageTitle title={t("help.pageTitle")} subtitle={t("help.subtitle")} />
      <form method="get" className="input-group mb-4" role="search">
        <input name="q" defaultValue={term} className="form-control" placeholder={t("help.searchPlaceholder")} aria-label={t("help.search")} maxLength={80} />
        <button className="btn btn-primary" type="submit"><i className="bx bx-search me-1" />{t("help.search")}</button>
      </form>
      {term.length > 0 && term.length < 2 && <div className="alert alert-info">{t("help.tooShort")}</div>}
      {term.length >= 2 && (
        <div className="card dx-card mb-4">
          <div className="card-body">
            <h5 className="card-title">{t("help.resultsFor", { term })}</h5>
            {hits.length === 0 ? (
              <p className="text-muted mb-0">{t("help.nothing", { term })} {t("help.tryAgain")}</p>
            ) : (
              <ul className="list-unstyled mb-0">
                {hits.map(({ article, snippet }) => (
                  <li key={`${article.category}/${article.slug}`} className="mb-3">
                    <Link href={`/help/${article.category}/${article.slug}`} className="fw-semibold">{article.title}</Link>
                    <div className="text-muted small">{snippet}</div>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/help" className="small">{t("help.browseAll")}</Link>
          </div>
        </div>
      )}
      <div className="row gy-4">
        {cats.map((c) => (
          <div className="col-md-6 col-xl-4" key={c.key}>
            <div className="card dx-card h-100">
              <div className="card-body">
                <h5 className="card-title"><i className={`bx ${c.icon} me-2 text-primary`} />{t(`help.cat.${c.key}.title`)}</h5>
                <p className="text-muted small">{t(`help.cat.${c.key}.desc`)}</p>
                <ul className="list-unstyled mb-0">
                  {c.list.map((a) => (
                    <li key={a.slug} className="mb-1"><Link href={`/help/${a.category}/${a.slug}`}>{a.title}</Link></li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ))}
      </div>
      <ContactBox />
    </>
  );
}
