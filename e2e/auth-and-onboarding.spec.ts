import { expect, test } from '@playwright/test';
import { DEMO_ACCOUNTS, loginAsStudent } from './helpers';

test.describe('Autenticación, registro y entrada directa a Inicio (PA 4222–4226, PA 4532)', () => {
  test('sin sesión redirige a /bienvenida y oculta la barra inferior', async ({ page }) => {
    await page.goto('/mapa');
    await expect(page).toHaveURL(/\/bienvenida/);
    await expect(page.getByRole('button', { name: 'Empezar' })).toBeVisible();
    await expect(page.getByRole('tablist')).toHaveCount(0);

    await page.getByRole('button', { name: 'Empezar' }).click();
    await expect(page).toHaveURL(/\/acceso/);
  });

  test('PA 4226 y PA 4224: valida campos obligatorios, contraseña corta, confirmación y condiciones', async ({ page }) => {
    await page.goto('/registro/personal');

    // PA 4226: envío vacío marca campos obligatorios sin llamar al servidor
    await page.getByRole('button', { name: /crear cuenta/i }).click();
    await expect(page.locator('input[name="name"]')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('input[name="email"]')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('input[name="new-password"]')).toHaveAttribute('aria-invalid', 'true');
    await expect(page).toHaveURL(/\/registro\/personal/);

    // PA 4224: contraseña corta y que no coincide
    await page.locator('input[name="name"]').fill('Usuario Prueba');
    await page.locator('input[name="email"]').fill(`e2e-${Date.now()}@example.test`);
    await page.locator('input[name="new-password"]').fill('123');
    await page.locator('input[name="confirm-password"]').fill('456');
    await page.getByRole('button', { name: /crear cuenta/i }).click();
    await expect(page.locator('input[name="new-password"]')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('input[name="confirm-password"]')).toHaveAttribute('aria-invalid', 'true');
  });

  test('PA 4222, PA 4223 y PA 4532: registro personal entra directo a /inicio sin obligar a pasar por /modo', async ({ page }) => {
    const email = `e2e.personal.${Date.now()}@example.test`;
    await page.goto('/registro/personal');

    await page.locator('input[name="name"]').fill('Elena Botánica');
    await page.locator('input[name="email"]').fill(email);
    await page.locator('input[name="new-password"]').fill('Segura2026!');
    await page.locator('input[name="confirm-password"]').fill('Segura2026!');
    // Pulsar en el círculo izquierdo del checkbox (evitando los enlaces legales del centro)
    await page.locator('label', { has: page.getByRole('checkbox') }).click({ position: { x: 24, y: 24 } });
    await page.getByRole('button', { name: /crear cuenta/i }).click();

    // PA 4532: acceso directo a Inicio con su diseño actual, nunca obliga a pasar por /modo
    await expect(page).toHaveURL(/\/inicio/, { timeout: 30_000 });
    await expect(page.getByRole('heading', { name: /miles de plantas te están esperando/i })).toBeVisible();
    await expect(page.getByRole('tablist')).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(5);

    // Recargar mantiene la sesión iniciada en /inicio
    await page.reload();
    await expect(page).toHaveURL(/\/inicio/);
    await expect(page.getByRole('heading', { name: /miles de plantas te están esperando/i })).toBeVisible();
  });

  test('PA 4225: credenciales incorrectas muestran aviso genérico sin iniciar sesión', async ({ page }) => {
    await page.goto('/login/personal');
    await page.locator('input[name="email"]').fill(DEMO_ACCOUNTS.personal.email);
    await page.locator('input[name="password"]').fill('clave-incorrecta-999');
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();

    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page).toHaveURL(/\/login\/personal/);
  });

  test('acceso de alumno con código de clase y correo sin contraseña', async ({ page }) => {
    await loginAsStudent(page);
    await expect(page.getByText(/VLC2026/)).toBeVisible();
    await expect(page.getByRole('button', { name: /cerrar sesión/i })).toBeVisible();
  });
});
