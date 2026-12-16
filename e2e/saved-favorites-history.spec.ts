import { expect, test } from '@playwright/test';
import { API_URL, loginAsPersonal } from './helpers';

test.describe('Favoritos e historial del usuario (NM-27)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsPersonal(page);
  });

  test('NM-27: marcar una ruta como favorita, verla en /guardados (Favoritos e Historial) y desmarcarla', async ({ page }) => {
    const routesRes = await page.request.get(`${API_URL}/routes`);
    expect(routesRes.ok()).toBe(true);
    const { routes } = await routesRes.json() as { routes: Array<{ id: number; name: string }> };
    const target = routes[0];

    // Abrir ficha de ruta y marcar como favorita
    await page.goto(`/rutas/${target.id}`);
    await expect(page.getByRole('heading', { level: 1, name: target.name })).toBeVisible();

    const favBtn = page.getByRole('button', { name: /guardar en favoritos|añadir a favoritos|favorito/i }).first();
    await expect(favBtn).toBeVisible();
    const initiallyPressed = await favBtn.getAttribute('aria-pressed');
    if (initiallyPressed !== 'true') {
      await favBtn.click();
      await expect(favBtn).toHaveAttribute('aria-pressed', 'true');
    }

    // Ir a /guardados y comprobar pestaña Favoritos -> Rutas
    await page.goto('/guardados');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.getByRole('button', { name: /rutas/i }).click();
    await expect(page.getByText(target.name).first()).toBeVisible();

    // Comprobar pestaña Historial
    await page.getByRole('tab', { name: /historial/i }).or(page.getByRole('button', { name: /historial/i })).first().click();
    await expect(page.getByText(target.name).first()).toBeVisible();

    // Volver a Favoritos -> Rutas y eliminar el favorito para dejar estado limpio
    await page.getByRole('tab', { name: /favoritos/i }).or(page.getByRole('button', { name: /favoritos/i })).first().click();
    await page.getByRole('button', { name: /rutas/i }).click();
    const removeBtn = page.getByRole('button', { name: /quitar|eliminar/i }).first();
    if (await removeBtn.isVisible().catch(() => false)) {
      await removeBtn.click();
    }
  });
});
