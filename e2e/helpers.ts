import { expect, type Page } from '@playwright/test';

export const API_URL = process.env.VITE_API_URL ?? 'http://localhost:3000';

// 1x1 pixel valid PNG image for deterministic gallery upload in E2E tests.
export const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

export const DEMO_ACCOUNTS = {
  personal: { email: 'jugadora@naturemaps.test', password: 'naturemaps' },
  teacher: { email: 'profe@naturemaps.test', password: 'naturemaps' },
  student: { code: 'VLC2026', email: 'alumna@naturemaps.test' },
} as const;

export async function loginAsPersonal(page: Page, pickMode: 'Paseo' | 'Aventura' | null = 'Paseo') {
  await page.goto('/login/personal');
  await page.locator('input[name="email"]').fill(DEMO_ACCOUNTS.personal.email);
  await page.locator('input[name="password"]').fill(DEMO_ACCOUNTS.personal.password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page).toHaveURL(/\/inicio/, { timeout: 30_000 });
  if (pickMode) {
    const modeBtn = page.getByRole('button', { name: pickMode, exact: true });
    if (await modeBtn.isVisible().catch(() => false)) {
      await modeBtn.click({ force: true });
      if (pickMode === 'Paseo') {
        await expect(modeBtn).toHaveAttribute('aria-pressed', 'true', { timeout: 10_000 });
      }
    }
  }
}

export async function loginAsTeacher(page: Page) {
  await page.goto('/login/academico');
  await page.locator('input[name="email"]').fill(DEMO_ACCOUNTS.teacher.email);
  await page.locator('input[name="password"]').fill(DEMO_ACCOUNTS.teacher.password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page).toHaveURL(/\/profesor/, { timeout: 30_000 });
}

export async function loginAsStudent(page: Page, code = DEMO_ACCOUNTS.student.code, email = DEMO_ACCOUNTS.student.email) {
  await page.goto('/alumno');
  await page.locator('input[name="class-code"]').fill(code);
  await page.locator('input[name="email"]').fill(email);
  await page.getByRole('button', { name: /entrar/i }).click();
  await expect(page).toHaveURL(/\/alumno\/listo/, { timeout: 30_000 });
}
