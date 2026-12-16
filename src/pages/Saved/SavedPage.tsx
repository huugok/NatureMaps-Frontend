import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, MapPin, Route as RouteIcon, Sprout, Trash2 } from 'lucide-react';
import { Page } from '../../components/Page';
import { NatureMapsMark } from '../../components/ui/NatureMapsMark';
import { useApp } from '../../context/useApp';
import { useSavedItems } from '../../hooks/useSavedItems';
import type { SavedFavoriteItem, SavedHistoryItem, SavedItemKind, SavedItemTarget } from '../../services/savedItems';

type SavedTab = 'favorites' | 'history';

export interface SavedPageProps {
  onOpenPlantItem?: (item: SavedItemTarget) => void;
}

function dayLabel(isoDate: string, lang: 'es' | 'va' | 'en', t: (key: 'saved.dayToday' | 'saved.dayYesterday') => string): string {
  const date = new Date(isoDate);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((today - target) / 86_400_000);
  if (diffDays === 0) return t('saved.dayToday');
  if (diffDays === 1) return t('saved.dayYesterday');
  const locale = lang === 'va' ? 'ca-ES' : lang === 'en' ? 'en-GB' : 'es-ES';
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(date);
}

function formatTime(isoDate: string, lang: 'es' | 'va' | 'en'): string {
  const locale = lang === 'va' ? 'ca-ES' : lang === 'en' ? 'en-GB' : 'es-ES';
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(new Date(isoDate));
}

function ItemThumbnail({ item }: { item: SavedItemTarget }) {
  const [failed, setFailed] = useState(false);
  const FallbackIcon = item.kind === 'place' ? MapPin : item.kind === 'route' ? RouteIcon : Sprout;
  return (
    <span className="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-[14px] bg-catalog-soft text-catalog-dark">
      {item.imageUrl && !failed ? (
        <img
          src={item.imageUrl}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <FallbackIcon size={24} aria-hidden="true" />
      )}
    </span>
  );
}

