import { expect, test } from '@playwright/test';
import { loginAsPersonal, TINY_PNG_BUFFER } from './helpers';

const MOCK_IDENTIFY_RESPONSE = {
  bestMatch: 'Jacaranda mimosifolia',
  remainingIdentificationRequests: 48,
  results: [
    {
      score: 0.91,
      scientificName: 'Jacaranda mimosifolia',
      author: 'D.Don',
      family: 'Bignoniaceae',
      genus: 'Jacaranda',
      commonNames: ['Jacaranda'],
      gbifId: '3172536',
    },
    {
      score: 0.42,
      scientificName: 'Citrus aurantium',
      author: 'L.',
      family: 'Rutaceae',
      genus: 'Citrus',
      commonNames: ['Naranjo amargo'],
      gbifId: '3190163',
    },
  ],
};

test.describe('Escaneo, resultado de identificación y ficha de planta (PA 4531, PA 512, PA 516, PA 574, PA 658–660, PA 689–692, PA 1250, PA 2941)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsPersonal(page);
  });

  test('PA 4531, PA 658, PA 689, PA 1250, PA 516 y PA 2941: escaneo a pantalla completa sin barra inferior, identificación directa, alternativas y guardado de foto', async ({ page }) => {
    await page.route('**/plants/identify', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_IDENTIFY_RESPONSE),
      });
    });

    // PA 4531 paso 2: entrar a /escanear y comprobar que oculta la barra de navegación inferior
    await page.getByRole('tab', { name: /escanear e identificar/i }).click();
    await expect(page).toHaveURL(/\/escanear/);
    await expect(page.getByRole('tablist')).toHaveCount(0);

    // PA 4531 paso 3 + PA 658: elegir foto de galería inicia identificación directamente
    await page.locator('input[type="file"]').setInputFiles({
      name: 'jacaranda.png',
      mimeType: 'image/png',
      buffer: TINY_PNG_BUFFER,
    });

    // PA 689: resultado muestra especie principal, confianza y alternativas
    const dialog = page.getByRole('dialog', { name: 'Resultado de la identificación' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Jacaranda', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Jacaranda mimosifolia · Bignoniaceae')).toBeVisible();
    await expect(dialog.getByText('91%')).toBeVisible();
    await expect(dialog.getByText('Certeza alta')).toBeVisible();
    await expect(dialog.locator('label', { hasText: /Citrus aurantium/ })).toBeVisible();

    // PA 1250 + PA 2941: abrir ficha desde el resultado muestra la foto capturada
    await dialog.getByRole('button', { name: 'Ver ficha' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Jacaranda mimosifolia' })).toBeVisible();
    const confidenceBtn = page.getByRole('button', { name: 'Confianza: 91%' });
    await expect(confidenceBtn).toBeVisible();

    // PA 516: pulsar la pastilla de confianza vuelve al diálogo de resultados
    await confidenceBtn.click();
    await expect(dialog).toBeVisible();

    // PA 692: pulsar una alternativa abre su propia ficha con su confianza
    await dialog.locator('label', { hasText: /Citrus aurantium/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Citrus aurantium' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Confianza: 42%' })).toBeVisible();

    // Volver al resultado, abrir principal y guardar la foto propia en localStorage (PA 2941)
    await page.getByRole('button', { name: 'Confianza: 42%' }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Ver ficha' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Jacaranda mimosifolia' })).toBeVisible();
    await page.getByRole('button', { name: 'Guardar foto en la ficha' }).click();

    const stored = await page.evaluate(() => localStorage.getItem('naturemaps.speciesPhotos'));
    expect(stored).toContain('data:image/png;base64');
  });

  test('PA 659: «Ninguna coincide · repetir foto» permite realizar una segunda identificación independiente', async ({ page }) => {
    let calls = 0;
    await page.route('**/plants/identify', async (route) => {
      calls += 1;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...MOCK_IDENTIFY_RESPONSE,
          results: calls === 1 ? MOCK_IDENTIFY_RESPONSE.results : [MOCK_IDENTIFY_RESPONSE.results[1]],
        }),
      });
    });

    await page.goto('/escanear');
    await page.locator('input[type="file"]').setInputFiles({
      name: 'foto1.png',
      mimeType: 'image/png',
      buffer: TINY_PNG_BUFFER,
    });

    const dialog = page.getByRole('dialog', { name: 'Resultado de la identificación' });
    await expect(dialog.getByText('Jacaranda', { exact: true })).toBeVisible();

    await dialog.getByRole('button', { name: /repetir foto/i }).click();
    await expect(dialog).toHaveCount(0);

    await page.locator('input[type="file"]').setInputFiles({
      name: 'foto2.png',
      mimeType: 'image/png',
      buffer: TINY_PNG_BUFFER,
    });
    await expect(dialog.getByText('Naranjo amargo', { exact: true })).toBeVisible();
    expect(calls).toBe(2);
  });

  test('PA 512 y PA 660: sin conexión al servidor de identificación muestra pantalla pendiente honesta con foto y reintento', async ({ page }) => {
    await page.route('**/plants/identify', async (route) => {
      await route.abort('failed');
    });

    await page.goto('/escanear');
    await page.locator('input[type="file"]').setInputFiles({
      name: 'sin-red.png',
      mimeType: 'image/png',
      buffer: TINY_PNG_BUFFER,
    });

    await expect(page.getByRole('heading', { name: 'Planta sin identificar' })).toBeVisible();
    await expect(page.getByText('Identificación pendiente')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Foto de la planta' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reintentar identificación' })).toBeVisible();
    await expect(page.getByText('Jacaranda mimosifolia')).toHaveCount(0);
  });

  test('PA 574 y PA 4531: ficha con datos parciales muestra datos disponibles y señala campos ausentes', async ({ page }) => {
    const partialSpecies = {
      id: 99913,
      scientificName: 'Tamarix africana',
      names: [{ name: 'Taraje', language: 'es' }],
      content: null,
      profile: null,
      enrichment: null,
      image: null,
    };
    const partialDetail = {
      ...partialSpecies,
      locations: {
        total: 36,
        returned: 1,
        nextAfterId: null,
        items: [
          {
            id: 23,
            latitude: 39.46,
            longitude: -0.37,
            district: 'La Gran Via',
            neighborhood: null,
            source: 'VALENCIA_ARBOLADO',
            sourceUrl: 'https://example.test/tree/23',
          },
        ],
      },
    };

    await page.route('**/species?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ total: 1, species: [partialSpecies] }),
      });
    });
    await page.route('**/species/99913*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(partialDetail),
      });
    });
    await page.route('**/sources/**', async (route) => {
      await route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
    });

    await page.goto('/ficha');

    await expect(page.getByRole('heading', { level: 1, name: 'Tamarix africana' })).toBeVisible();
    await expect(page.getByText('Taraje')).toBeVisible();
    await expect(page.getByText('Sin foto disponible')).toBeVisible();
    await expect(page.getByText('Descripción no disponible')).toBeVisible();
    await expect(page.getByText('Floración no disponible')).toBeVisible();
    await expect(page.getByText('Dato curioso no disponible')).toBeVisible();
    await expect(page.getByText('Fuentes no disponibles')).toBeVisible();

    await page.getByRole('button', { name: /36 ejemplares/i }).click();
    await expect(page.getByText('La Gran Via')).toBeVisible();
  });
});
