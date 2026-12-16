import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/useAuth';
import {
  clearHistoryItems,
  getFavorites,
  getHistory,
  isFavoriteItem,
  recordHistoryItem,
  removeFavoriteItem,
  removeHistoryItem,
  subscribeSavedItems,
  toggleFavoriteItem,
} from '../services/savedItems';
import type {
  HistoryInteraction,
  SavedFavoriteItem,
  SavedHistoryItem,
  SavedItemKind,
  SavedItemTarget,
} from '../services/savedItems';

export function useSavedItems() {
  const { user } = useAuth();
  const userKey = user?.id ?? null;

  const [favorites, setFavorites] = useState<SavedFavoriteItem[]>(() => getFavorites(userKey));
  const [history, setHistory] = useState<SavedHistoryItem[]>(() => getHistory(userKey));

  useEffect(() => {
    const refresh = () => {
      setFavorites(getFavorites(userKey));
      setHistory(getHistory(userKey));
    };
    refresh();
    return subscribeSavedItems(refresh);
  }, [userKey]);

  const isFavorite = useCallback(
    (kind: SavedItemKind, itemKey: string) => isFavoriteItem(kind, itemKey, userKey),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userKey, favorites],
  );

  const toggleFavorite = useCallback(
    (target: SavedItemTarget) => toggleFavoriteItem(target, userKey),
    [userKey],
  );

  const removeFavorite = useCallback(
    (kind: SavedItemKind, itemKey: string) => removeFavoriteItem(kind, itemKey, userKey),
    [userKey],
  );

  const recordHistory = useCallback(
    (target: SavedItemTarget & { interaction: HistoryInteraction; context?: string }) =>
      recordHistoryItem(target, userKey),
    [userKey],
  );

  const removeHistory = useCallback(
    (kind: SavedItemKind, itemKey: string) => removeHistoryItem(kind, itemKey, userKey),
    [userKey],
  );

  const clearHistory = useCallback(
    () => clearHistoryItems(userKey),
    [userKey],
  );

  return {
    favorites,
    history,
    isFavorite,
    toggleFavorite,
    removeFavorite,
    recordHistory,
    removeHistory,
    clearHistory,
  };
}
