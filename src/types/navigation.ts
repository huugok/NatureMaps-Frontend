import type { ComponentType } from 'react';

export type TabId = 'inicio' | 'mapa' | 'escanear' | 'rutas' | 'ajustes';

export interface TabConfig {
  id: TabId;
  label: string;
  icon: ComponentType<{ size?: number; className?: string; strokeWidth?: number; filled?: boolean }>;
  ariaLabel: string;
  badge?: string | number | boolean;
}

