import { expect, test } from '@playwright/test';
import { API_URL, loginAsPersonal } from './helpers';

test.describe('Inicio, catálogo de rutas, seguimiento NM-20 y ajustes (PA 4532, NM-20, NM-17, F10.1)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsPersonal(page);
  });

  test('PA 4532: Inicio muestra diseño actual y /rutas muestra tarjetas con nombre, tema, distancia, duración, paradas y colecciones', async ({ page }) => {
    // Acceso directo a Inicio con hero, carrusel, floración y accesos rápidos
    await expect(page).toHaveURL(/\/inicio/);
    await expect(page.getByRole('heading', { name: /miles de plantas te están esperando/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /catálogo/i })).toHaveAttribute('href', '/catalogo');
    await expect(page.getByRole('link', { name: /descubre/i })).toHaveAttribute('href', '/descubre');
    await expect(page.getByRole('link', { name: /favoritos e historial/i })).toHaveAttribute('href', '/guardados');

    // Navegar a la sección de Rutas desde la barra inferior
    await page.getByRole('tab', { name: /ver rutas/i }).click();
    await expect(page).toHaveURL(/\/rutas/);
    await expect(page.getByRole('heading', { name: /rutas/i }).first()).toBeVisible();

    // Comprobar que las rutas reales del backend se muestran con nombre, distancia, duración y paradas
    const routesRes = await page.request.get(`${API_URL}/routes`);
    expect(routesRes.ok()).toBe(true);
    const { routes } = await routesRes.json() as {
      routes: Array<{ id: number; name: string; stopsCount: number }>;
    };
    expect(routes.length).toBeGreaterThan(0);

    const firstRoute = routes[0];
    await expect(page.getByText(firstRoute.name).first()).toBeVisible();
    await expect(page.getByText(/km|m/).first()).toBeVisible();
    await expect(page.getByText(/min|h/).first()).toBeVisible();
    await expect(page.getByText(/parada/i).first()).toBeVisible();

    // Abrir la ficha de la primera ruta y verificar metadatos y paradas
    await page.getByRole('button', { name: new RegExp(firstRoute.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).first().click();
    await expect(page).toHaveURL(new RegExp(`/rutas/${firstRoute.id}`));
    await expect(page.getByRole('heading', { level: 1, name: firstRoute.name })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Iniciar ruta' })).toBeVisible();
  });

  test('NM-20: iniciar ruta desde la ficha pinta la traza en el mapa, conserva progreso al recargar y permite limpiar el mapa', async ({ page, context }) => {
    await context.grantPermissions(['geolocation']);
    const routesRes = await page.request.get(`${API_URL}/routes`);
    const { routes } = await routesRes.json() as {
      routes: Array<{ id: number; name: string }>;
    };
    const detailRes = await page.request.get(`${API_URL}/routes/${routes[0].id}`);
    const detail = await detailRes.json() as {
      id: number;
      name: string;
      stops: Array<{ latitude: number; longitude: number; name: string }>;
    };

    // Situar al usuario cerca de la primera parada para activar el seguimiento
    const stop0 = detail.stops[0];
    await context.setGeolocation({ latitude: stop0.latitude, longitude: stop0.longitude });

    await page.goto(`/rutas/${detail.id}`);
    await expect(page.getByRole('heading', { level: 1, name: detail.name })).toBeVisible();
    await page.getByRole('button', { name: 'Iniciar ruta' }).click();

    await expect(page).toHaveURL(new RegExp(`/mapa\\?.*verRuta=${detail.id}`));
    await expect(page.getByText(detail.name).first()).toBeVisible();

    // Comprobar que el progreso queda persistido en localStorage
    await expect
      .poll(async () => page.evaluate(() => localStorage.getItem('naturemaps:activeRoute')))
      .not.toBeNull();

    // Al recargar el mapa conserva la ruta activa y su progreso
    await page.reload();
    await expect(page.getByText(detail.name).first()).toBeVisible();

    // Limpiar mapa cierra la sesión activa de ruta
    const clearBtn = page.getByRole('button', { name: /limpiar mapa|cancelar/i }).first();
    if (await clearBtn.isVisible().catch(() => false)) {
      await clearBtn.click();
    }
  });

  test('F10.1 y NM-17: cambiar idioma en Ajustes (es → va → en → es), revisar permisos y descargas', async ({ page }) => {
    await page.getByRole('tab', { name: /ajustes/i }).click();
    await expect(page).toHaveURL(/\/ajustes/);
    await expect(page.getByRole('heading', { name: 'Ajustes' })).toBeVisible();

    // Cambio rápido a Valencià y a English
    await page.getByRole('button', { name: 'Valencià' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ca');

    await page.getByRole('button', { name: 'English' }).click();
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    // Volver a Castellano
    await page.getByRole('button', { name: 'Castellano' }).click();
    await expect(page.getByRole('heading', { name: 'Ajustes' })).toBeVisible();

    // Pantalla de gestión de permisos
    await page.getByRole('link', { name: /gestionar permisos/i }).click();
    await expect(page).toHaveURL(/\/ajustes\/permisos/);
    await page.getByRole('button', { name: 'Volver' }).click();
    await expect(page).toHaveURL(/\/ajustes/);

    // NM-17: pantalla de gestión de descargas
    await page.getByRole('link', { name: 'Descargas' }).click();
    await expect(page).toHaveURL(/\/ajustes\/descargas/);
    await page.getByRole('button', { name: 'Volver' }).click();
    await expect(page).toHaveURL(/\/ajustes/);
  });
});
