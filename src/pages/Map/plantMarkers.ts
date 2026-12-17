import L from 'leaflet';
import type { PlantPin } from '../../types/plant';

// Marcadores de plantas del mapa (F03.1). Cada planta lleva su propio icono (una
// hoja) y su nombre escrito al lado, distintos de los puntos de ubicación del
// usuario y del lugar buscado. El estilo vive en `index.css` (`.plant-pin`).

const SVG_NS = 'http://www.w3.org/2000/svg';

function leafIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M20 4C10 4 4 9 4 16c0 1.5.4 2.9 1.1 4C6.5 14 11 11 16 10c-4 2-7 5-8.5 10.5C16 20 20 13 20 4Z');
  path.setAttribute('fill', 'currentColor');
  svg.appendChild(path);
  return svg;
}

/**
 * Icono de una planta: hoja + nombre. El nombre se inserta como texto (nunca como
 * HTML) porque viene de datos abiertos externos. Las plantas sin especie asociada
 * usan una variante apagada para distinguirlas de las identificadas. Los grupos
 * del mismo tipo (RF2) llevan una pastilla con el recuento de ejemplares.
 */
export function createPlantIcon(pin: PlantPin): L.DivIcon {
  const root = document.createElement('span');
  root.className = pin.identified ? 'plant-pin' : 'plant-pin plant-pin--unidentified';

  const badge = document.createElement('span');
  badge.className = 'plant-pin__icon';
  badge.appendChild(leafIcon());

  root.append(badge);
  if (pin.count !== undefined && pin.count > 1) {
    const count = document.createElement('span');
    count.className = 'plant-pin__count';
    count.textContent = String(pin.count);
    root.append(count);
  }

  return L.divIcon({
    className: 'plant-icon',
    html: root,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function landmarkIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '14');
  svg.setAttribute('height', '14');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const lines: Array<[string, string, string, string]> = [
    ['3', '22', '21', '22'],
    ['6', '18', '6', '11'],
    ['10', '18', '10', '11'],
    ['14', '18', '14', '11'],
    ['18', '18', '18', '11'],
  ];
  for (const [x1, y1, x2, y2] of lines) {
    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('x1', x1);
    line.setAttribute('y1', y1);
    line.setAttribute('x2', x2);
    line.setAttribute('y2', y2);
    svg.appendChild(line);
  }
  const roof = document.createElementNS(SVG_NS, 'polygon');
  roof.setAttribute('points', '12 2 20 7 4 7');
  svg.appendChild(roof);
  return svg;
}

/**
 * Icono de un monumento/POI del mapa: círculo ocre con icono de monumento y,
 * si agrupa varios POIs cercanos, pastilla con el recuento.
 */
export function createPoiIcon(count = 1): L.DivIcon {
  const root = document.createElement('span');
  root.className = 'poi-pin';

  const badge = document.createElement('span');
  badge.className = 'poi-pin__icon';
  badge.appendChild(landmarkIcon());
  root.append(badge);

  if (count > 1) {
    const countEl = document.createElement('span');
    countEl.className = 'plant-pin__count';
    countEl.textContent = String(count);
    root.append(countEl);
  }

  return L.divIcon({
    className: 'poi-icon',
    html: root,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

/** Dibuja las plantas en una capa propia y devuelve la capa. `popupFor` permite
 * añadir un popup por marcador (vía cercanas: nombre y distancia) y
 * `onOpenPlant` responde al toque de un marcador: abre su ficha (F03.1) y, en
 * los grupos RF2, pinta además el área que ocupan. */
/** Pinta los marcadores en tandas de 20 por frame: con 150 iconos SVG, crearlos
 * todos en el mismo tick bloquea el hilo. Devuelve la capa ya añadida y una
 * función para cancelar los frames pendientes si se repinta antes de acabar. */
export function addPlantMarkersProgressively(
  map: L.Map,
  pins: PlantPin[],
  popupFor?: (pin: PlantPin) => string | undefined,
  onOpenPlant?: (pin: PlantPin) => boolean,
): { layer: L.LayerGroup, cancel: () => void } {
  const layer = L.layerGroup().addTo(map);
  let index = 0
  let frame = 0
  let cancelled = false
  const batch = () => {
    if (cancelled) return
    for (const pin of pins.slice(index, index + 4)) {
      const marker = L.marker([pin.latitude, pin.longitude], {
        icon: createPlantIcon(pin), title: pin.displayName, alt: pin.displayName,
      });
      const popup = popupFor?.(pin);
      if (!onOpenPlant && popup) marker.bindPopup(popup, { closeButton: false, autoPan: false });
      if (onOpenPlant) marker.on('click', () => {
        const hasFicha = onOpenPlant(pin);
        if (!hasFicha && popup) marker.bindPopup(popup, { closeButton: false, autoPan: false }).openPopup();
      });
      marker.addTo(layer);
      // Pop suave: la hoja aparece al terminar su frame.
      marker.getElement()?.classList.add('plant-pin-pop');
      index++;
    }
    if (index < pins.length) frame = requestAnimationFrame(batch);
  };
  frame = requestAnimationFrame(batch);
  return { layer, cancel: () => { cancelled = true; cancelAnimationFrame(frame); } };
}

export function addPlantMarkers(
  map: L.Map,
  pins: PlantPin[],
  popupFor?: (pin: PlantPin) => string | undefined,
  onOpenPlant?: (pin: PlantPin) => boolean,
): L.LayerGroup {
  const layer = L.layerGroup();
  for (const pin of pins) {
    const marker = L.marker([pin.latitude, pin.longitude], {
      icon: createPlantIcon(pin),
      title: pin.displayName,
      alt: pin.displayName,
    });
    const popup = popupFor?.(pin);
    if (!onOpenPlant && popup) marker.bindPopup(popup, { closeButton: false, autoPan: false });
    if (onOpenPlant) marker.on('click', () => {
      const hasFicha = onOpenPlant(pin);
      if (!hasFicha && popup) marker.bindPopup(popup, { closeButton: false, autoPan: false }).openPopup();
    });
    marker.addTo(layer);
  }
  return layer.addTo(map);
}