export function SavedPage({ onOpenPlantItem }: SavedPageProps = {}) {
  const { t, lang } = useApp();
  const navigate = useNavigate();
  const { favorites, history, removeFavorite, removeHistory, clearHistory } = useSavedItems();

  const [tab, setTab] = useState<SavedTab>('favorites');
  const [kindFilter, setKindFilter] = useState<SavedItemKind>('plant');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const filteredFavorites = useMemo(
    () => favorites.filter((item) => item.kind === kindFilter),
    [favorites, kindFilter],
  );

  const groupedHistory = useMemo(() => {
    const groups: Array<{ label: string; items: SavedHistoryItem[] }> = [];
    for (const item of history) {
      const label = dayLabel(item.updatedAt, lang, t);
      const last = groups[groups.length - 1];
      if (last && last.label === label) {
        last.items.push(item);
      } else {
        groups.push({ label, items: [item] });
      }
    }
    return groups;
  }, [history, lang, t]);

  const handleOpenItem = (item: SavedItemTarget) => {
    if (item.kind === 'plant') {
      onOpenPlantItem?.(item);
      return;
    }
    if (item.kind === 'route' && item.routeId !== undefined) {
      navigate(`/rutas/${item.routeId}`);
      return;
    }
    if (item.kind === 'place') {
      if (item.groupSlug) {
        navigate(`/zona/${item.groupSlug}`);
        return;
      }
      if (item.latitude !== undefined && item.longitude !== undefined) {
        const params = new URLSearchParams({
          lat: String(item.latitude),
          lon: String(item.longitude),
          poi: item.title,
        });
        navigate(`/mapa?${params.toString()}`);
        return;
      }
      navigate('/mapa');
    }
  };

  const emptyFavoritesMessage =
    kindFilter === 'plant'
      ? t('saved.emptyFavoritesPlants')
      : kindFilter === 'place'
        ? t('saved.emptyFavoritesPlaces')
        : t('saved.emptyFavoritesRoutes');

  return (
    <Page
      title={t('saved.title')}
      back
      onBack={() => navigate('/inicio')}
      backClassName="bg-surface text-catalog-dark shadow-raised hover:bg-surface-2"
      settings={false}
      className="bg-surface"
    >
      <div
        role="tablist"
        aria-label={t('saved.title')}
        className="grid w-full grid-cols-2 rounded-full bg-catalog-soft p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'favorites'}
          onClick={() => setTab('favorites')}
          className={`min-h-10 rounded-full px-5 text-small font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal ${tab === 'favorites' ? 'bg-catalog-dark text-white shadow-catalog-card' : 'text-catalog-dark hover:bg-catalog-line/30'}`}
        >
          {t('saved.tabFavorites')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'history'}
          onClick={() => setTab('history')}
          className={`min-h-10 rounded-full px-5 text-small font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal ${tab === 'history' ? 'bg-catalog-dark text-white shadow-catalog-card' : 'text-catalog-dark hover:bg-catalog-line/30'}`}
        >
          {t('saved.tabHistory')}
        </button>
      </div>

      {tab === 'history' && history.length > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="min-h-9 text-small font-medium text-catalog-dark underline underline-offset-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
          >
            {t('saved.clearHistory')}
          </button>
        </div>
      )}

      {tab === 'favorites' && (
        <>
          <div className="grid grid-cols-3 gap-2.5 pt-1" role="group" aria-label={t('saved.tabFavorites')}>
            {(
              [
                { id: 'plant', label: t('saved.filterPlants') },
                { id: 'place', label: t('saved.filterPlaces') },
                { id: 'route', label: t('saved.filterRoutes') },
              ] as const
            ).map((filter) => {
              const active = kindFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setKindFilter(filter.id)}
                  className={`min-h-10 rounded-full px-3 text-small transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal ${active ? 'bg-catalog-teal/30 font-semibold text-catalog-dark' : 'bg-catalog-soft font-medium text-ink-2 hover:bg-catalog-line/35'}`}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>

          {filteredFavorites.length === 0 ? (
            <div className="mt-4 rounded-[20px] border border-dashed border-catalog-line bg-catalog-soft/35 p-6 text-center">
              <NatureMapsMark size={36} className="mx-auto mb-2 text-catalog-line" />
              <p className="text-small text-muted">{emptyFavoritesMessage}</p>
            </div>
          ) : (
            <ul className="mt-1 space-y-3">
              {filteredFavorites.map((item: SavedFavoriteItem) => (
                <li
                  key={`${item.kind}:${item.itemKey}`}
                  className="flex items-center gap-3 rounded-[20px] bg-surface p-3 shadow-catalog-card ring-1 ring-black/[0.04]"
                >
                  <button
                    type="button"
                    onClick={() => handleOpenItem(item)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
                  >
                    <ItemThumbnail item={item} />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 block text-body font-bold leading-snug text-ink">
                        {item.title}
                      </span>
                      {item.subtitle && (
                        <span className={`mt-0.5 line-clamp-1 block text-small text-muted ${item.kind === 'plant' ? 'italic' : ''}`}>
                          {item.subtitle}
                        </span>
                      )}
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => removeFavorite(item.kind, item.itemKey)}
                      aria-label={`${t('saved.removeFavorite')}: ${item.title}`}
                      className="flex size-10 items-center justify-center rounded-full text-danger transition-colors hover:bg-catalog-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
                    >
                      <Heart size={19} fill="currentColor" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFavorite(item.kind, item.itemKey)}
                      aria-label={`${t('saved.deleteFavorite')}: ${item.title}`}
                      className="flex size-10 items-center justify-center rounded-full text-muted-2 transition-colors hover:bg-catalog-soft hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
                    >
                      <Trash2 size={18} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {tab === 'history' && (
        history.length === 0 ? (
          <div className="mt-4 rounded-[20px] border border-dashed border-catalog-line bg-catalog-soft/35 p-6 text-center">
            <NatureMapsMark size={36} className="mx-auto mb-2 text-catalog-line" />
            <p className="text-small text-muted">{t('saved.emptyHistory')}</p>
          </div>
        ) : (
          <div className="mt-1 space-y-5">
            {groupedHistory.map((group) => (
              <section key={group.label} aria-label={group.label}>
                <h2 className="mb-2.5 text-small font-semibold text-catalog-dark">{group.label}</h2>
                <ul className="space-y-3">
                  {group.items.map((item) => {
                    const interactionLabel = t(`saved.interaction.${item.interaction}`);
                    const timeLabel = formatTime(item.updatedAt, lang);
                    const badgeText = item.context
                      ? `${interactionLabel} · ${item.context}`
                      : `${interactionLabel} · ${timeLabel}`;
                    return (
                      <li
                        key={`${item.kind}:${item.itemKey}`}
                        className="flex items-start gap-3 rounded-[20px] bg-surface p-3 shadow-catalog-card ring-1 ring-black/[0.04]"
                      >
                        <button
                          type="button"
                          onClick={() => handleOpenItem(item)}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
                        >
                          <ItemThumbnail item={item} />
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-2 block text-body font-bold leading-snug text-ink">
                              {item.title}
                            </span>
                            <span className={`mt-0.5 line-clamp-1 block text-small text-muted ${item.kind === 'plant' ? 'italic' : ''}`}>
                              {item.subtitle ?? (item.kind === 'place' ? t('saved.placeVisited') : t('saved.routeVisited'))}
                            </span>
                            <span className="mt-1.5 inline-flex max-w-full truncate rounded-full bg-catalog-soft px-2.5 py-0.5 text-caption font-semibold text-catalog-dark">
                              {badgeText}
                            </span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeHistory(item.kind, item.itemKey)}
                          aria-label={`${t('saved.deleteHistory')}: ${item.title}`}
                          className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted-2 transition-colors hover:bg-catalog-soft hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
                        >
                          <Trash2 size={18} aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )
      )}

      {(filteredFavorites.length > 0 || (tab === 'history' && history.length > 0)) && (
        <div aria-hidden="true" className="flex justify-center pt-5 pb-2">
          <NatureMapsMark size={38} className="text-catalog-line" />
        </div>
      )}

      {confirmClearOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-history-title"
          className="absolute inset-0 z-50 flex items-center justify-center bg-catalog-night/60 p-5"
        >
          <div className="w-full max-w-sm rounded-[24px] bg-surface p-5 shadow-float ring-1 ring-black/[0.04]">
            <h2 id="clear-history-title" className="font-display text-heading text-ink">
              {t('saved.clearConfirmTitle')}
            </h2>
            <p className="mt-2 text-small text-muted text-pretty">{t('saved.clearConfirmDesc')}</p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="min-h-11 rounded-full bg-catalog-soft px-4 text-small font-semibold text-catalog-dark hover:bg-catalog-line/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
              >
                {t('saved.clearConfirmCancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  clearHistory();
                  setConfirmClearOpen(false);
                }}
                className="min-h-11 rounded-full bg-danger px-4 text-small font-semibold text-white hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger"
              >
                {t('saved.clearConfirmAccept')}
              </button>
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}
