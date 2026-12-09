import { mkdirSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const SCREENSHOT_DIR = 'artifacts/playwright';
const API_URL = process.env.VITE_API_URL ?? 'http://localhost:3000';

type RouteBaselineEntry = { id: number; name: string };

async function loginAsDemoTeacher(page: Page) {
  await page.goto('/login/academico');
  await page.locator('input[name="email"]').fill('profe@naturemaps.test');
  await page.locator('input[name="password"]').fill('naturemaps');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 });
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isE2ERouteName(name: string): boolean {
  return name.startsWith('E2E Ruta PA-A') || name.startsWith('E2E Paseo Turia');
}

test.describe('Creación manual de rutas y catálogo (E2E)', () => {
  let suiteBaseline: RouteBaselineEntry[] | null = null;
  let createdRouteIds: number[] = [];
  let pendingExtracts: Array<Promise<void>> = [];

  test.beforeAll(() => {
    mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test.beforeEach(async ({ page }) => {
    createdRouteIds = [];
    pendingExtracts = [];

    page.on('response', (res) => {
      if (res.request().method() !== 'POST' || res.status() !== 201) return;
      try {
        if (!new URL(res.url()).pathname.endsWith('/routes')) return;
      } catch {
        return;
      }
      pendingExtracts.push((async () => {
        try {
          const body = await res.json() as { id?: unknown };
          if (typeof body?.id === 'number') createdRouteIds.push(body.id);
        } catch {
          // respuesta sin JSON válido
        }
      })());
    });

    await loginAsDemoTeacher(page);

    const listRes = await page.request.get(`${API_URL}/routes`);
    expect(listRes.ok()).toBe(true);
    const data = await listRes.json() as { routes: Array<{ id: number; name: string }> };
    if (suiteBaseline === null) {
      suiteBaseline = data.routes.map(({ id, name }) => ({ id, name }));
    }
  });

  test.afterEach(async ({ page }) => {
    await Promise.all(pendingExtracts);
    for (const id of new Set(createdRouteIds)) {
      const delRes = await page.request.delete(`${API_URL}/routes/${id}`);
      if (delRes.status() !== 404) {
        expect([200, 204]).toContain(delRes.status());
      }
    }
  });

  test.afterAll(async ({ playwright }) => {
    expect(suiteBaseline).not.toBeNull();
    const api = await playwright.request.newContext({ baseURL: API_URL });
    try {
      const loginRes = await api.post('/auth/login', {
        data: { email: 'profe@naturemaps.test', password: 'naturemaps' },
      });
      expect(loginRes.ok()).toBe(true);

      const listRes = await api.get('/routes');
      expect(listRes.ok()).toBe(true);
      const data = await listRes.json() as { routes: Array<{ id: number; name: string }> };
      const after = data.routes.map(({ id, name }) => ({ id, name }));

      expect(after.filter((route) => isE2ERouteName(route.name))).toEqual([]);
      expect(after).toHaveLength(suiteBaseline!.length);
      expect(after).toEqual(suiteBaseline);
    } finally {
      await api.dispose();
    }
  });

  test('PA (a): sin selector Tema, validación progresiva, rebloqueo al quitar punto y guardado real (201)', async ({ page }) => {
    await page.goto('/rutas/nueva');

    await expect(page.getByLabel('Tema')).toHaveCount(0);

    const saveBtn = page.getByRole('button', { name: 'Guardar ruta' });
    await expect(saveBtn).toBeDisabled();
    await expect(page.getByRole('status')).toHaveText('Ponle un nombre a la ruta para poder guardarla.');

    const routeName = `E2E Ruta PA-A ${Date.now()}`;
    await page.getByLabel('Nombre de la ruta').fill(routeName);
    await expect(saveBtn).toBeDisabled();
    await expect(page.getByRole('status')).toHaveText('Añade inicio y fin: la ruta necesita al menos 2 puntos.');

    const sheet = page.getByTestId('route-picker-sheet');
    const pickByText = async (text: string): Promise<string> => {
      await page.getByRole('button', { name: 'Añadir parada' }).click();
      await expect(sheet).toBeVisible();
      await expect(sheet.getByRole('textbox')).toHaveCount(0);
      const btn = sheet.locator('ul li button').filter({ hasText: text }).first();
      await expect(btn).toBeVisible();
      const title = (await btn.locator('span').first().textContent())?.trim() ?? text;
      await btn.click();
      return title;
    };

    // Primer punto
    await pickByText('Casa Consistorial');
    await expect(saveBtn).toBeDisabled();

    // Segundo punto
    const secondName = await pickByText('Palmito');
    await expect(saveBtn).toBeEnabled();
    await expect(page.getByRole('status')).toHaveCount(0);

    // Quitar uno de los 2 vuelve a bloquear Guardar
    await page.getByRole('button', { name: new RegExp(`^Quitar parada ${escapeRegExp(secondName)}$`) }).click();
    await expect(saveBtn).toBeDisabled();
    await expect(page.getByRole('status')).toHaveText('Añade inicio y fin: la ruta necesita al menos 2 puntos.');

    // Re-añadir segundo punto, comprobar preview lineal y cambiar a Circular antes de guardar (POST /routes -> 201 -> /rutas/:id)
    await pickByText('Palmito');
    await expect(saveBtn).toBeEnabled();

    const linealRadio = page.getByRole('radio', { name: 'Lineal' });
    const circularRadio = page.getByRole('radio', { name: 'Circular' });
    await expect(linealRadio).toHaveAttribute('aria-checked', 'true');
    const previewPath = page.locator('.leaflet-overlay-pane svg path').first();
    await expect(previewPath).toBeVisible();
    expect(((await previewPath.getAttribute('d'))?.match(/[ML]/g) ?? []).length).toBe(2);

    await circularRadio.click();
    await expect(circularRadio).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByText('Recorrido circular cerrado')).toBeVisible();
    await expect.poll(async () => ((await previewPath.getAttribute('d'))?.match(/[ML]/g) ?? []).length).toBe(3);

    const postPromise = page.waitForResponse((res) => res.url().endsWith('/routes') && res.request().method() === 'POST');
    await saveBtn.click();
    const postRes = await postPromise;
    expect(postRes.status()).toBe(201);
    const createdBody = await postRes.json() as { shape?: string };
    expect(createdBody.shape).toBe('circular');
    await expect(page).toHaveURL(/\/rutas\/\d+$/, { timeout: 30_000 });
    await expect(page.getByRole('heading', { name: routeName })).toBeVisible();
    await expect(page.getByText('Circular', { exact: true })).toBeVisible();
  });

  test('PA (b): sin campo de búsqueda y >20 candidatas con Ver más, Inicio/Fin diferenciados, drag, renumeración, preview, recarga y catálogo', async ({ page }) => {
    await page.goto('/rutas/nueva');

    await expect(page.getByLabel('Tema')).toHaveCount(0);

    // Vigilar que durante la edición NO se llama a POST /routes ni a Valhalla
    let networkSaveCalls = 0;
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().includes('/routes')) networkSaveCalls++;
    });

    const routeName = `E2E Paseo Turia ${Date.now()}`;
    await page.getByLabel('Nombre de la ruta').fill(routeName);

    // Panel inferior sin buscador, >20 candidatas reales y paginación Ver más
    await page.getByRole('button', { name: 'Añadir parada' }).click();
    const sheet = page.getByTestId('route-picker-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('textbox')).toHaveCount(0);
    await expect.poll(async () => sheet.locator('ul li button').count(), { timeout: 30_000 }).toBeGreaterThan(20);

    const initialCount = await sheet.locator('ul li button').count();
    const verMas = sheet.getByRole('button', { name: 'Ver más' });
    await expect(verMas).toBeVisible();
    await verMas.click();
    await expect.poll(async () => sheet.locator('ul li button').count()).toBeGreaterThan(initialCount);

    // Elegir Inicio, Fin y dos intermedias de la lista completa sin filtrar
    const pickByText = async (text: string): Promise<string> => {
      if (!(await sheet.isVisible())) {
        await page.getByRole('button', { name: 'Añadir parada' }).click();
        await expect(sheet).toBeVisible();
      }
      const btn = sheet.locator('ul li button').filter({ hasText: text }).first();
      await expect(btn).toBeVisible();
      const title = (await btn.locator('span').first().textContent())?.trim() ?? text;
      await btn.click();
      return title;
    };

    const startName = await pickByText('Casa Consistorial');
    const endName = await pickByText('Palmito');
    const stopA = await pickByText('Ciruelo rojo');
    const stopB = await pickByText('Granado');

    // Estética: píldora Inicio turquesa distinta de píldora Fin lila, asas y papeleras
    const stopsRegion = page.getByRole('region', { name: 'Paradas del recorrido' });
    const items = stopsRegion.getByRole('listitem');
    await expect(items).toHaveCount(4);

    const startBadge = items.nth(0).locator('[data-stop-role="start"]');
    const endBadge = items.nth(3).locator('[data-stop-role="end"]');
    await expect(startBadge).toHaveText('Inicio');
    await expect(endBadge).toHaveText('Fin');
    await expect(startBadge).toHaveClass(/bg-catalog-teal/);
    await expect(endBadge).toHaveClass(/bg-selection/);
    const startBg = await startBadge.evaluate((el) => getComputedStyle(el).backgroundColor);
    const endBg = await endBadge.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(startBg).not.toBe(endBg);

    const css = readFileSync('src/index.css', 'utf8');
    expect(css).toMatch(/\.route-start-icon span\s*\{[^}]*background:\s*var\(--color-catalog-teal\)/);
    expect(css).toMatch(/\.route-end-icon span\s*\{[^}]*background:\s*var\(--color-selection\)/);
    expect(css).toMatch(/\.route-stop__number\s*\{[^}]*background:\s*var\(--color-catalog-dark\)/);

    // Preview en vivo: polilínea dibujada en Leaflet sin cerrar el bucle (lineal) ni llamar a Valhalla
    const previewSvgPath = page.locator('.leaflet-overlay-pane svg path');
    await expect(previewSvgPath).toHaveCount(1);
    const linealD = await previewSvgPath.first().getAttribute('d');
    expect((linealD?.match(/[ML]/g) ?? []).length).toBe(4);
    await expect(page.getByText('Recorrido circular cerrado')).toHaveCount(0);
    expect(networkSaveCalls).toBe(0);

    // Arrastrar parada 2 (stopB) por encima de parada 1 (stopA) con el ratón
    const handleB = items.nth(2).getByRole('button', { name: new RegExp(`^Arrastrar ${escapeRegExp(stopB)}$`) });
    const boxB = await handleB.boundingBox();
    const boxA = await items.nth(1).boundingBox();
    expect(boxB).not.toBeNull();
    expect(boxA).not.toBeNull();
    await page.mouse.move(boxB!.x + boxB!.width / 2, boxB!.y + boxB!.height / 2);
    await page.mouse.down();
    await page.mouse.move(boxA!.x + boxA!.width / 2, boxA!.y + 4, { steps: 6 });
    await page.mouse.up();

    await expect(items.nth(1)).toContainText(stopB);
    await expect(items.nth(2)).toContainText(stopA);

    // Eliminar stopB y comprobar que stopA se renumera a 1
    await items.nth(1).getByRole('button', { name: new RegExp(`^Quitar parada ${escapeRegExp(stopB)}$`) }).click();
    await expect(items).toHaveCount(3);
    await expect(items.nth(1)).toContainText(`1${stopA}`);

    await page.screenshot({ path: `${SCREENSHOT_DIR}/nueva-ruta-form.png`, fullPage: true });

    // Guardar y comprobar orden exacto en la ficha
    await page.getByRole('button', { name: 'Guardar ruta' }).click();
    await expect(page).toHaveURL(/\/rutas\/\d+$/);

    const detailStops = page.getByRole('region', { name: 'Paradas del recorrido' }).getByRole('listitem');
    await expect(detailStops).toHaveCount(3);
    await expect(detailStops.nth(0)).toContainText(startName);
    await expect(detailStops.nth(1)).toContainText(stopA);
    await expect(detailStops.nth(2)).toContainText(endName);

    // Recargar la página y comprobar que persiste el orden exacto
    await page.reload();
    const reloadedStops = page.getByRole('region', { name: 'Paradas del recorrido' }).getByRole('listitem');
    await expect(reloadedStops).toHaveCount(3);
    await expect(reloadedStops.nth(0)).toContainText(startName);
    await expect(reloadedStops.nth(1)).toContainText(stopA);
    await expect(reloadedStops.nth(2)).toContainText(endName);

    // Catálogo /rutas: fondo claro, carrusel horizontal, imagen lateral a altura completa y descargas al final
    await page.goto('/rutas');
    await expect(page.locator('.route-page-bg')).toHaveCount(0);
    await expect(page.locator('.route-card-bg')).toHaveCount(0);
    await expect(page.getByTestId('routes-downloads-section')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Mis rutas' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Mis rutas' })).toContainText(routeName);
    await expect(page.getByText('Colecciones')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Filtrar' })).toBeVisible();

    const carousel = page.getByTestId('routes-collections-carousel');
    await expect(carousel).toBeVisible();
    const carouselStyles = await carousel.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        scrollSnapType: style.scrollSnapType,
        touchAction: style.touchAction,
        scrollbarWidth: style.scrollbarWidth,
      };
    });
    expect(carouselStyles.scrollSnapType).toContain('x');
    expect(carouselStyles.scrollSnapType).toContain('mandatory');
    expect(carouselStyles.touchAction).toBe('pan-y');
    expect(carouselStyles.scrollbarWidth).toBe('none');

    const firstCollection = carousel.getByRole('button').first();
    const colCardBox = await firstCollection.boundingBox();
    const colMediaBox = await firstCollection.locator('[data-card-media="collection"]').boundingBox();
    expect(colCardBox).not.toBeNull();
    expect(colMediaBox).not.toBeNull();
    expect(colMediaBox!.height).toBeGreaterThanOrEqual(colCardBox!.height - 4);

    const firstRouteCard = page.getByRole('region', { name: 'Mis rutas' }).getByRole('button', { name: routeName });
    const routeCardBox = await firstRouteCard.boundingBox();
    const routeMediaBox = await firstRouteCard.locator('[data-card-media="route"]').boundingBox();
    expect(routeCardBox).not.toBeNull();
    expect(routeMediaBox).not.toBeNull();
    expect(routeMediaBox!.height).toBeGreaterThanOrEqual(routeCardBox!.height - 4);

    const cssRules = readFileSync('src/index.css', 'utf8');
    expect(cssRules).toMatch(/\.route-card-media\s*\{[^}]*-webkit-mask-image:\s*linear-gradient\(to right/);
    expect(cssRules).toMatch(/\.route-card-media\s*\{[^}]*mask-image:\s*linear-gradient\(to right/);
    expect(cssRules).toMatch(/\.route-carousel::-webkit-scrollbar\s*\{[^}]*display:\s*none/);
    expect(cssRules).toMatch(/\.route-pressable:active\s*\{[^}]*scale\(0\.97\)/);
    expect(cssRules).toMatch(/@media \(hover: hover\) and \(pointer: fine\)/);

    const loadedImgs = [
      firstRouteCard.locator('[data-card-media="route"] img'),
      firstCollection.locator('[data-card-media="collection"] img'),
      page.getByRole('button', { name: 'Monumentos del casco antiguo' }).locator('[data-card-media="route"] img'),
    ];
    for (const img of loadedImgs) {
      await expect(img).toBeVisible({ timeout: 30_000 });
      await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), { timeout: 30_000 }).toBe(true);
    }
    await page.screenshot({ path: `${SCREENSHOT_DIR}/catalogo-rutas.png`, fullPage: true });
  });

  test('Preview en edición compartida cierra el bucle en circular y deja abierto en lineal', async ({ page }) => {
    await page.route('**/routes/9991', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 9991,
          name: 'Ruta Circular Preview',
          theme: 'cultural',
          shape: 'circular',
          lengthCategory: 'corta',
          distanceMeters: 1500,
          durationSeconds: 1200,
          start: { latitude: 39.4792, longitude: -0.3762 },
          description: 'Ruta circular para comprobar el cierre en preview.',
          stopsCount: 2,
          userId: 2,
          origin: 'Usuario',
          stops: [
            { kind: 'poi', id: 13, name: 'Pont de la Mar', latitude: 39.4718, longitude: -0.3652, speciesId: null },
            { kind: 'poi', id: 223, name: 'Palau de la Música', latitude: 39.4661, longitude: -0.3605, speciesId: null },
          ],
          path: [
            { latitude: 39.4718, longitude: -0.3652 },
            { latitude: 39.4661, longitude: -0.3605 },
            { latitude: 39.4718, longitude: -0.3652 },
          ],
        }),
      });
    });

    await page.goto('/rutas/9991');
    await page.getByRole('button', { name: 'Editar ruta' }).click();
    await expect(page.getByText('Recorrido circular cerrado')).toBeVisible();
    // 2 puntos en ruta circular -> polyline con 3 vértices (M x y L x2 y2 L x y)
    const circularPath = page.locator('.leaflet-overlay-pane svg path').first();
    await expect(circularPath).toBeVisible();
    const dAttr = await circularPath.getAttribute('d');
    const segments = dAttr?.match(/[ML]/g) ?? [];
    expect(segments.length).toBe(3);
  });
});
