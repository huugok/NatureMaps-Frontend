import { apiGet, apiSend } from './api';

export type SavedItemKind = 'plant' | 'place' | 'route';
export type HistoryInteraction = 'searched' | 'identified' | 'visited';

export interface SavedItemTarget {
  kind: SavedItemKind;
  itemKey: string;
  title: string;
  subtitle?: string;
  imageUrl?: string;
  speciesId?: number;
  scientificName?: string;
  groupSlug?: string;
  routeId?: number;
  latitude?: number;
  longitude?: number;
}

export interface SavedFavoriteItem extends SavedItemTarget {
  savedAt: string;
}

export interface SavedHistoryItem extends SavedItemTarget {
  interaction: HistoryInteraction;
  context?: string;
  updatedAt: string;
}

interface StoredSavedState {
  favorites: SavedFavoriteItem[];
  history: SavedHistoryItem[];
}

const STORAGE_PREFIX = 'naturemaps:saved:';
const MAX_HISTORY_ITEMS = 100;

const listeners = new Set<() => void>();

type UserKey = string | number | null | undefined;

function storageKey(userKey?: UserKey): string {
  const normalized = userKey !== undefined && userKey !== null ? String(userKey).trim() : '';
  return `${STORAGE_PREFIX}${normalized || 'guest'}`;
}

function readState(userKey?: UserKey): StoredSavedState {
  try {
    const raw = localStorage.getItem(storageKey(userKey));
    if (!raw) return { favorites: [], history: [] };
    const parsed = JSON.parse(raw) as Partial<StoredSavedState>;
    return {
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      history: Array.isArray(parsed.history) ? parsed.history : [],
    };
  } catch {
    return { favorites: [], history: [] };
  }
}

function writeState(state: StoredSavedState, userKey?: UserKey): void {
  try {
    localStorage.setItem(storageKey(userKey), JSON.stringify(state));
  } catch {
    /* localStorage puede fallar en modo privado o por cuota */
  }
  listeners.forEach((listener) => listener());
}

export function subscribeSavedItems(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key?.startsWith(STORAGE_PREFIX)) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function plantItemKey(species: { id?: number; scientificName: string }): string {
  if (species.id !== undefined) return `plant:${species.id}`;
  const slug = species.scientificName.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');
  return `plant:sci:${slug}`;
}

export function poiItemKey(name: string, id?: number): string {
  if (id !== undefined && id > 0) return `place:poi:${id}`;
  const slug = name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');
  return `place:poi:${slug}`;
}

export function greenAreaItemKey(groupSlug: string): string {
  return `place:area:${groupSlug}`;
}

export function routeItemKey(routeId: number): string {
  return `route:${routeId}`;
}

export function getFavorites(userKey?: UserKey): SavedFavoriteItem[] {
  return readState(userKey).favorites;
}

export function getHistory(userKey?: UserKey): SavedHistoryItem[] {
  return readState(userKey).history;
}

export function isFavoriteItem(kind: SavedItemKind, itemKey: string, userKey?: UserKey): boolean {
  return readState(userKey).favorites.some((item) => item.kind === kind && item.itemKey === itemKey);
}

export function toggleFavoriteItem(target: SavedItemTarget, userKey?: UserKey): boolean {
  const current = readState(userKey);
  const exists = current.favorites.some(
    (item) => item.kind === target.kind && item.itemKey === target.itemKey,
  );
  if (exists) {
    const favorites = current.favorites.filter(
      (item) => !(item.kind === target.kind && item.itemKey === target.itemKey),
    );
    writeState({ ...current, favorites }, userKey);
    void apiSend('DELETE', `/me/favorites/${encodeURIComponent(target.kind)}/${encodeURIComponent(target.itemKey)}`).catch(() => undefined);
    return false;
  }
  const entry: SavedFavoriteItem = { ...target, savedAt: new Date().toISOString() };
  const favorites = [entry, ...current.favorites];
  writeState({ ...current, favorites }, userKey);
  void apiSend('PUT', '/me/favorites', entry).catch(() => undefined);
  return true;
}

export function removeFavoriteItem(kind: SavedItemKind, itemKey: string, userKey?: UserKey): void {
  const current = readState(userKey);
  const favorites = current.favorites.filter(
    (item) => !(item.kind === kind && item.itemKey === itemKey),
  );
  if (favorites.length === current.favorites.length) return;
  writeState({ ...current, favorites }, userKey);
  void apiSend('DELETE', `/me/favorites/${encodeURIComponent(kind)}/${encodeURIComponent(itemKey)}`).catch(() => undefined);
}

export function recordHistoryItem(
  target: SavedItemTarget & { interaction: HistoryInteraction; context?: string },
  userKey?: UserKey,
): void {
  const current = readState(userKey);
  const entry: SavedHistoryItem = {
    ...target,
    updatedAt: new Date().toISOString(),
  };
  const filtered = current.history.filter(
    (item) => !(item.kind === target.kind && item.itemKey === target.itemKey),
  );
  const history = [entry, ...filtered].slice(0, MAX_HISTORY_ITEMS);
  writeState({ ...current, history }, userKey);
  void apiSend('POST', '/me/history', entry).catch(() => undefined);
}

export function removeHistoryItem(kind: SavedItemKind, itemKey: string, userKey?: UserKey): void {
  const current = readState(userKey);
  const history = current.history.filter(
    (item) => !(item.kind === kind && item.itemKey === itemKey),
  );
  if (history.length === current.history.length) return;
  writeState({ ...current, history }, userKey);
  void apiSend('DELETE', `/me/history/${encodeURIComponent(kind)}/${encodeURIComponent(itemKey)}`).catch(() => undefined);
}

export function clearHistoryItems(userKey?: UserKey): void {
  const current = readState(userKey);
  if (current.history.length === 0) return;
  writeState({ ...current, history: [] }, userKey);
  void apiSend('DELETE', '/me/history').catch(() => undefined);
}

export async function syncSavedFromBackend(userKey?: UserKey): Promise<void> {
  if (!userKey) return;
  try {
    const remote = await apiGet<Partial<StoredSavedState>>('/me/saved');
    const local = readState(userKey);

    const favMap = new Map<string, SavedFavoriteItem>();
    for (const item of [...(remote.favorites ?? []), ...local.favorites]) {
      const id = `${item.kind}:${item.itemKey}`;
      const existing = favMap.get(id);
      if (!existing || item.savedAt > existing.savedAt) favMap.set(id, item);
    }

    const histMap = new Map<string, SavedHistoryItem>();
    for (const item of [...(remote.history ?? []), ...local.history]) {
      const id = `${item.kind}:${item.itemKey}`;
      const existing = histMap.get(id);
      if (!existing || item.updatedAt > existing.updatedAt) histMap.set(id, item);
    }

    writeState({
      favorites: [...favMap.values()].sort((a, b) => b.savedAt.localeCompare(a.savedAt)),
      history: [...histMap.values()]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, MAX_HISTORY_ITEMS),
    }, userKey);
  } catch {
    /* Sin conexión o endpoint aún no disponible en backend: se conservan los datos locales */
  }
}
