import { ChevronRight, ExternalLink, Trees } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Page } from '../../components/Page';
import { RemoteError, RemoteLoading } from '../../components/RemoteStatus';
import { NatureMapsMark } from '../../components/ui/NatureMapsMark';
import { useApp } from '../../context/useApp';
import { useRemote } from '../../hooks/useRemote';
import { fetchArticle, isFallbackLanguage } from '../../services/editorial';
import type { Article } from '../../types/greenArea';

/**
 * Artículo editorial (NM-08): texto, enlace a la zona verde de la que habla y
 * fuentes visibles (RNF6). Volver retrocede en el historial, así que se
 * regresa a la ficha de planta, de zona o de POI desde la que se abrió.
 */
export function ArticlePage() {
  const { t, lang } = useApp();
  const { slug = '' } = useParams();
  const { state, retry } = useRemote<Article>(`${lang}|${slug}`, (signal) => fetchArticle(slug, lang, signal));

  if (state.status !== 'ready') {
    return (
      <Page
        title={t('discover.title')}
        back
        backClassName="bg-surface text-catalog-dark shadow-raised hover:bg-surface-2"
        settings={false}
        className="bg-surface"
      >
        {state.status === 'loading'
          ? <RemoteLoading message={t('article.loading')} />
          : <RemoteError message={t('article.error')} onRetry={retry} />}
      </Page>
    );
  }

  const article = state.data;
  return (
    <Page
      title={article.title}
      subtitle={article.summary}
      back
      backClassName="bg-surface text-catalog-dark shadow-raised hover:bg-surface-2"
      settings={false}
      className="bg-surface"
    >
      <span className="self-start rounded-full bg-catalog-soft px-3.5 py-1 text-caption font-semibold text-catalog-dark">
        {t(`discover.topic.${article.topic}`)}
      </span>

      {isFallbackLanguage(article.language, lang) && (
        <p role="note" className="rounded-[20px] border border-dashed border-catalog-line bg-catalog-soft/35 px-4 py-3 text-small text-muted">
          {t('article.fallbackLanguage')}
        </p>
      )}

      <article lang={article.language} className="mt-1 flex flex-col gap-3">
        {article.body.split(/\n{2,}/).map((paragraph) => (
          <p key={paragraph.slice(0, 40)} className="font-body text-body text-ink-2 text-pretty">
            {paragraph}
          </p>
        ))}
      </article>

      {article.greenAreaGroup && (
        <Link
          to={`/zona/${article.greenAreaGroup}`}
          className="mt-2 flex items-center gap-3.5 rounded-[22px] bg-surface p-4 shadow-catalog-card ring-1 ring-black/[0.04] transition-transform active:scale-[0.98] hover:bg-catalog-soft/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-catalog-soft text-catalog-dark">
            <Trees size={20} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-body font-semibold text-ink">{t('article.viewArea')}</span>
            <span className="block text-small text-muted">{t('article.viewAreaDesc')}</span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-catalog-dark/60" aria-hidden="true" />
        </Link>
      )}

      <h2 className="font-display mt-4 text-heading text-ink">{t('article.sources')}</h2>
      <ul className="flex flex-col gap-2.5">
        {article.sources.map((source) => (
          <li key={source.url}>
            <a
              href={source.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-start gap-3 rounded-[20px] bg-surface p-4 shadow-catalog-card ring-1 ring-black/[0.04] transition-colors hover:bg-catalog-soft/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-catalog-soft text-catalog-dark">
                <ExternalLink size={16} aria-hidden="true" />
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-body font-semibold text-ink">{source.name}</span>
                <span className="text-small text-muted">{source.description}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>

      <div aria-hidden="true" className="flex justify-center pt-5 pb-2">
        <NatureMapsMark size={38} className="text-catalog-line" />
      </div>
    </Page>
  );
}
