import { expect, test } from '@playwright/test';
import { loginAsStudent, loginAsTeacher } from './helpers';

test.describe('Modo Educativo: panel del profesor, clases, alumnos y test final (NM-31 y NM-33)', () => {
  test('NM-31 y NM-33: flujo completo de profesor (dashboard, nueva clase, alumnos, banco + pregunta propia + publicar) y alumno (test con corrección inmediata y resultado)', async ({ page, browser }) => {
    const suffix = String(Date.now()).slice(-4);
    const classCode = `E2E${suffix}`;
    const className = `4ºA E2E ${suffix}`;
    const studentEmail = `e2e.alumna.${suffix}@colegio.test`;

    // 1. Profesor inicia sesión por /login/academico y aterriza en /profesor
    await loginAsTeacher(page);
    await expect(page.getByRole('heading', { name: /hola/i })).toBeVisible();
    await expect(page.getByText('Resultados de los tests')).toBeVisible();
    await expect(page.getByText('Mis clases')).toBeVisible();

    // Comprobar que Ajustes en modo educativo vuelve a /profesor
    await page.goto('/ajustes');
    await expect(page.getByRole('heading', { name: 'Ajustes' })).toBeVisible();
    await page.getByRole('button', { name: 'Volver' }).click();
    await expect(page).toHaveURL(/\/profesor/);

    // 2. Crear nueva clase con curso y código personalizado
    await page.getByRole('button', { name: /\+ crear clase/i }).click();
    await expect(page).toHaveURL(/\/profesor\/clases\/nueva/);
    await page.getByLabel(/nombre de la clase/i).fill(className);
    await page.getByRole('radio', { name: '2º ESO' }).click();
    await expect(page.getByText(/Nivel del test:/)).toBeVisible();
    await page.getByRole('radio', { name: 'Lo escribo yo' }).click();
    await page.getByLabel('Código de clase').fill(classCode);
    await page.getByRole('button', { name: 'Crear clase y añadir alumnos' }).click();
    await expect(page).toHaveURL(new RegExp(`/profesor/clases/${classCode}`), { timeout: 20_000 });

    // 3. Dar de alta un alumno en la pestaña Alumnos
    if (!page.url().includes('/alumnos')) {
      await page.getByRole('link', { name: /alumnos/i }).click();
    }
    await expect(page).toHaveURL(new RegExp(`/profesor/clases/${classCode}/alumnos`));
    await page.getByLabel(/^nombre$/i).fill('Nuria');
    await page.getByLabel(/apellidos/i).fill('Soler Ruiz');
    await page.getByLabel(/correo/i).fill(studentEmail);
    await page.getByRole('button', { name: 'Añadir alumno' }).click();
    await expect(page.getByText('Nuria Soler Ruiz')).toBeVisible();

    // 4. Configurar el Test Final (NM-33): añadir pregunta propia V/F y publicar
    await page.getByRole('radio', { name: 'Test', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/profesor/clases/${classCode}/test`));
    await expect(page.getByRole('radiogroup', { name: /nivel de las preguntas/i })).toBeVisible();

    // Crear pregunta propia de Verdadero / Falso
    await page.getByRole('button', { name: /añadir pregunta propia/i }).click();
    await expect(page).toHaveURL(new RegExp(`/profesor/clases/${classCode}/test/pregunta`));
    await page.getByRole('radio', { name: 'Verdadero / Falso' }).click();
    await page.getByLabel(/enunciado/i).fill('El naranjo amargo es un árbol típico de las calles de València.');
    await page.getByRole('button', { name: 'Añadir al test' }).click();
    await expect(page).toHaveURL(new RegExp(`/profesor/clases/${classCode}/test$`));
    await expect(page.getByText('El naranjo amargo es un árbol típico de las calles de València.')).toBeVisible();

    // Publicar test
    await page.getByRole('button', { name: /publicar test/i }).click();
    await expect(page.getByText('TEST PUBLICADO', { exact: true })).toBeVisible();

    // 5. Sesión de la alumna en un contexto independiente (su propio dispositivo, NM-33 · PA 4252)
    const studentContext = await browser.newContext({ reducedMotion: 'reduce' });
    const studentPage = await studentContext.newPage();
    try {
      await loginAsStudent(studentPage, classCode, studentEmail);
      await expect(studentPage.getByText(new RegExp(classCode))).toBeVisible();

      const startTestBtn = studentPage.getByRole('button', { name: 'Empezar el test' });
      await expect(startTestBtn).toBeVisible();
      await startTestBtn.click();
      await expect(studentPage).toHaveURL(/\/alumno\/test/);

      // PA 4252: comprobar que «Siguiente» está deshabilitado antes de seleccionar respuesta
      await expect(studentPage.getByRole('button', { name: 'Siguiente' })).toBeDisabled();

      // Responder cada pregunta con feedback inmediato en servidor hasta pulsar Terminar
      for (let step = 0; step < 25; step += 1) {
        await expect(studentPage.getByRole('progressbar', { name: 'Progreso del test' })).toBeVisible();
        const firstOption = studentPage.locator('ul li button').first();
        await expect(firstOption).toBeVisible();
        await firstOption.click();

        // Feedback instantáneo de corrección (¡Correcto! o No es esa.)
        await expect(studentPage.getByText(/¡Correcto!|No es esa\./)).toBeVisible();

        const finishBtn = studentPage.getByRole('button', { name: 'Terminar' });
        if (await finishBtn.isVisible().catch(() => false)) {
          await finishBtn.click();
          break;
        }
        await studentPage.getByRole('button', { name: 'Siguiente' }).click();
      }

      // 6. Pantalla de resultado del alumno (aro de aciertos + nota)
      await expect(studentPage).toHaveURL(/\/alumno\/resultado/, { timeout: 20_000 });
      await expect(studentPage.getByRole('heading', { name: 'Tu resultado' })).toBeVisible();
      await expect(studentPage.getByText(/Nota /)).toBeVisible();
      await expect(studentPage.getByText('aciertos')).toBeVisible();
    } finally {
      await studentContext.close();
    }

    // 7. En la sesión del profesor, verificar resultados agregados (1/1 han hecho el test, distribución y acierto por pregunta)
    await page.getByRole('radio', { name: 'Resultados', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/profesor/clases/${classCode}/resultados`));
    await expect(page.getByText('1/1')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Distribución de notas' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Acierto por pregunta' })).toBeVisible();

    // Y en la pestaña Alumnos, Nuria ya no figura como Pendiente
    await page.getByRole('radio', { name: 'Alumnos', exact: true }).click();
    await expect(page.getByText('Nuria Soler Ruiz')).toBeVisible();
    await expect(page.getByText('Pendiente')).toHaveCount(0);
  });
});
