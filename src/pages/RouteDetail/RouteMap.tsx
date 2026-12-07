import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { StopProgressState } from '../../services/routeProgress';
import type { RouteDetail, RouteStop } from '../../services/routes';
import { addRouteOverlay, fitRouteBounds } from '../Map/routeOverlay';
import { addOfflineTileLayer } from '../Map/offlineTileLayer';

// Mapa de la ficha de ruta: el recorrido (`path`, ya guardado en BD) como
// polilínea y las paradas con los mismos puntos que usa el mapa principal (las
// plantas, con su icono de hoja, se pulsan y abren su ficha). Se pinta al
// montar y se limpia al desmontar; sin interacción con el catálogo: es solo
// presentación.

export interface RouteMapProps {
  route: RouteDetail;
  /** Responde al toque de una parada (abre su ficha). */
  onOpenStop?: (stop: RouteStop) => void;
  /** Estado de progreso por índice de parada (descubierta, activa o pendiente). */
  stopStates?: StopProgressState[];
}

export function RouteMap({ route, onOpenStop, stopStates }: RouteMapProps) {
  const mapElementRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const stopStatesKey = stopStates ? stopStates.join(',') : '';
  const stableStopStates = useMemo(
    () => (stopStatesKey ? (stopStatesKey.split(',') as StopProgressState[]) : undefined),
    [stopStatesKey],
  );

  useEffect(() => {
    const element = mapElementRef.current;
    if (!element) return;

    const map = L.map(element, {
      zoomControl: false,
      attributionControl: true,
    });
    mapRef.current = map;
    addOfflineTileLayer(map);
    fitRouteBounds(map, route);

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [route]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (layerRef.current) {
      layerRef.current.remove();
      layerRef.current = null;
    }
    const layer = addRouteOverlay(map, route, { onOpenStop, stopStates: stableStopStates });
    layerRef.current = layer;
    return () => {
      layer.remove();
      layerRef.current = null;
    };
  }, [route, onOpenStop, stableStopStates]);

  return <div ref={mapElementRef} className="h-full w-full" role="img" aria-label={route.name} />;
}
