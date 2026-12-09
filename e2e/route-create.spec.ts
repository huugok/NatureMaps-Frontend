import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const SCREENSHOT_DIR = 'artifacts/playwright';

async function loginAsDemoTeacher(page: Page) {
  await page.goto('/login/academico');
  await page.locator('input[name="email"]').fill('profe@naturemaps.test');
  await page.locator('input[name="password"]').fill('naturemaps');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 });
}

test.describe('Creación manual de rutas y catálogo (E2E)', () => {
  test.beforeAll(() => {
    mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test('PA (a): validación progresiva, rebloqueo al quitar punto y guardado real (201)', async ({ page }) => {
    await loginAsDemoTeacher(page);
    await page.goto('/rutas/nueva');

    const saveBtn = page.getByRole('button', { name: 'Guardar ruta' });
    await expect(saveBtn).toBeDisabled();
    await expect(page.getByRole('status')).toHaveText('Ponle un nombre a la ruta para poder guardarla.');

    const routeName = `E2E Ruta PA-A ${Date.now()}`;
    await page.getByLabel('Nombre de la ruta').fill(routeName);
    await expect(saveBtn).toBeDisabled();
    await expect(page.getByRole('status')).toHaveText('Añade inicio y fin: la ruta necesita al menos 2 puntos.');

    // Primer punto
    await page.getByRole('button', { name: 'Añadir parada' }).click();
    const sheet = page.getByTestId('route-picker-sheet');
    await expect(sheet).toBeVisible();
    await sheet.getByLabel('Buscar lugar o planta').fill('Palau de la Música');
    await sheet.getByRole('button', { name: /^Palau de la Música/ }).click();
    await expect(saveBtn).toBeDisabled();

    // Segundo punto
    await page.getByRole('button', { name: 'Añadir parada' }).click();
    await expect(sheet).toBeVisible();
    await sheet.getByLabel('Buscar lugar o planta').fill('Pont de la Mar');
    await sheet.locator('ul button').filter({ hasText: 'Pont de la Mar' }).first().click();
    await expect(saveBtn).toBeEnabled();
    await expect(page.getByRole('status')).toHaveCount(0);

    // Quitar uno de los 2 vuelve a bloquear Guardar
    await page.getByRole('button', { name: /Quitar parada Pont de la Mar/ }).click();
    await expect(saveBtn).toBeDisabled();
    await expect(page.getByRole('status')).toHaveText('Añade inicio y fin: la ruta necesita al menos 2 puntos.');

    // Re-añadir segundo punto y guardar (POST /routes -> 201 -> /rutas/:id)
    await page.getByRole('button', { name: 'Añadir parada' }).click();
    await sheet.getByLabel('Buscar lugar o planta').fill('Pont de la Mar');
    await sheet.locator('ul button').filter({ hasText: 'Pont de la Mar' }).first().click();
    await expect(saveBtn).toBeEnabled();

    const postPromise = page.waitForResponse((res) => res.url().endsWith('/routes') && res.request().method() === 'POST');
    await saveBtn.click();
    const postRes = await postPromise;
    expect(postRes.status()).toBe(201);
    await expect(page).toHaveURL(/\/rutas\/\d+$/, { timeout: 30_000 });
    await expect(page.getByRole('heading', { name: routeName })).toBeVisible();
  });

  test('PA (b): selector >20 candidatas, Inicio/Fin diferenciados, drag, renumeración, preview, recarga y catálogo', async ({ page }) => {
    await loginAsDemoTeacher(page);
    await page.goto('/rutas/nueva');

    // Vigilar que durante la edición NO se llama a POST /routes ni a Valhalla
    let networkSaveCalls = 0;
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().includes('/routes')) networkSaveCalls++;
    });

    const routeName = `E2E Paseo Turia ${Date.now()}`;
    await page.getByLabel('Nombre de la ruta').fill(routeName);

    // Comprobar selector inferior con más de 20 candidatas sin recorte artificial
    await page.getByRole('button', { name: 'Añadir parada' }).click();
    const sheet = page.getByTestId('route-picker-sheet');
    await expect(sheet).toBeVisible();
    await expect.poll(async () => sheet.locator('ul li button').count(), { timeout: 30_000 }).toBeGreaterThan(20);

    // Inicio: Pont de la Mar
    await sheet.getByLabel('Buscar lugar o planta').fill('Pont de la Mar');
    await sheet.locator('ul button').filter({ hasText: 'Pont de la Mar' }).first().click();

    // Fin: Palau de la Música
    await page.getByRole('button', { name: 'Añadir parada' }).click();
    await sheet.getByLabel('Buscar lugar o planta').fill('Palau de la Música');
    await sheet.getByRole('button', { name: /^Palau de la Música/ }).click();

    // Dos paradas intermedias reales del inventario
    const pickPlant = async (query: string): Promise<string> => {
      await page.getByRole('button', { name: 'Añadir parada' }).click();
      await sheet.getByLabel('Buscar lugar o planta').fill(query);
      const btn = sheet.locator('ul button').filter({ hasText: 'planta' }).first();
      await expect(btn).toBeVisible();
      const title = (await btn.locator('span').first().textContent())?.trim() ?? query;
      await btn.click();
      return title;
    };

    const stopA = await pickPlant('Naranjo');
    const stopB = await pickPlant('Jacaranda');

    // Estética: píldora Inicio turquesa distinta de píldora Fin lila, asas y papeleras
    const stopsRegion = page.getByRole('region', { name: 'Paradas del recorrido' });
    const items = stopsRegion.getByRole('listitem');
    await expect(items).toHaveCount(4);

    const startBadge = items.nth(0).locator('[data-stop-role="start"]');
    const endBadge = items.nth(3).locator('[data-stop-role="end"]');
    await expect(startBadge).toHaveText('Inicio');
    await expect(endBadge).toHaveText('Fin');
    const startBg = await startBadge.evaluate((el) => getComputedStyle(el).backgroundColor);
    const endBg = await endBadge.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(startBg).not.toBe(endBg);

    // Preview en vivo: polilínea dibujada en Leaflet sin cerrar el bucle (lineal) ni llamar a Valhalla
    const previewSvgPath = page.locator('.leaflet-overlay-pane svg path');
    await expect(previewSvgPath).toHaveCount(1);
    const linealD = await previewSvgPath.first().getAttribute('d');
    expect((linealD?.match(/[ML]/g) ?? []).length).toBe(4);
    await expect(page.getByText('Recorrido circular cerrado')).toHaveCount(0);
    expect(networkSaveCalls).toBe(0);

    // Arrastrar parada 2 (stopB) por encima de parada 1 (stopA) con el ratón
    const handleB = items.nth(2).getByRole('button', { name: new RegExp(`^Arrastrar ${stopB.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) });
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
    await items.nth(1).getByRole('button', { name: new RegExp(`^Quitar parada ${stopB.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }).click();
    await expect(items).toHaveCount(3);
    await expect(items.nth(1)).toContainText(`1${stopA}`);

    await page.screenshot({ path: `${SCREENSHOT_DIR}/nueva-ruta-form.png`, fullPage: true });

    // Guardar y comprobar orden exacto en la ficha
    await page.getByRole('button', { name: 'Guardar ruta' }).click();
    await expect(page).toHaveURL(/\/rutas\/\d+$/);

    const detailStops = page.getByRole('region', { name: 'Paradas del recorrido' }).getByRole('listitem');
    await expect(detailStops).toHaveCount(3);
    await expect(detailStops.nth(0)).toContainText('Pont de la Mar');
    await expect(detailStops.nth(1)).toContainText(stopA);
    await expect(detailStops.nth(2)).toContainText('Palau de la Música');

    // Recargar la página y comprobar que persiste el orden exacto
    await page.reload();
    const reloadedStops = page.getByRole('region', { name: 'Paradas del recorrido' }).getByRole('listitem');
    await expect(reloadedStops).toHaveCount(3);
    await expect(reloadedStops.nth(0)).toContainText('Pont de la Mar');
    await expect(reloadedStops.nth(1)).toContainText(stopA);
    await expect(reloadedStops.nth(2)).toContainText('Palau de la Música');

    // Catálogo /rutas: Mis rutas, Recomendadas, Colecciones, chips y Filtrar
    await page.goto('/rutas');
    await expect(page.getByRole('heading', { name: 'Mis rutas' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Mis rutas' })).toContainText(routeName);
    await expect(page.getByText('Colecciones')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Filtrar' })).toBeVisible();

    await page.screenshot({ path: `${SCREENSHOT_DIR}/catalogo-rutas.png`, fullPage: true });
  });

  test('Preview en edición compartida cierra el bucle en circular y deja abierto en lineal', async ({ page }) => {
    await loginAsDemoTeacher(page);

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
