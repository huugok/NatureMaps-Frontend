// Merge con NM-20 (#62): priorizar la UI y tokens de esta rama.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Plus, Search, Trash2, X } from 'lucide-react';
import { useLocationPermission } from '../../components/Location';
import { Input } from '../../components/ui/Input';
import { SectionLabel } from '../../components/ui/SectionLabel';
import { useApp } from '../../context/useApp';
import { formatDistance } from '../../i18n/format';
import { fetchNearbyTrees } from '../../services/nearby';
import { isUnreachable } from '../../services/offlineError';
import { fetchNearbyPois } from '../../services/pois';
import { createRoute, removeRoute, saveRoute } from '../../services/routes';
import type { RouteDetail, RouteStop, RouteTheme } from '../../services/routes';
import { fetchSponsors } from '../../services/sponsors';
import { RouteMap } from '../RouteDetail/RouteMap';
import {
  addPoint,
  blockReason,
  createEmptyDraft,
  draftFromRoute,
  moveItem,
  previewPathFor,
  removeStop,
  replacePoint,
  stopKey,
  themeFor,
} from './draft';

export interface RouteFormProps {
  mode: 'create' | 'edit';
  initialRoute?: RouteDetail;
  onSaved: (route: RouteDetail) => void;
  onDeleted?: () => void;
  onCancel?: () => void;
}

type PickerState = { kind: 'add' } | { kind: 'replace'; index: number } | null;

const DEFAULT_ANCHOR = { latitude: 39.4699, longitude: -0.3763 };
const INITIAL_CANDIDATES_PAGE = 100;
const THEMES: RouteTheme[] = ['botanica', 'cultural', 'mixta', 'sponsor'];

function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function metersBetween(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const dLat = (b.latitude - a.latitude) * 111_320;
  const dLon = (b.longitude - a.longitude) * 111_320 * Math.cos((a.latitude * Math.PI) / 180);
  return Math.hypot(dLat, dLon);
}

function stopKindLabel(kind: RouteStop['kind'], t: (key: never) => string): string {
  if (kind === 'planta') return t('routes.stopPlant' as never);
  if (kind === 'sponsor') return t('routes.stopSponsor' as never);
  return t('routes.stopPoi' as never);
}

