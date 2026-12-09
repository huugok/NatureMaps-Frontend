import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowUp, Flag, GripVertical, MapPin, Plus, Search, X } from 'lucide-react';
import { useLocationPermission } from '../../components/Location';
import { Page } from '../../components/Page';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { SectionLabel } from '../../components/ui/SectionLabel';
import { useApp } from '../../context/useApp';
import { fetchNearbyTrees } from '../../services/nearby';
import { isUnreachable } from '../../services/offlineError';
import { fetchNearbyPois } from '../../services/pois';
import { createRoute } from '../../services/routes';
import type { RouteDetail, RouteStop, RouteTheme } from '../../services/routes';
import { fetchSponsors } from '../../services/sponsors';
import { RouteMap } from '../RouteDetail/RouteMap';
import {
  addPoint,
  blockReason,
  createEmptyDraft,
  moveItem,
  removeStop,
  routePoints,
  stopKey,
  themeFor,
} from './draft';

type PickerTarget = 'start' | 'end' | 'stop' | null;

const DEFAULT_ANCHOR = { latitude: 39.4699, longitude: -0.3763 };
const MAX_VISIBLE_CANDIDATES = 20;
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

export function RouteCreate() {
  const { t, lang } = useApp();
  const navigate = useNavigate();
  const { position } = useLocationPermission();

  const [draft, setDraft] = useState(createEmptyDraft);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const [search, setSearch] = useState('');
  const [candidates, setCandidates] = useState<RouteStop[]>([]);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const itemRefs = useRef<Array<HTMLLIElement | null>>([]);
  const dragRef = useRef<{ pointerId: number; index: number } | null>(null);

  const anchorLat = draft.start?.latitude ?? position?.latitude ?? DEFAULT_ANCHOR.latitude;
  const anchorLon = draft.start?.longitude ?? position?.longitude ?? DEFAULT_ANCHOR.longitude;

  useEffect(() => {
    const controller = new AbortController();
    const anchor = { latitude: anchorLat, longitude: anchorLon };
    void (async () => {
      const [poisRes, treesRes, sponsorsRes] = await Promise.allSettled([
        fetchNearbyPois({ latitude: anchorLat, longitude: anchorLon, radius: 3000, limit: 400, lang }, controller.signal),
        fetchNearbyTrees({ latitude: anchorLat, longitude: anchorLon, radius: 1500, limit: 1000, lang }, controller.signal),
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
  }, [anchorLat, anchorLon, lang]);

  const points = useMemo(() => routePoints(draft), [draft]);
  const effectiveTheme = draft.theme ?? themeFor(points);
  const reason = blockReason(draft);

  const available = useMemo(() => {
    const chosen = new Set(points.map((point) => stopKey(point)));
    const query = normalizeSearch(search);
    return candidates
      .filter((candidate) => !chosen.has(stopKey(candidate)))
      .filter((candidate) => !query || normalizeSearch(candidate.name).includes(query))
      .slice(0, MAX_VISIBLE_CANDIDATES);
  }, [candidates, points, search]);

  const previewRoute = useMemo<RouteDetail>(() => ({
    id: 0,
    name: draft.name.trim() || t('routes.create.title'),
    theme: effectiveTheme,
    shape: 'lineal',
    lengthCategory: 'corta',
    distanceMeters: 1,
    durationSeconds: 1,
    start: draft.start ?? points[0] ?? DEFAULT_ANCHOR,
    description: '',
    stopsCount: points.length,
    userId: null,
    origin: 'Usuario',
    stops: points,
    path: points.length >= 2 ? points.map(({ latitude, longitude }) => ({ latitude, longitude })) : [],
  }), [draft.name, draft.start, effectiveTheme, points, t]);

  function openPicker(target: Exclude<PickerTarget, null>) {
    setSearch('');
    setPickerTarget((current) => (current === target ? null : target));
  }

  function handleSelectCandidate(candidate: RouteStop) {
    setSubmitError('');
    setDraft((current) => {
      if (pickerTarget === 'start') return { ...current, start: candidate };
      if (pickerTarget === 'end') return { ...current, end: candidate };
      return addPoint(current, candidate);
    });
    setPickerTarget(null);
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
        || t('routes.create.defaultDescription', { n: points.length });
      const created = await createRoute({
        name: draft.name.trim(),
        theme: effectiveTheme,
        description,
        stops: points,
      });
      navigate(`/rutas/${created.id}`, { replace: true });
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

  const blockMessage = reason === 'name'
    ? t('routes.create.needName')
    : reason === 'points'
      ? t('routes.create.needPoints')
      : reason === 'maxStops'
        ? t('routes.create.needMaxStops')
        : reason === 'duplicateAdjacent'
          ? t('routes.create.needDistinctAdjacent')
          : '';

  return (
    <Page title={t('routes.create.title')} back>
      <div className="flex flex-col gap-4 pb-6">
        <div className="flex flex-col gap-2">
          <label className="text-caption font-semibold text-muted" htmlFor="create-route-name">
            {t('routes.editName')}
          </label>
          <input
            id="create-route-name"
            value={draft.name}
            onChange={(event) => {
              setSubmitError('');
              setDraft((current) => ({ ...current, name: event.target.value }));
            }}
            className="min-h-11 rounded-control border border-line bg-surface px-3 text-body text-ink"
          />

          <label className="text-caption font-semibold text-muted" htmlFor="create-route-theme">
            {t('routes.editTheme')}
          </label>
          <select
            id="create-route-theme"
            value={effectiveTheme}
            onChange={(event) => setDraft((current) => ({ ...current, theme: event.target.value as RouteTheme }))}
            className="min-h-11 rounded-control border border-line bg-surface px-3 text-body text-ink"
          >
            {THEMES.map((value) => (
              <option key={value} value={value}>
                {t(`routes.theme.${value}`)}
              </option>
            ))}
          </select>

          <label className="text-caption font-semibold text-muted" htmlFor="create-route-desc">
            {t('routes.editDescription')}
          </label>
          <textarea
            id="create-route-desc"
            value={draft.description}
            onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))}
            className="min-h-20 rounded-control border border-line bg-surface p-3 text-body text-ink"
          />
        </div>

        {/* Bloque de Inicio: icono circular distinto del de Fin */}
        <section
          data-testid="route-start-slot"
          aria-label={t('routes.create.start')}
          className="flex items-center gap-3 rounded-card border border-line bg-surface p-3 shadow-raised"
        >
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-on-accent"
          >
            <MapPin size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <Badge>{t('routes.create.start')}</Badge>
            <p className="mt-1 truncate text-small font-semibold text-ink">
              {draft.start ? draft.start.name : t('routes.create.chooseStart')}
            </p>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={() => openPicker('start')}>
            {draft.start ? t('routes.create.change') : t('routes.create.chooseStart')}
          </Button>
          {draft.start && (
            <button
              type="button"
              onClick={() => setDraft((current) => ({ ...current, start: null }))}
              aria-label={`${t('routes.create.clear')} ${t('routes.create.start')}`}
              className="min-h-11 px-2 text-caption font-semibold text-danger"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </section>

        {/* Paradas intermedias numeradas 1..n con arrastre por Pointer Events y subir/bajar */}
        <section aria-label={t('routes.stopsList')}>
          <div className="flex items-center justify-between gap-2">
            <SectionLabel>{t('routes.stopsList')}</SectionLabel>
            <Button type="button" variant="secondary" size="sm" icon={Plus} onClick={() => openPicker('stop')}>
              {t('routes.addStop')}
            </Button>
          </div>
          {draft.stops.length > 0 && (
            <ol className="mt-2 flex flex-col gap-2">
              {draft.stops.map((stop, index) => (
                <li
                  key={stopKey(stop)}
                  ref={(element) => { itemRefs.current[index] = element; }}
                  className="flex items-center gap-2 rounded-control border border-line bg-surface px-2 py-2 text-small"
                >
                  <button
                    type="button"
                    aria-label={t('routes.create.drag', { name: stop.name })}
                    style={{ touchAction: 'none' }}
                    onPointerDown={(event) => handleDragStart(event, index)}
                    onPointerMove={handleDragMove}
                    onPointerUp={handleDragEnd}
                    onPointerCancel={handleDragEnd}
                    className="grid min-h-11 min-w-9 cursor-grab place-items-center text-muted active:cursor-grabbing"
                  >
                    <GripVertical size={16} aria-hidden="true" />
                  </button>
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-caption font-bold text-on-accent">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {stop.name}
                    <span className="ml-2 text-caption text-muted">{stopKindLabel(stop.kind, t)}</span>
                  </span>
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => setDraft((current) => ({ ...current, stops: moveItem(current.stops, index, index - 1) }))}
                    aria-label={t('routes.create.moveUp', { name: stop.name })}
                    className="min-h-11 px-1.5 text-muted disabled:opacity-30"
                  >
                    <ArrowUp size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={index === draft.stops.length - 1}
                    onClick={() => setDraft((current) => ({ ...current, stops: moveItem(current.stops, index, index + 1) }))}
                    aria-label={t('routes.create.moveDown', { name: stop.name })}
                    className="min-h-11 px-1.5 text-muted disabled:opacity-30"
                  >
                    <ArrowDown size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraft((current) => removeStop(current, index))}
                    aria-label={`${t('routes.removeStop')} ${stop.name}`}
                    className="min-h-11 px-2 text-caption font-semibold text-danger"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Bloque de Fin: rombo/bandera rojo diferenciado visualmente del Inicio */}
        <section
          data-testid="route-end-slot"
          aria-label={t('routes.create.end')}
          className="flex items-center gap-3 rounded-card border border-line bg-surface p-3 shadow-raised"
        >
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-control bg-danger text-on-accent"
          >
            <Flag size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <span className="inline-flex self-start rounded-full bg-danger/15 px-2.5 py-1 text-caption font-bold tracking-wide text-danger">
              {t('routes.create.end')}
            </span>
            <p className="mt-1 truncate text-small font-semibold text-ink">
              {draft.end ? draft.end.name : t('routes.create.chooseEnd')}
            </p>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={() => openPicker('end')}>
            {draft.end ? t('routes.create.change') : t('routes.create.chooseEnd')}
          </Button>
          {draft.end && (
            <button
              type="button"
              onClick={() => setDraft((current) => ({ ...current, end: null }))}
              aria-label={`${t('routes.create.clear')} ${t('routes.create.end')}`}
              className="min-h-11 px-2 text-caption font-semibold text-danger"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </section>

        {/* Buscador de candidatos (POIs, árboles y patrocinadores) */}
        {pickerTarget !== null && (
          <section aria-label={t('routes.stopHint')} className="flex flex-col gap-2 rounded-card border border-line bg-surface-2 p-3">
            <Input
              icon={Search}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('routes.create.search')}
              aria-label={t('routes.create.search')}
            />
            {available.length === 0 ? (
              <p className="text-caption text-muted">{t('routes.create.noResults')}</p>
            ) : (
              <ul className="flex max-h-60 flex-col gap-1 overflow-y-auto">
                {available.map((candidate) => (
                  <li key={stopKey(candidate)}>
                    <button
                      type="button"
                      onClick={() => handleSelectCandidate(candidate)}
                      className="flex min-h-11 w-full items-center justify-between gap-2 rounded-control bg-surface px-3 py-2 text-left text-small text-ink hover:bg-accent-soft"
                    >
                      <span className="min-w-0 flex-1 truncate">{candidate.name}</span>
                      <span className="shrink-0 text-caption text-muted">{stopKindLabel(candidate.kind, t)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Vista previa sobre el mapa */}
        {points.length >= 1 && (
          <section aria-label={t('routes.preview')} className="flex flex-col gap-1">
            <SectionLabel>{t('routes.preview')}</SectionLabel>
            <div className="h-52 overflow-hidden rounded-card border border-line">
              <RouteMap route={previewRoute} />
            </div>
            <p className="text-caption text-muted">{t('routes.previewHint')}</p>
          </section>
        )}

        {/* Aviso de bloqueo y acción Guardar */}
        <div className="flex flex-col gap-2">
          {reason !== null && (
            <p id="route-create-status" role="status" className="text-caption text-muted">
              {blockMessage}
            </p>
          )}
          {submitError && (
            <p role="alert" className="text-small font-semibold text-danger">
              {submitError}
            </p>
          )}
          <Button
            type="button"
            block
            disabled={reason !== null || saving}
            aria-describedby={reason !== null ? 'route-create-status' : undefined}
            onClick={handleSave}
          >
            {saving ? t('routes.create.saving') : t('routes.create.save')}
          </Button>
        </div>
      </div>
    </Page>
  );
}
