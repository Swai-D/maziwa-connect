import type { Key } from "@/i18n";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import { isCategory } from "@/lib/help/categories";
import { findArticle, linkTarget, loadArticles } from "@/lib/help/content";
import { renderMarkdown, visibleTo } from "@/lib/help/markdown";
import PageTitle from "../../../PageTitle";
import ContactBox from "../../ContactBox";

export const dynamic = "force-dynamic";

type P = { params: Promise<{ category: string; slug: string }> };

export async function generateMetadata({ params }: P) {
  const { category, slug } = await params;
  const { t, locale } = await getT();
  const a = isCategory(category) ? findArticle(loadArticles(locale), category, slug) : null;
  return { title: `${a?.title ?? t("help.pageTitle")} · Maziwa Connect` };
}

export default async function HelpArticle({ params }: P) {
  const session = await requireSession({ readsOnly: true });
  const { category, slug } = await params;
  const { t, locale } = await getT();
  if (!isCategory(category)) notFound();
  const all = visibleTo(loadArticles(locale), session.role);
  const article = findArticle(all, category, slug);
  if (!article) notFound();
  const { html, toc } = renderMarkdown(article.body, linkTarget(all));
  const siblings = all.filter((a) => a.category === category);
  const i = siblings.findIndex((a) => a.slug === slug);
  const prev = i > 0 ? siblings[i - 1] : null;
  const next = i < siblings.length - 1 ? siblings[i + 1] : null;
  return (
    <>
      <PageTitle title={article.title} subtitle={article.summary} />
      <p><Link href="/help" className="small"><i className="bx bx-chevron-left" />{t("help.back")}</Link></p>
      {article.lang !== locale && <div className="alert alert-info py-2">{t("help.notTranslated")}</div>}
      {article.roles.length > 0 && <p className="text-muted small">{t("help.forRoles", { roles: article.roles.map((r) => t(`roles.${r}` as Key)).join(", ") })}</p>}
      <div className="row">
        <div className="col-lg-9">
          <div className="card dx-card">
            {/* html comes from renderMarkdown, which escapes everything it does not generate itself. */}
            <div className="card-body help-article" dangerouslySetInnerHTML={{ __html: html }} />
          </div>
          <div className="d-flex justify-content-between mt-3">
            {prev ? <Link href={`/help/${prev.category}/${prev.slug}`}>← {t("help.previous")}: {prev.title}</Link> : <span />}
            {next ? <Link href={`/help/${next.category}/${next.slug}`}>{t("help.next")}: {next.title} →</Link> : <span />}
          </div>
        </div>
        {toc.length > 1 && (
          <div className="col-lg-3 d-none d-lg-block">
            <div className="card dx-card">
              <div className="card-body">
                <h6 className="card-title">{t("help.onThisPage")}</h6>
                <ul className="list-unstyled mb-0 small">
                  {toc.map((x) => <li key={x.id} className="mb-1"><a href={`#${x.id}`}>{x.title}</a></li>)}
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>
      <ContactBox />
    </>
  );
}
