import { expect, test } from '@playwright/test';
import { API_URL, loginAsPersonal } from './helpers';

test.describe('Mapa, zonas verdes, catálogo, floración y editorial (NM-08: PA 3011–3013)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsPersonal(page);
  });

  test('PA 3011: capa de zonas verdes apagada por defecto, se enciende en el mapa y abre ficha de zona verde', async ({ page }) => {
    const areasRes = await page.request.get(`${API_URL}/green-areas`);
    expect(areasRes.ok()).toBe(true);
    const areasBody = await areasRes.json() as {
      greenAreas?: Array<{ groupSlug: string; name: string }>;
      areas?: Array<{ groupSlug: string; name: string }>;
    };
    const areas = areasBody.greenAreas ?? areasBody.areas ?? [];
    expect(areas.length).toBeGreaterThan(0);
    const firstArea = areas[0];

    await page.goto('/mapa');
    const skipLocBtn = page.getByRole('button', { name: /ahora no|no permitir/i }).first();
    await skipLocBtn.waitFor({ state: 'visible', timeout: 6000 }).then(() => skipLocBtn.click()).catch(() => undefined);
    const parksBtn = page.getByRole('button', { name: /mostrar parques/i });
    await expect(parksBtn).toHaveAttribute('aria-pressed', 'false');

    await parksBtn.click();
    await expect(page.getByRole('button', { name: /ocultar parques/i })).toHaveAttribute('aria-pressed', 'true');

    // Deep-link a una zona verde concreta (?zona=<slug>) y navegación a su ficha
    await page.goto(`/zona/${firstArea.groupSlug}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('PA 3013: sección editorial Descubre València, catálogo de especies y floración', async ({ page }) => {
    // Editorial /descubre
    await page.goto('/descubre');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const firstArticleLink = page.locator('a[href^="/descubre/"]').first();
    await expect(firstArticleLink).toBeVisible();
    await firstArticleLink.click();
    await expect(page).toHaveURL(/\/descubre\/.+/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Catálogo de especies (/catalogo) y búsqueda
    await page.goto('/catalogo');
    const searchInput = page.getByRole('searchbox').or(page.locator('input[type="search"], input[type="text"]')).first();
    await expect(searchInput).toBeVisible();
    await searchInput.fill('Jacaranda');
    await expect(page.getByText(/Jacaranda/i).first()).toBeVisible();

    // Abrir la ficha desde el catálogo
    await page.getByText(/Jacaranda/i).first().click();
    await expect(page.getByRole('heading', { level: 1, name: /Jacaranda/i })).toBeVisible();

    // Sección de floración (/floracion)
    await page.goto('/floracion');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });
});
