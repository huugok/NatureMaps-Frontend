import { ExternalLink, Trees } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { useEffect } from 'react';
import { reportAdventureEvent } from '../../services/adventure';
import { Page } from '../../components/Page';
import { RemoteError, RemoteLoading } from '../../components/RemoteStatus';
import { ListItem } from '../../components/ui/ListItem';
import { useApp } from '../../context/useApp';
import { useRemote } from '../../hooks/useRemote';
import { fetchArticle, isFallbackLanguage } from '../../services/editorial';
import type { Article } from '../../types/greenArea';
import { DiscoverHero } from './DiscoverHero';
import { TOPIC_PHOTOS } from './topicPhotos';

/**
 * Artículo editorial (NM-08): texto, enlace a la zona verde de la que habla y
 * fuentes visibles (RNF6). Volver retrocede en el historial, así que se
 * regresa a la ficha de planta, de zona o de POI desde la que se abrió.
 */
export function ArticlePage() {
  const { t, lang } = useApp();
  const { slug = '' } = useParams();
  const { state, retry } = useRemote<Article>(`${lang}|${slug}`, (signal) => fetchArticle(slug, lang, signal));

  const { mode } = useApp();
  const ready = state.status === 'ready';
  // Modo aventura: cuenta para logros y misiones (el backend ignora los repetidos).
  useEffect(() => {
    if (ready && slug) reportAdventureEvent(mode, { kind: 'article_read', ref: slug });
  }, [ready, slug, mode]);

  if (state.status !== 'ready') {
    return (
      <Page title={t('discover.title')} back>
        {state.status === 'loading'
          ? <RemoteLoading message={t('article.loading')} />
          : <RemoteError message={t('article.error')} onRetry={retry} />}
      </Page>
    );
  }

  const article = state.data;
  return (
    <div className="flex min-h-full flex-col bg-surface text-ink">
      <DiscoverHero title={article.title} subtitle={article.summary} photo={TOPIC_PHOTOS[article.topic]}>
        <span className="hero-glass mt-4 inline-flex w-fit rounded-full px-3 py-1 text-caption font-semibold">
          {t(`discover.topic.${article.topic}`)}
        </span>
      </DiscoverHero>
      <div className="flex flex-1 flex-col gap-3 px-4 pb-6 pt-4">
        {isFallbackLanguage(article.language, lang) && (
          <p role="note" className="rounded-card bg-catalog-soft px-4 py-3 text-small text-ink-2">
            {t('article.fallbackLanguage')}
          </p>
        )}

        <article lang={article.language} className="flex flex-col gap-3">
          {article.body.split(/\n{2,}/).map((paragraph) => (
            <p key={paragraph.slice(0, 40)} className="font-body text-body text-ink-2 text-pretty">
              {paragraph}
            </p>
          ))}
        </article>

        {article.greenAreaGroup && (
          <ListItem
            icon={Trees}
            title={t('article.viewArea')}
            subtitle={t('article.viewAreaDesc')}
            to={`/zona/${article.greenAreaGroup}`}
          />
        )}

        <h2 className="font-display mt-3 text-heading text-ink">{t('article.sources')}</h2>
        <ul className="flex flex-col gap-2">
          {article.sources.map((source) => (
            <li key={source.url}>
              <a
                href={source.url}
                target="_blank"
                rel="noreferrer"
                className="route-pressable route-card-hover flex items-start gap-3 rounded-card border border-catalog-line/70 bg-surface p-3 shadow-catalog-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
              >
                <ExternalLink size={18} className="mt-0.5 shrink-0 text-catalog-teal" aria-hidden="true" />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-body font-semibold text-ink">{source.name}</span>
                  <span className="text-small text-muted">{source.description}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
