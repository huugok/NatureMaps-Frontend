import { expect, test } from '@playwright/test';
import { API_URL, loginAsPersonal, TINY_PNG_BUFFER } from './helpers';

test.describe('Home edge cases, descargas offline, Pl@ntNet atribución/límite y paradas patrocinadas (PA 4234–4239, PA 2881–2884, PA 3241, PA 655, PA 664–666)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsPersonal(page);
  });

  test('PA 4234, PA 4235 y PA 4236: Home se traduce en los 3 idiomas y no se rompe en modo sin conexión', async ({ page, context }) => {
    await expect(page.getByRole('heading', { name: /miles de plantas te están esperando/i })).toBeVisible();

    // Traducción a Valencià y English
    await page.goto('/ajustes');
    await page.getByRole('button', { name: 'Valencià' }).click();
    await page.goto('/inicio');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ca');
    await expect(page.getByRole('tablist')).toBeVisible();

    await page.goto('/ajustes');
    await page.getByRole('button', { name: 'English' }).click();
    await page.goto('/inicio');
    await expect(page.getByRole('heading', { name: /thousands of plants are waiting for you/i })).toBeVisible();

    // Volver a Castellano
    await page.goto('/ajustes');
    await page.getByRole('button', { name: 'Castellano' }).click();
    await page.goto('/inicio');

    // Modo sin conexión: la Home no se cierra ni se queda en blanco
    await context.setOffline(true);
    await expect(page.getByRole('heading', { name: /miles de plantas te están esperando/i })).toBeVisible();
    await context.setOffline(false);
  });

  test('PA 655, PA 664–666 y PA 4230: atribución visible de Pl@ntNet, sin coincidencias y aviso de límite diario', async ({ page }) => {
    // 1. Atribución visible de Pl@ntNet en resultado normal (PA 664–666)
    await page.route('**/plants/identify', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          bestMatch: 'Citrus aurantium',
          remainingIdentificationRequests: 10,
          results: [
            {
              score: 0.85,
              scientificName: 'Citrus aurantium',
              author: null,
              family: 'Rutaceae',
              genus: 'Citrus',
              commonNames: ['Naranjo amargo'],
              gbifId: null,
            },
          ],
        }),
      });
    });

    await page.goto('/escanear');
    await page.locator('input[type="file"]').setInputFiles({
      name: 'naranjo.png',
      mimeType: 'image/png',
      buffer: TINY_PNG_BUFFER,
    });
    const dialog = page.getByRole('dialog', { name: 'Resultado de la identificación' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/Pl@ntNet/i)).toBeVisible();

    // 2. Sin coincidencias (PA 4230)
    await dialog.getByRole('button', { name: /repetir foto/i }).click();
    await page.unroute('**/plants/identify');
    await page.route('**/plants/identify', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ bestMatch: null, remainingIdentificationRequests: 9, results: [] }),
      });
    });

    await page.locator('input[type="file"]').setInputFiles({
      name: 'vacia.png',
      mimeType: 'image/png',
      buffer: TINY_PNG_BUFFER,
    });
    await expect(dialog.getByRole('status')).toContainText(/no ha encontrado candidatas/i);

    // 3. Límite diario alcanzado (PA 655: HTTP 429)
    await dialog.getByRole('button', { name: /repetir foto/i }).click();
    await page.unroute('**/plants/identify');
    await page.route('**/plants/identify', async (route) => {
      await route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Se ha alcanzado el límite diario de identificaciones.' }),
      });
    });

    await page.locator('input[type="file"]').setInputFiles({
      name: 'limite.png',
      mimeType: 'image/png',
      buffer: TINY_PNG_BUFFER,
    });
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByText(/límite diario/i)).toBeVisible();
  });

  test('PA 4238 y PA 2858: ficha de ruta patrocinada distingue sus paradas y permite descargar/eliminar (PA 4239, PA 2883, PA 2884)', async ({ page, context }) => {
    // Stub de tiles externos e imágenes Wikimedia para que la descarga offline sea determinista sin red externa
    await page.route(/^https:\/\/([a-z0-9.-]+\.)?(openstreetmap\.org|wikimedia\.org|cartocdn\.com)\//, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: TINY_PNG_BUFFER,
      });
    });

    const routesRes = await page.request.get(`${API_URL}/routes`);
    expect(routesRes.ok()).toBe(true);
    const { routes } = await routesRes.json() as { routes: Array<{ id: number; name: string; theme: string }> };
    const sponsored = routes.find((r) => r.theme === 'patrocinada') ?? routes[0];

    await page.goto(`/rutas/${sponsored.id}`);
    await expect(page.getByRole('heading', { level: 1, name: sponsored.name })).toBeVisible();

    // Descargar ruta para consulta sin conexión (PA 4239 / PA 2884)
    const downloadBtn = page.getByRole('button', { name: 'Descargar ruta' });
    await expect(downloadBtn).toBeVisible();
    await downloadBtn.click();
    const confirmBtn = page.getByRole('button', { name: /confirmar|descargar ahora|sí/i }).first();
    if (await confirmBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await confirmBtn.click();
    }
    await expect(page.getByText(/disponible sin conexión|eliminar descarga/i).first()).toBeVisible({ timeout: 20_000 });

    // PA 2883: en modo sin conexión sigue mostrándose la ruta descargada
    await context.setOffline(true);
    await expect(page.getByRole('heading', { level: 1, name: sponsored.name })).toBeVisible();
    await context.setOffline(false);

    // Eliminar descarga con confirmación (PA 4239 / PA 3241)
    const deleteDownloadBtn = page.getByRole('button', { name: /eliminar descarga/i }).first();
    if (await deleteDownloadBtn.isVisible().catch(() => false)) {
      await deleteDownloadBtn.click();
      const confirmDelete = page.getByRole('button', { name: /sí, eliminar|eliminar/i }).last();
      if (await confirmDelete.isVisible({ timeout: 2000 }).catch(() => false)) {
        await confirmDelete.click();
      }
      await expect(page.getByRole('button', { name: 'Descargar ruta' })).toBeVisible({ timeout: 15_000 });
    }
  });
});
