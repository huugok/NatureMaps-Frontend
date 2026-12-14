export type MapType = 'normal' | 'satellite';

export interface UserPreferences {
  downloadOnlyWifi: boolean;
  seasonalFlowerNotifications: boolean;
  mapType: MapType;
  showPlantNames: boolean;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  downloadOnlyWifi: false,
  seasonalFlowerNotifications: true,
  mapType: 'normal',
  showPlantNames: true,
};

const STORAGE_KEY = 'naturemaps:user-preferences';

export function readUserPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_USER_PREFERENCES;

    const value = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      downloadOnlyWifi: typeof value.downloadOnlyWifi === 'boolean'
        ? value.downloadOnlyWifi
        : DEFAULT_USER_PREFERENCES.downloadOnlyWifi,
      seasonalFlowerNotifications: typeof value.seasonalFlowerNotifications === 'boolean'
        ? value.seasonalFlowerNotifications
        : DEFAULT_USER_PREFERENCES.seasonalFlowerNotifications,
      mapType: value.mapType === 'satellite' ? 'satellite' : 'normal',
      showPlantNames: typeof value.showPlantNames === 'boolean'
        ? value.showPlantNames
        : DEFAULT_USER_PREFERENCES.showPlantNames,
    };
  } catch {
    return DEFAULT_USER_PREFERENCES;
  }
}

export function saveUserPreferences(preferences: UserPreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Preferences still apply for this session when storage is unavailable.
  }
}

export function clearUserPreferences(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing else needs to be cleared.
  }
}