export function RouteForm({ mode, initialRoute, onSaved, onDeleted, onCancel }: RouteFormProps) {
  const { t, lang } = useApp();
  const { position } = useLocationPermission();

  const [draft, setDraft] = useState(() => (initialRoute ? draftFromRoute(initialRoute) : createEmptyDraft()));
  const [picker, setPicker] = useState<PickerState>(null);
  const [search, setSearch] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_CANDIDATES_PAGE);
  const [candidates, setCandidates] = useState<RouteStop[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const dialogRef = useRef<HTMLDialogElement>(null);
  const itemRefs = useRef<Array<HTMLLIElement | null>>([]);
  const dragRef = useRef<{ pointerId: number; index: number } | null>(null);
  // Ancla fija al abrir el formulario: editar o quitar paradas no recarga el catálogo.
  const anchorRef = useRef(initialRoute?.start ?? position ?? DEFAULT_ANCHOR);

  useEffect(() => {
    const controller = new AbortController();
    const anchor = anchorRef.current;
    void (async () => {
      const [poisRes, treesRes, sponsorsRes] = await Promise.allSettled([
        fetchNearbyPois({ latitude: anchor.latitude, longitude: anchor.longitude, radius: 10_000, limit: 1000, lang }, controller.signal),
        fetchNearbyTrees({ latitude: anchor.latitude, longitude: anchor.longitude, radius: 10_000, limit: 2000, lang }, controller.signal),
        fetchSponsors(controller.signal),
      ]);
      if (controller.signal.aborted) return;

      const merged: RouteStop[] = [];
      if (poisRes.status === 'fulfilled') {
        for (const poi of poisRes.value) {
          merged.push({
            kind: 'poi',
            id: poi.id,
            name: poi.name,
            latitude: poi.latitude,
            longitude: poi.longitude,
            speciesId: null,
          });
        }
      }
      if (treesRes.status === 'fulfilled') {
        for (const tree of treesRes.value.trees) {
          merged.push({
            kind: 'planta',
            id: tree.id,
            name: tree.displayName,
            latitude: tree.latitude,
            longitude: tree.longitude,
            speciesId: tree.speciesId,
          });
        }
      }
      if (sponsorsRes.status === 'fulfilled') {
        for (const sponsor of sponsorsRes.value) {
          merged.push({
            kind: 'sponsor',
            id: sponsor.id,
            name: sponsor.businessName,
            latitude: sponsor.latitude,
            longitude: sponsor.longitude,
            speciesId: null,
            businessName: sponsor.businessName,
            sponsorLocation: sponsor.sponsorLocation,
          });
        }
      }

      merged.sort((a, b) => metersBetween(anchor, a) - metersBetween(anchor, b));
      setCandidates(merged);
    })();
    return () => controller.abort();
  }, [lang]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (confirmDelete && dialog && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
  }, [confirmDelete]);

  const effectiveTheme = draft.theme ?? themeFor(draft.stops);
  const reason = blockReason(draft, { requireDescription: mode === 'edit' });
  const previewPath = useMemo(() => previewPathFor(draft.stops, draft.shape), [draft.stops, draft.shape]);

  const previewRoute = useMemo<RouteDetail>(() => ({
    id: initialRoute?.id ?? 0,
    name: draft.name.trim() || t('routes.create.title'),
    theme: effectiveTheme,
    shape: draft.shape,
    lengthCategory: initialRoute?.lengthCategory ?? 'corta',
    distanceMeters: initialRoute?.distanceMeters ?? 1,
    durationSeconds: initialRoute?.durationSeconds ?? 1,
    start: draft.stops[0]
      ? { latitude: draft.stops[0].latitude, longitude: draft.stops[0].longitude }
      : (initialRoute?.start ?? DEFAULT_ANCHOR),
    description: draft.description,
    stopsCount: draft.stops.length,
    userId: initialRoute?.userId ?? null,
    origin: initialRoute?.origin ?? 'Usuario',
    stops: draft.stops,
    path: previewPath,
  }), [draft.description, draft.name, draft.shape, draft.stops, effectiveTheme, initialRoute, previewPath, t]);

  const matches = useMemo(() => {
    const excludeIdx = picker?.kind === 'replace' ? picker.index : -1;
    const chosen = new Set(
      draft.stops
        .filter((_, index) => index !== excludeIdx)
        .map((stop) => stopKey(stop)),
    );
    const query = normalizeSearch(search);
    return candidates
      .filter((candidate) => !chosen.has(stopKey(candidate)))
      .filter((candidate) => !query || normalizeSearch(candidate.name).includes(query));
  }, [candidates, draft.stops, picker, search]);

  const visibleMatches = search.trim() ? matches : matches.slice(0, visibleLimit);

  function openPicker(next: Exclude<PickerState, null>) {
    setSearch('');
    setVisibleLimit(INITIAL_CANDIDATES_PAGE);
    setPicker(next);
  }

  function handlePick(candidate: RouteStop) {
    setSubmitError('');
    setDraft((current) => {
      if (picker?.kind === 'replace') return replacePoint(current, picker.index, candidate);
      return addPoint(current, candidate);
    });
    setPicker(null);
    setSearch('');
  }

  function handleDragStart(event: ReactPointerEvent<HTMLButtonElement>, index: number) {
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragRef.current = { pointerId: event.pointerId, index };
  }

  function handleDragMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const active = dragRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    let targetIndex = active.index;
    for (let i = 0; i < draft.stops.length; i++) {
      const element = itemRefs.current[i];
      if (!element) continue;
      const rect = element.getBoundingClientRect();
      if (rect.height <= 0) continue;
      const midpoint = rect.top + rect.height / 2;
      if (i < active.index && event.clientY < midpoint) {
        targetIndex = i;
        break;
      }
      if (i > active.index && event.clientY > midpoint) {
        targetIndex = i;
      }
    }
    if (targetIndex !== active.index) {
      const from = active.index;
      dragRef.current = { pointerId: active.pointerId, index: targetIndex };
      setDraft((current) => ({ ...current, stops: moveItem(current.stops, from, targetIndex) }));
    }
  }

  function handleDragEnd(event: ReactPointerEvent<HTMLButtonElement>) {
    if (dragRef.current?.pointerId === event.pointerId) {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
      dragRef.current = null;
    }
  }

  async function handleSave() {
    if (reason !== null || saving) return;
    setSaving(true);
    setSubmitError('');
    try {
      const description = draft.description.trim()
        || t('routes.create.defaultDescription', { n: draft.stops.length });
      const payload = {
        name: draft.name.trim(),
        theme: effectiveTheme,
        description,
        stops: draft.stops,
      };
      const result = mode === 'edit' && initialRoute
        ? await saveRoute(initialRoute.id, payload)
        : await createRoute(payload);
      onSaved(result);
    } catch (error: unknown) {
      const status = error && typeof error === 'object' && 'status' in error
        ? (error as { status?: number }).status
        : undefined;
      if (isUnreachable(error) || status === undefined) {
        setSubmitError(t('routes.create.errorOffline'));
      } else if (status === 401) {
        setSubmitError(t('routes.create.errorAuth'));
      } else if (status === 409) {
        setSubmitError(t('routes.create.errorDuplicate'));
      } else if (status === 400) {
        setSubmitError(error instanceof Error && error.message ? error.message : t('routes.editError'));
      } else if (status >= 500) {
        setSubmitError(t('routes.create.errorRouting'));
      } else {
        setSubmitError(t('routes.editError'));
      }
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!initialRoute) return;
    setSaving(true);
    try {
      await removeRoute(initialRoute.id);
      onDeleted?.();
    } catch {
      setSubmitError(t('routes.editError'));
      setSaving(false);
    }
  }

  const blockMessage = reason === 'name'
    ? (mode === 'create' ? t('routes.create.needName') : t('routes.editNeedName'))
    : reason === 'description'
      ? t('routes.editNeedDescription')
      : reason === 'points'
        ? t('routes.create.needPoints')
        : reason === 'maxStops'
          ? t('routes.create.needMaxStops')
          : reason === 'duplicateAdjacent'
            ? t('routes.create.needDistinctAdjacent')
            : '';

  return (
    <div className="flex flex-col gap-4 pb-28">
      {(draft.stops.length >= 1 || mode === 'edit') && (
        <section aria-label={t('routes.preview')} className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <SectionLabel>{t('routes.preview')}</SectionLabel>
            {draft.shape === 'circular' && draft.stops.length >= 2 && (
              <span className="rounded-full bg-catalog-soft px-2.5 py-0.5 text-caption font-bold text-catalog-dark">
                {t('routes.create.circularClosed')}
              </span>
            )}
          </div>
          <div className="h-52 overflow-hidden rounded-card border border-catalog-line">
            <RouteMap route={previewRoute} />
          </div>
          <p className="text-caption text-muted">{t('routes.previewHint')}</p>
        </section>
      )}

      <div className="flex flex-col gap-2">
        <label className="text-caption font-semibold text-muted" htmlFor="route-form-name">
          {t('routes.editName')}
        </label>
        <input
          id="route-form-name"
          value={draft.name}
          onChange={(event) => {
            setSubmitError('');
            setDraft((current) => ({ ...current, name: event.target.value }));
          }}
          className="min-h-12 rounded-full border-2 border-catalog-teal bg-surface px-4 text-body text-ink focus:outline-none focus:ring-2 focus:ring-catalog-teal/30"
        />

        <label className="text-caption font-semibold text-muted" htmlFor="route-form-theme">
          {t('routes.editTheme')}
        </label>
        <select
          id="route-form-theme"
          value={effectiveTheme}
          onChange={(event) => setDraft((current) => ({ ...current, theme: event.target.value as RouteTheme }))}
          className="min-h-11 rounded-card border border-catalog-line bg-surface px-3 text-body text-ink"
        >
          {THEMES.map((value) => (
            <option key={value} value={value}>
              {t(`routes.theme.${value}`)}
            </option>
          ))}
        </select>

        <label className="text-caption font-semibold text-muted" htmlFor="route-form-desc">
          {t('routes.editDescription')}
        </label>
        <textarea
          id="route-form-desc"
          value={draft.description}
          onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))}
          className="min-h-20 rounded-card border border-catalog-line bg-surface p-3 text-body text-ink"
        />
      </div>

      <section aria-label={t('routes.stopsList')}>
        <SectionLabel>{t('routes.create.pointsLabel')}</SectionLabel>
        {draft.stops.length > 0 && (
          <ol className="mt-2 flex flex-col gap-2">
            {draft.stops.map((stop, index) => {
              const isStart = index === 0;
              const isEnd = index === draft.stops.length - 1 && draft.stops.length >= 2;
              return (
                <li
                  key={stopKey(stop)}
                  ref={(element) => { itemRefs.current[index] = element; }}
                  className="flex items-center gap-2 rounded-card border border-line bg-surface px-2.5 py-2.5 shadow-catalog-card"
                >
                  <button
                    type="button"
                    aria-label={t('routes.create.drag', { name: stop.name })}
                    style={{ touchAction: 'none' }}
                    onPointerDown={(event) => handleDragStart(event, index)}
                    onPointerMove={handleDragMove}
                    onPointerUp={handleDragEnd}
                    onPointerCancel={handleDragEnd}
                    className="grid min-h-11 min-w-8 cursor-grab place-items-center text-muted active:cursor-grabbing"
                  >
                    <GripVertical size={16} aria-hidden="true" />
                  </button>

                  {isStart ? (
                    <span
                      data-stop-role="start"
                      className="shrink-0 rounded-full bg-catalog-teal px-2.5 py-0.5 text-caption font-bold text-on-accent"
                    >
                      {t('routes.create.start')}
                    </span>
                  ) : isEnd ? (
                    <span
                      data-stop-role="end"
                      className="shrink-0 rounded-full bg-selection px-2.5 py-0.5 text-caption font-bold text-on-accent"
                    >
                      {t('routes.create.end')}
                    </span>
                  ) : (
                    <span
                      data-stop-role="intermediate"
                      className="grid size-6 shrink-0 place-items-center rounded-full bg-catalog-teal text-caption font-bold text-on-accent"
                    >
                      {index}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => openPicker({ kind: 'replace', index })}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="block truncate text-small font-bold text-ink">{stop.name}</span>
                    <span className="block text-caption text-muted">{stopKindLabel(stop.kind, t)}</span>
                  </button>

                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => setDraft((current) => ({ ...current, stops: moveItem(current.stops, index, index - 1) }))}
                    aria-label={t('routes.create.moveUp', { name: stop.name })}
                    className="min-h-11 px-1 text-muted disabled:opacity-30"
                  >
                    <ArrowUp size={15} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={index === draft.stops.length - 1}
                    onClick={() => setDraft((current) => ({ ...current, stops: moveItem(current.stops, index, index + 1) }))}
                    aria-label={t('routes.create.moveDown', { name: stop.name })}
                    className="min-h-11 px-1 text-muted disabled:opacity-30"
                  >
                    <ArrowDown size={15} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraft((current) => removeStop(current, index))}
                    aria-label={`${t('routes.removeStop')} ${stop.name}`}
                    className="grid min-h-11 min-w-9 place-items-center text-danger"
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ol>
        )}

        <button
          type="button"
          onClick={() => openPicker({ kind: 'add' })}
          className="mt-2.5 flex min-h-12 w-full items-center justify-center gap-2 rounded-card border-2 border-dashed border-catalog-line bg-catalog-soft/60 px-4 text-small font-semibold text-catalog-dark transition-colors hover:bg-catalog-soft"
        >
          <Plus size={18} aria-hidden="true" />
          {t('routes.addStop')}
        </button>
      </section>

      {picker !== null && (
        <section
          data-testid="route-picker-sheet"
          aria-label={t('routes.create.pickTitle')}
          className="fixed inset-x-0 bottom-0 z-[1200] mx-auto flex max-h-[55vh] max-w-md flex-col gap-3 rounded-t-panel border-t border-catalog-line bg-surface p-4 shadow-float"
        >
          <div className="mx-auto h-1.5 w-10 rounded-full bg-line-strong" aria-hidden="true" />
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-heading font-semibold text-ink">{t('routes.create.pickTitle')}</h2>
            <button
              type="button"
              onClick={() => setPicker(null)}
              aria-label={t('routes.create.closePicker')}
              className="grid size-11 place-items-center rounded-full bg-surface-2 text-ink"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <Input
            icon={Search}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('routes.create.search')}
            aria-label={t('routes.create.search')}
          />
          {visibleMatches.length === 0 ? (
            <p className="text-caption text-muted">{t('routes.create.noResults')}</p>
          ) : (
            <ul className="flex flex-1 flex-col gap-1.5 overflow-y-auto pb-2">
              {visibleMatches.map((candidate) => (
                <li key={stopKey(candidate)}>
                  <button
                    type="button"
                    onClick={() => handlePick(candidate)}
                    className="flex min-h-11 w-full items-center justify-between gap-2 rounded-control border border-line bg-surface px-3 py-2 text-left text-small text-ink hover:bg-catalog-soft"
                  >
                    <span className="min-w-0 flex-1 truncate font-semibold">{candidate.name}</span>
                    <span className="shrink-0 text-caption text-muted">
                      {stopKindLabel(candidate.kind, t)} · {formatDistance(metersBetween(anchorRef.current, candidate), lang)}
                    </span>
                  </button>
                </li>
              ))}
              {!search.trim() && matches.length > visibleLimit && (
                <li>
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((limit) => limit + INITIAL_CANDIDATES_PAGE)}
                    className="min-h-11 w-full rounded-control bg-catalog-soft px-3 text-small font-semibold text-catalog-dark"
                  >
                    {t('routes.showMore')}
                  </button>
                </li>
              )}
            </ul>
          )}
        </section>
      )}

      <div className="flex flex-col gap-2">
        {reason !== null && (
          <p id="route-form-status" role="status" className="text-caption text-muted">
            {blockMessage}
          </p>
        )}
        {submitError && (
          <p role="alert" className="text-small font-semibold text-danger">
            {submitError}
          </p>
        )}
        <button
          type="button"
          disabled={reason !== null || saving}
          aria-describedby={reason !== null ? 'route-form-status' : undefined}
          onClick={handleSave}
          className="min-h-12 w-full rounded-full bg-catalog-teal px-5 text-small font-bold text-on-accent shadow-raised transition active:scale-[0.98] disabled:pointer-events-none disabled:bg-line disabled:text-muted-2 disabled:shadow-none"
        >
          {saving ? t('routes.create.saving') : mode === 'create' ? t('routes.create.save') : t('routes.save')}
        </button>

        {mode === 'edit' && (
          <div className="flex flex-wrap gap-2">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="min-h-11 rounded-full bg-surface px-4 text-small font-semibold text-catalog-dark shadow-raised"
              >
                {t('routes.cancel')}
              </button>
            )}
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-surface px-4 text-small font-semibold text-danger shadow-raised"
            >
              <Trash2 size={15} aria-hidden="true" />
              {t('routes.delete')}
            </button>
          </div>
        )}
      </div>

      {confirmDelete && initialRoute && (
        <dialog
          ref={dialogRef}
          aria-labelledby="delete-route-title"
          onCancel={(event) => {
            event.preventDefault();
            setConfirmDelete(false);
          }}
          onClose={() => setConfirmDelete(false)}
          className="w-full max-w-sm rounded-card bg-surface p-5 shadow-float backdrop:bg-ink/40"
        >
          <h2 id="delete-route-title" className="font-display text-heading font-semibold text-ink">
            {t('routes.confirmDelete')}
          </h2>
          <p className="mt-2 text-small text-muted">{initialRoute.name}</p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleDelete}
              className="min-h-11 rounded-full bg-danger px-4 text-small font-bold text-on-accent disabled:opacity-60"
            >
              {t('routes.confirm')}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="min-h-11 rounded-full bg-surface-2 px-4 text-small font-semibold text-ink"
            >
              {t('routes.cancel')}
            </button>
          </div>
        </dialog>
      )}
    </div>
  );
}
