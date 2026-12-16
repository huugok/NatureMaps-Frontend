import '@testing-library/jest-dom/vitest'

// jsdom no ejecuta animation frames: en tests los marcadores se pintan al
// instante para que las aserciones los encuentren sin avanzar frames.
globalThis.requestAnimationFrame = (callback: FrameRequestCallback) => {
  callback(performance.now());
  return 0;
};
globalThis.cancelAnimationFrame = () => {};

// Las cachés de catálogos se guardan en memoria entre pantallas; cada test empieza sin ellas.
import { beforeEach } from 'vitest'
import { clearSpeciesListCache } from '../services/ficha'
import { resetGreenAreasCache } from '../services/greenAreas'
import { resetEditorialCache } from '../services/editorial'
import { resetNearbyPoisCache } from '../services/pois'
beforeEach(() => {
  clearSpeciesListCache()
  resetGreenAreasCache()
  resetEditorialCache()
  resetNearbyPoisCache()
})
