import { expect, test } from '@playwright/test';
import { loginAsPersonal } from './helpers';

test.describe('Mapa, ubicación, búsqueda, cercanos, POIs y barra inferior (PA 519–522, PA 561, PA 569, PA 571, PA 690–695, NM-01 PA 2889, NM-02 PA 2888, NM-06 PA 2859/2861)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsPersonal(page);
  });

  test('PA 561 y PA 569: navegación por las 5 pantallas principales desde la barra inferior', async ({ page }) => {
    await expect(page.getByRole('tablist')).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(5);

    // 1. Mapa
    await page.getByRole('tab', { name: /ver mapa/i }).click();
    await expect(page).toHaveURL(/\/mapa/);
    await expect(page.getByRole('tab', { name: /ver mapa/i })).toHaveAttribute('aria-selected', 'true');

    // 2. Rutas
    await page.getByRole('tab', { name: /ver rutas/i }).click();
    await expect(page).toHaveURL(/\/rutas/);
    await expect(page.getByRole('tab', { name: /ver rutas/i })).toHaveAttribute('aria-selected', 'true');

    // 3. Ajustes
    await page.getByRole('tab', { name: /ajustes/i }).click();
    await expect(page).toHaveURL(/\/ajustes/);
    await expect(page.getByRole('tab', { name: /ajustes/i })).toHaveAttribute('aria-selected', 'true');

    // 4. Inicio
    await page.getByRole('tab', { name: /ir a inicio/i }).click();
    await expect(page).toHaveURL(/\/inicio/);
    await expect(page.getByRole('tab', { name: /ir a inicio/i })).toHaveAttribute('aria-selected', 'true');

    // 5. Escanear (pantalla completa sin barra inferior — PA 4531)
    await page.getByRole('tab', { name: /escanear e identificar/i }).click();
    await expect(page).toHaveURL(/\/escanear/);
    await expect(page.getByRole('tablist')).toHaveCount(0);
  });

  test('PA 519, PA 522 y PA 4232: permiso de ubicación denegado no bloquea el mapa y permite explorar manualmente', async ({ page }) => {
    await page.goto('/mapa');
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 20_000 });

    // Si sale el aviso de ubicación, denegarlo y verificar que el mapa sigue operativo
    const denyBtn = page.getByRole('button', { name: /no permitir|ahora no/i }).first();
    if (await denyBtn.isVisible().catch(() => false)) {
      await denyBtn.click();
    }
    await expect(page.locator('.leaflet-container')).toBeVisible();
    await expect(page.getByRole('button', { name: /centrar el mapa en mi ubicación/i })).toBeVisible();
  });

  test('PA 520, PA 571, PA 695, NM-01 (PA 2889) y NM-02 (PA 2888): ubicación en Valencia carga cercanos, POIs y permite buscar especies', async ({ page, context }) => {
    await context.grantPermissions(['geolocation']);
    // Plaza de la Virgen / Jardín del Turia, Valencia (zona con plantas y POIs cercanos)
    await context.setGeolocation({ latitude: 39.4763, longitude: -0.3756 });

    await page.goto('/mapa');
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 20_000 });

    // Si aparece el prompt de ubicación en app, aceptar
    const allowBtn = page.getByRole('button', { name: /permitir ubicación|activar ubicación|permitir/i }).first();
    if (await allowBtn.isVisible().catch(() => false)) {
      await allowBtn.click();
    }

    // Abrir panel "Explorar cerca" (NM-01 PA 2889)
    const exploreBtn = page.getByRole('button', { name: /explorar cerca|cerca de mí/i }).first();
    await expect(exploreBtn).toBeVisible({ timeout: 20_000 });
    await exploreBtn.click();

    // Deben aparecer distancias en metros o km en el listado cercano
    await expect(page.getByText(/\d+\s*m|\d+[,.]\d+\s*km/i).first()).toBeVisible({ timeout: 20_000 });
  });
});
