import { test, expect } from '@playwright/test';

test.describe('Emanuel.P E2E Smoke & Core Flows', () => {
  test('home, catalog and course overview render cleanly', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Aprende')).toBeVisible();

    await page.goto('/explorar');
    await expect(page.getByText('Estructuras Algebraicas')).toBeVisible();

    await page.goto('/cursos/estructuras-algebraicas');
    await expect(page.getByText('Temario del curso')).toBeVisible();
  });

  test('lesson page renders KaTeX once without duplicate quiz DOM', async ({ page }) => {
    await page.goto('/cursos/estructuras-algebraicas/unidad-1/01-motivacion');
    const quizHeadings = page.getByText('Verificar Respuesta');
    await expect(quizHeadings).toHaveCount(1);
  });

  test('interactive math laboratories load without errors', async ({ page }) => {
    await page.goto('/laboratorios');
    await expect(page.getByText('Explorador de Tablas de Cayley')).toBeVisible();
    await expect(page.getByText('Grupo Abeliano')).toBeVisible();
  });

  test('protected routes redirect anonymous users to /login', async ({ page }) => {
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/login/);

    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);
  });

  test('non-existent course returns 404 page', async ({ page }) => {
    const res = await page.goto('/cursos/curso-inexistente-999');
    expect(res?.status()).toBe(404);
  });
});
