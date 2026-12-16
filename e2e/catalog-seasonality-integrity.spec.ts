import { expect, test } from '@playwright/test';
import { API_URL, loginAsPersonal } from './helpers';

test.describe('Catálogo de plantas, floración y calidad de datos (UT 1752: PA 4240–4242, NM-18: PA 2876–2879, PA 471/590/668–672)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsPersonal(page);
  });

  test('PA 4240 y PA 2888: búsqueda por nombre común y científico en /catalogo, sin resultados y cambio de idioma', async ({ page }) => {
    await page.goto('/catalogo');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Esperar a que cargue el listado de especies
    const listItems = page.locator('ul li button');
    await expect(listItems.first()).toBeVisible({ timeout: 20_000 });
    const initialCount = await listItems.count();
    expect(initialCount).toBeGreaterThan(5);

    const searchInput = page.locator('input[type="search"]');

    // Buscar por nombre común
    await searchInput.fill('naranjo');
    await expect(page.getByText(/naranjo/i).first()).toBeVisible();

    // Buscar por nombre científico (sin distinguir mayúsculas/acentos)
    await searchInput.fill('Citrus');
    await expect(page.getByText(/Citrus/i).first()).toBeVisible();

    // Búsqueda sin coincidencias muestra mensaje claro sin errores
    await searchInput.fill('zzzz-especie-inexistente');
    await expect(page.getByRole('status')).toBeVisible();

    // Limpiar búsqueda recupera listado completo
    await searchInput.fill('');
    await expect(listItems).toHaveCount(initialCount);

    // Cambiar idioma a Inglés y volver al catálogo: la UI se traduce pero el nombre científico se conserva
    await page.goto('/ajustes');
    await page.getByRole('button', { name: 'English' }).click();
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();

    await page.goto('/catalogo');
    await page.locator('input[type="search"]').fill('Jacaranda mimosifolia');
    await expect(page.getByText('Jacaranda mimosifolia').first()).toBeVisible();

    // Restaurar Castellano
    await page.goto('/ajustes');
    await page.getByRole('button', { name: 'Castellano' }).click();
  });

  test('PA 4241 y PA 2876–2879: filtro de floración en /catalogo y selección dinámica de temporada en /floracion', async ({ page }) => {
    // 1. Filtro por rango de meses en /catalogo (PA 4241 + PA 2879)
    await page.goto('/catalogo');
    await expect(page.locator('ul li button').first()).toBeVisible({ timeout: 20_000 });

    const filterBtn = page.getByRole('button', { name: 'Filtrar por floración' });
    await filterBtn.click();
    await expect(filterBtn).toHaveAttribute('aria-expanded', 'true');

    // Ajustar rango a mayo (5) – septiembre (9)
    const sliders = page.locator('input[type="range"]');
    await expect(sliders).toHaveCount(2);
    await sliders.nth(0).fill('5');
    await sliders.nth(1).fill('9');
    await expect(page.locator('ul li button').first()).toBeVisible();

    // Limpiar filtro restaura catálogo completo
    await page.getByRole('button', { name: /limpiar|quitar/i }).click();
    await expect(filterBtn).toHaveAttribute('aria-expanded', 'false');

    // 2. Comprobación de /floracion cambiando la fecha del reloj (PA 2877 y PA 2878)
    await page.clock.setFixedTime(new Date('2026-11-06T12:00:00Z'));
    await page.goto('/floracion');
    await expect(page.getByText(/noviembre/i)).toBeVisible();
    await expect(page.locator('ul li button').first()).toBeVisible({ timeout: 20_000 });
    const novTitles = await page.locator('ul li button').allTextContents();
    expect(novTitles.length).toBeGreaterThan(0);

    await page.clock.setFixedTime(new Date('2027-04-06T12:00:00Z'));
    await page.goto('/floracion');
    await expect(page.getByText(/abril/i)).toBeVisible();
    await expect(page.locator('ul li button').first()).toBeVisible({ timeout: 20_000 });
    const aprTitles = await page.locator('ul li button').allTextContents();
    expect(aprTitles.length).toBeGreaterThan(0);
    expect(aprTitles).not.toEqual(novTitles);
  });

  test('PA 4242, PA 471, PA 477, PA 590 y PA 668–672: integridad de fichas reales en catálogo y enlace «Ver en el mapa»', async ({ page }) => {
    const res = await page.request.get(`${API_URL}/species?lang=es`);
    expect(res.ok()).toBe(true);
    const body = await res.json() as {
      species: Array<{ id: number; scientificName: string; names: Array<{ name: string }> }>;
    };
    expect(body.species.length).toBeGreaterThanOrEqual(5);

    await page.goto('/catalogo');
    const cards = page.locator('ul li button');
    await expect(cards.first()).toBeVisible({ timeout: 20_000 });

    // Abrir la primera ficha real del catálogo y verificar sus bloques y «Ver en el mapa»
    await cards.first().click();
    await expect(page.getByRole('heading', { level: 1 }).last()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Descripción' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Fuentes de información' })).toBeVisible();

    const viewMapBtn = page.getByRole('button', { name: /ver en el mapa/i });
    await expect(viewMapBtn).toBeVisible();
    await viewMapBtn.click();
    await expect(page).toHaveURL(/\/mapa\?.*verEspecie=\d+/);
  });
});
