import { useEffect, useState } from 'react';
import { ArrowLeft, Flower2, Sprout } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { NatureMapsMark } from '../../components/ui/NatureMapsMark';
import { useApp } from '../../context/useApp';
import { getFloweringSpecies } from '../../services/ficha';
import type { FichaListItem } from '../../services/ficha';
import { commonNameFor } from '../../services/ficha';
import { repairTextEncoding } from '../../i18n/format';

type LoadState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; items: FichaListItem[] };

export interface FloweringPlantsProps {
  onSelectSpecies: (item: FichaListItem) => void;
}

export function FloweringPlants({ onSelectSpecies }: FloweringPlantsProps) {
  const { lang, t } = useApp();
  const navigate = useNavigate();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const month = new Date().getMonth() + 1;

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    getFloweringSpecies(month, lang)
      .then((items) => { if (!cancelled) setState({ status: 'ready', items }); })
      .catch(() => { if (!cancelled) setState({ status: 'error' }); });
    return () => { cancelled = true; };
  }, [lang, month]);

  const monthName = new Intl.DateTimeFormat(lang === 'va' ? 'ca' : lang, { month: 'long' })
    .format(new Date(2020, month - 1, 1));

  return (
    <main className="min-h-full overflow-y-auto bg-surface px-4 pt-[calc(20px+var(--app-top-inset)+env(safe-area-inset-top))] pb-[calc(24px+env(safe-area-inset-bottom,0px))]">
      <header className="mb-5 flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label={t('common.back')}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-catalog-dark shadow-raised transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <h1 className="font-display text-title text-balance text-ink">{t('home.floweringTitle')}</h1>
          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-catalog-soft px-2.5 py-0.5 text-caption font-semibold capitalize text-catalog-dark">
            <Flower2 size={12} aria-hidden="true" />
            {monthName}
          </span>
        </div>
      </header>

      {state.status === 'loading' && <p role="status" className="py-10 text-center text-small text-muted">{t('home.floweringLoading')}</p>}
      {state.status === 'error' && <p role="alert" className="py-10 text-center text-small text-danger">{t('home.floweringError')}</p>}
      {state.status === 'ready' && state.items.length === 0 && <p className="py-10 text-center text-small text-muted">{t('home.floweringEmpty')}</p>}
      {state.status === 'ready' && state.items.length > 0 && (
        <>
          <ul className="grid grid-cols-2 gap-3.5">
            {state.items.map((item) => {
              const commonName = repairTextEncoding(commonNameFor(item.names, lang) ?? item.scientificName);
              return <FloweringCard key={item.id} item={item} commonName={commonName} onSelect={onSelectSpecies} />;
            })}
          </ul>
          <div aria-hidden="true" className="flex justify-center pt-5 pb-2">
            <NatureMapsMark size={38} className="text-catalog-line" />
          </div>
        </>
      )}
    </main>
  );
}

function FloweringCard({ item, commonName, onSelect }: {
  item: FichaListItem;
  commonName: string;
  onSelect: (item: FichaListItem) => void;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(item)}
        className="flex h-full w-full flex-col overflow-hidden rounded-[22px] bg-surface text-left shadow-catalog-card ring-1 ring-black/[0.03] transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
      >
        <span className="relative block aspect-[1.55/1] w-full overflow-hidden bg-catalog-soft/60">
          {item.image?.url && !imageFailed ? (
            <img src={item.image.url} alt="" loading="lazy" onError={() => setImageFailed(true)} className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <span className="grid h-full place-items-center text-catalog-teal">
              <Sprout size={36} aria-hidden="true" />
            </span>
          )}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%] bg-[linear-gradient(180deg,transparent_0%,color-mix(in_oklch,var(--color-surface)_45%,transparent)_45%,color-mix(in_oklch,var(--color-surface)_88%,transparent)_78%,var(--color-surface)_100%)]"
          />
        </span>
        <span className="flex w-full flex-1 flex-col justify-start gap-1 px-3.5 pt-1 pb-3.5">
          <span className="line-clamp-2 text-small font-bold leading-snug text-ink">{commonName}</span>
          <span className="line-clamp-1 text-caption italic text-muted">{repairTextEncoding(item.scientificName)}</span>
        </span>
      </button>
    </li>
  );
}
