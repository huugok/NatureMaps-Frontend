import { BookOpen, ChevronRight, Flower2, Landmark, Leaf, Trees } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Page } from '../../components/Page';
import { RemoteError, RemoteLoading } from '../../components/RemoteStatus';
import { EmptyState } from '../../components/ui/EmptyState';
import { NatureMapsMark } from '../../components/ui/NatureMapsMark';
import { useApp } from '../../context/useApp';
import { useRemote } from '../../hooks/useRemote';
import { fetchArticles } from '../../services/editorial';
import { EDITORIAL_TOPICS, isEditorialTopic } from '../../types/greenArea';
import type { ArticleSummary, EditorialTopic } from '../../types/greenArea';

const GROUP_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const TOPIC_ICON: Record<EditorialTopic, typeof BookOpen> = {
  flora: Flower2,
  parques: Trees,
  jardines: Leaf,
  paisajismo: Landmark,
};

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
    <Page
      title={t('discover.title')}
      subtitle={t('discover.subtitle')}
      back
      backClassName="bg-surface text-catalog-dark shadow-raised hover:bg-surface-2"
      settings={false}
      className="bg-surface"
    >
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label={t('discover.title')}>
        <button
          type="button"
          aria-pressed={topic === null}
          onClick={() => selectTopic(null)}
          className={`min-h-10 shrink-0 rounded-full px-4 text-small font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal ${topic === null ? 'bg-catalog-dark text-white shadow-catalog-card' : 'bg-catalog-soft text-catalog-dark hover:bg-catalog-line/35'}`}
        >
          {t('discover.all')}
        </button>
        {EDITORIAL_TOPICS.map((item) => {
          const active = topic === item;
          return (
            <button
              key={item}
              type="button"
              aria-pressed={active}
              onClick={() => selectTopic(item)}
              className={`min-h-10 shrink-0 rounded-full px-4 text-small font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal ${active ? 'bg-catalog-dark text-white shadow-catalog-card' : 'bg-catalog-soft text-catalog-dark hover:bg-catalog-line/35'}`}
            >
              {t(`discover.topic.${item}`)}
            </button>
          );
        })}
      </div>

      {group !== null && (
        <p className="flex items-center justify-between gap-3 rounded-[20px] bg-catalog-soft/60 px-4 py-2 text-small text-ink-2 ring-1 ring-catalog-line/50">
          {t('discover.filteredByArea')}
          <button
            type="button"
            onClick={showAll}
            className="min-h-11 shrink-0 font-semibold text-catalog-dark underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
          >
            {t('discover.showAll')}
          </button>
        </p>
      )}

      {state.status === 'loading' && <RemoteLoading message={t('discover.loading')} />}
      {state.status === 'error' && <RemoteError message={t('discover.error')} onRetry={retry} />}
      {state.status === 'ready' && sections.length === 0 && (
        <EmptyState icon={BookOpen} title={t('discover.empty')} description={t('discover.emptyDesc')} />
      )}
      {sections.map((section) => {
        const Icon = TOPIC_ICON[section.topic];
        return (
          <section key={section.topic} aria-labelledby={`discover-${section.topic}`} className="mt-2">
            <h2 id={`discover-${section.topic}`} className="mb-2.5 text-caption font-semibold uppercase tracking-wider text-catalog-dark">
              {t(`discover.topic.${section.topic}`)}
            </h2>
            <ul className="space-y-3">
              {section.articles.map((article) => (
                <li key={article.slug}>
                  <Link
                    to={`/descubre/${article.slug}`}
                    className="flex items-center gap-3.5 rounded-[22px] bg-surface p-4 shadow-catalog-card ring-1 ring-black/[0.04] transition-transform active:scale-[0.98] hover:bg-catalog-soft/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
                  >
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-catalog-soft text-catalog-dark">
                      <Icon size={20} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 block font-display text-body font-semibold leading-snug text-ink">
                        {article.title}
                      </span>
                      {article.summary && (
                        <span className="mt-0.5 line-clamp-2 block text-small text-muted">
                          {article.summary}
                        </span>
                      )}
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-catalog-dark/60" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {sections.length > 0 && (
        <div aria-hidden="true" className="flex justify-center pt-5 pb-2">
          <NatureMapsMark size={38} className="text-catalog-line" />
        </div>
      )}
    </Page>
  );
}
