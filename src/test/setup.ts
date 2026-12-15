import '@testing-library/jest-dom/vitest'

// jsdom no ejecuta animation frames: en tests los marcadores se pintan al
// instante para que las aserciones los encuentren sin avanzar frames.
globalThis.requestAnimationFrame = (callback: FrameRequestCallback) => {
  callback(performance.now());
  return 0;
};
globalThis.cancelAnimationFrame = () => {};

// La lista de especies se guarda en memoria entre pantallas; cada test empieza sin ella.
import { beforeEach } from 'vitest'
import { clearSpeciesListCache } from '../services/ficha'
beforeEach(() => clearSpeciesListCache())
