import { BookOpen, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DiscoverHero } from './DiscoverHero';
import { DISCOVER_COVER, TOPIC_PHOTOS } from './topicPhotos';
import { RemoteError, RemoteLoading } from '../../components/RemoteStatus';
import { EmptyState } from '../../components/ui/EmptyState';
import { useApp } from '../../context/useApp';
import { useRemote } from '../../hooks/useRemote';
import { fetchArticles } from '../../services/editorial';
import { EDITORIAL_TOPICS, isEditorialTopic } from '../../types/greenArea';
import type { ArticleSummary, EditorialTopic } from '../../types/greenArea';

const GROUP_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Filtros de cristal sobre la cabecera turquesa. */
function TopicPill({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`route-pressable inline-flex min-h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3.5 py-1.5 text-small font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-accent ${
        active ? 'bg-surface font-semibold text-hero-ink shadow-raised' : 'hero-glass text-on-accent'
      }`}
    >
      {children}
    </button>
  );
}

/**
 * Contenido editorial sobre la flora y las zonas verdes de València (NM-08),
 * en secciones temáticas. `?tema=` abre una sección y `?zona=` deja solo los
 * artículos de una zona verde: así enlazan las fichas de planta, de zona y de
 * POI directamente con su contenido.
 */
export function Discover() {
  const { t, lang } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const topicParam = searchParams.get('tema');
  const topic: EditorialTopic | null = isEditorialTopic(topicParam) ? topicParam : null;
  const groupParam = searchParams.get('zona');
  const group = groupParam !== null && GROUP_SLUG.test(groupParam) ? groupParam : null;

  const { state, retry } = useRemote<ArticleSummary[]>(
    `${lang}|${group ?? ''}`,
    (signal) => fetchArticles(lang, { group }, signal),
  );

  const selectTopic = (next: EditorialTopic | null) => {
    const params = new URLSearchParams(searchParams);
    if (next) params.set('tema', next);
    else params.delete('tema');
    setSearchParams(params, { replace: true });
  };

  const showAll = () => {
    const params = new URLSearchParams(searchParams);
    params.delete('zona');
    setSearchParams(params, { replace: true });
  };

  const articles = state.status === 'ready' ? state.data : [];
  const sections = EDITORIAL_TOPICS
    .filter((item) => topic === null || item === topic)
    .map((item) => ({ topic: item, articles: articles.filter((article) => article.topic === item) }))
    .filter((section) => section.articles.length > 0);

  return (
    <div className="flex min-h-full flex-col bg-surface text-ink">
      <DiscoverHero title={t('discover.title')} subtitle={t('discover.subtitle')} photo={topic ? TOPIC_PHOTOS[topic] : DISCOVER_COVER}>
        <div className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label={t('discover.title')}>
          <TopicPill active={topic === null} onClick={() => selectTopic(null)}>{t('discover.all')}</TopicPill>
          {EDITORIAL_TOPICS.map((item) => (
            <TopicPill key={item} active={topic === item} onClick={() => selectTopic(item)}>
              {t(`discover.topic.${item}`)}
            </TopicPill>
          ))}
        </div>
      </DiscoverHero>
      <div className="flex flex-1 flex-col gap-3 px-4 pb-6 pt-4">

      {group !== null && (
        <p className="flex items-center justify-between gap-3 rounded-card border border-catalog-line/70 bg-catalog-soft px-4 py-2 text-small text-ink-2">
          {t('discover.filteredByArea')}
          <button type="button" onClick={showAll} className="min-h-11 shrink-0 font-semibold text-catalog-dark underline">
            {t('discover.showAll')}
          </button>
        </p>
      )}

      {state.status === 'loading' && <RemoteLoading message={t('discover.loading')} />}
      {state.status === 'error' && <RemoteError message={t('discover.error')} onRetry={retry} />}
      {state.status === 'ready' && sections.length === 0 && (
        <EmptyState icon={BookOpen} title={t('discover.empty')} description={t('discover.emptyDesc')} />
      )}
      {sections.map((section) => (
        <section key={section.topic} aria-labelledby={`discover-${section.topic}`}>
          <h2 id={`discover-${section.topic}`} className="mt-3 text-caption font-semibold uppercase tracking-wider text-muted">
            {t(`discover.topic.${section.topic}`)}
          </h2>
          <ul className="mt-2 flex flex-col gap-3">
            {section.articles.map((article) => (
              <li key={article.slug}>
                <Link
                  to={`/descubre/${article.slug}`}
                  className="route-pressable route-card-hover flex w-full items-center gap-3 rounded-card border border-catalog-line/70 bg-surface p-3 text-left text-ink shadow-catalog-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-catalog-soft text-catalog-dark">
                    <BookOpen size={20} aria-hidden="true" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-body font-semibold">{article.title}</span>
                    <span className="text-small text-muted">{article.summary}</span>
                  </span>
                  <ChevronRight size={14} strokeWidth={2.4} className="shrink-0 text-catalog-teal" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      </div>
    </div>
  );
}
