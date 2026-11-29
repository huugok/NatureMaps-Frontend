import { afterEach, describe, expect, it, vi } from 'vitest';
import { savedRoute } from '../test/routeOfflineFixtures';
import { createMemoryRouteStore, setOfflineRouteStore } from './offlineRouteStorage';
import { fetchRouteDetail, fetchRouteList, RouteUnavailableOfflineError } from './routes';
import { getSpeciesDetail } from './ficha';

afterEach(() => { vi.unstubAllGlobals(); setOfflineRouteStore(); });

describe('lectura de rutas y fichas guardadas', () => {
  async function prepare() {
    const store = createMemoryRouteStore();
    setOfflineRouteStore(store);
    await store.put(savedRoute());
    return store;
  }

  it('abre catálogo, geometría y fichas sin red', async () => {
    await prepare();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    expect((await fetchRouteList())[0]!.id).toBe(7);
    expect((await fetchRouteDetail(7)).path).toHaveLength(2);
    expect((await getSpeciesDetail(5, 'es')).content).toBe('Ficha del naranjo.');
  });

  it('recuerda tarjetas sin descargar sus fichas y las conserva tras borrar una descarga', async () => {
    const store = await prepare();
    const first = savedRoute().packet.route;
    const other = { ...first, id: 9, name: 'Ruta sin descargar' };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ routes: [first, other] }))));
    expect(await fetchRouteList()).toHaveLength(2);
    const catalog = await store.catalog();
    expect(catalog[1]).not.toHaveProperty('stops');
    expect(catalog[1]).not.toHaveProperty('path');
    expect(await store.get(9)).toBeUndefined();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    expect((await fetchRouteList()).map((route) => route.id)).toEqual([7, 9]);
    await expect(fetchRouteDetail(9)).rejects.toBeInstanceOf(RouteUnavailableOfflineError);
    await store.delete(7);
    expect((await fetchRouteList()).map((route) => route.id)).toEqual([7, 9]);
    await expect(fetchRouteDetail(7)).rejects.toBeInstanceOf(RouteUnavailableOfflineError);
  });

  it('un fallo al recordar el catálogo no impide consultarlo con red', async () => {
    const store = await prepare();
    vi.spyOn(store, 'saveCatalog').mockRejectedValue(new Error('quota exceeded'));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ routes: [savedRoute().packet.route] }))));
    expect((await fetchRouteList())[0]!.id).toBe(7);
  });

  it('un 5xx permite leer la copia, un 404 sigue siendo un error', async () => {
    await prepare();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 503 })));
    expect((await fetchRouteDetail(7)).id).toBe(7);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 404 })));
    await expect(fetchRouteDetail(7)).rejects.toMatchObject({ status: 404 });
    await expect(getSpeciesDetail(5, 'es')).rejects.toThrow();
  });

  it('no oculta la cancelación con una copia descargada', async () => {
    await prepare();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('Aborted', 'AbortError')));
    await expect(fetchRouteDetail(7)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('borrar una ruta elimina su contenido sin afectar otra ruta con las mismas imágenes', async () => {
    const store = await prepare();
    const second = savedRoute(8);
    second.images = [{ url: 'https://example.test/shared.png', blob: new Blob(['shared']) }];
    await store.put({ ...savedRoute(7), images: second.images });
    await store.put(second);
    await store.delete(7);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(fetchRouteDetail(7)).rejects.toThrow();
    expect((await fetchRouteDetail(8)).id).toBe(8);
    expect((await store.get(8))!.images[0]!.blob.size).toBe(6);
  });
});
