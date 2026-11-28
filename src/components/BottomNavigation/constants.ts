import type { TabConfig } from '../../types/navigation';
import {
  HomeNavIcon,
  MapNavIcon,
  CameraNavIcon,
  RoutesNavIcon,
  SettingsNavIcon,
} from './icons';

export const DEFAULT_TABS: TabConfig[] = [
  {
    id: 'inicio',
    label: 'Inicio',
    icon: HomeNavIcon,
    ariaLabel: 'Ir a Inicio',
  },
  {
    id: 'mapa',
    label: 'Mapa',
    icon: MapNavIcon,
    ariaLabel: 'Ver Mapa de especies y árboles',
  },
  {
    id: 'escanear',
    label: 'Escanear',
    icon: CameraNavIcon,
    ariaLabel: 'Escanear e identificar especie con la cámara',
  },
  {
    id: 'rutas',
    label: 'Rutas',
    icon: RoutesNavIcon,
    ariaLabel: 'Ver Rutas botánicas y culturales',
  },
  {
    id: 'ajustes',
    label: 'Ajustes',
    icon: SettingsNavIcon,
    ariaLabel: 'Abrir ajustes',
  },
];

