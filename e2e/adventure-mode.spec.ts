import { expect, test } from '@playwright/test';
import { loginAsPersonal } from './helpers';

test.describe('Modo Aventura: logros, misiones, colección y caza de especies (NM-29 y NM-30)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsPersonal(page, 'Paseo');
  });

  test('NM-30 (PA 4258) y NM-29 (PA 4268): entrar en Modo Aventura desde Inicio y recorrer Hub, Misiones, Logros, Colección, Rutas y Caza', async ({ page }) => {
    // Cambiar al modo Aventura desde la píldora del Inicio lleva directo a /aventura
    await page.getByRole('button', { name: 'Aventura', exact: true }).click({ force: true });
    await expect(page).toHaveURL(/\/aventura/);

    // Avanzar desde la pantalla de bienvenida «Modo aventura»
    const continueBtn = page.getByRole('button', { name: /continuar aventura|empezar/i }).first();
    if (await continueBtn.isVisible().catch(() => false)) {
      await continueBtn.click();
    }

    // Hub del juego (la cuenta demo jugadora@naturemaps.test tiene perfil nivel 3)
    await page.goto('/aventura/juego');
    await expect(page).toHaveURL(/\/aventura\/juego/, { timeout: 20_000 });
    await expect(page.getByText(/nivel|XP/i).first()).toBeVisible({ timeout: 20_000 });

    // Misiones (NM-30)
    await page.goto('/aventura/misiones');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Logros y Recompensas (NM-30 · PA 4258)
    await page.goto('/aventura/logros');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Colección / Catálogo de especies cazadas (NM-29 · PA 4268)
    await page.goto('/aventura/coleccion');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Rutas de descubrimiento (NM-29)
    await page.goto('/aventura/rutas');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Caza con semillas (NM-29)
    await page.goto('/aventura/caza');
    await expect(page.locator('main')).toBeVisible();
  });
});
