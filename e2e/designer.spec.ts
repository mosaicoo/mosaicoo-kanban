import { expect, test } from '@playwright/test';

/**
 * Designer do Board (entry point opt-in @mosaicoo/kanban/designer):
 * edição → preview ao vivo, validação que rejeita sem derrubar, tema por token.
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('toggle-designer').click();
  await expect(page.getByText('Designer do Board')).toBeVisible();
  await expect(page.getByText('Config válida')).toBeVisible();
});

test('editar o título de uma coluna reflete no preview ao vivo', async ({ page }) => {
  const titulo = page.getByLabel('Título').first();
  await expect(titulo).toHaveValue('Backlog');

  await titulo.fill('Backlog Editado');

  await expect(page.locator('[data-column-header="backlog"]')).toContainText(
    'Backlog Editado',
  );
});

test('JSON inválido é rejeitado sem derrubar o preview', async ({ page }) => {
  await page.getByRole('tab', { name: 'JSON' }).click();
  await page.locator('.mkbd-json').fill('{"columns": []}');
  await page.getByRole('button', { name: 'Aplicar JSON' }).click();

  await expect(page.getByText('Importação rejeitada')).toBeVisible();
  // o preview continua com a última config boa
  await expect(page.locator('[data-column-header="backlog"]')).toBeVisible();
});

test('design file sem theme zera os tokens; config pura preserva', async ({ page }) => {
  const preview = page.locator('.mkbd-preview-board');
  const json = page.locator('.mkbd-json');

  await page.getByRole('tab', { name: 'Tema' }).click();
  await page.getByLabel('Entre cartões').fill('24px');
  await expect(preview).toHaveAttribute('style', /--mkb-card-gap: 24px/);

  // config PURA: só estrutura, mantém o tema em edição
  await page.getByRole('tab', { name: 'JSON' }).click();
  const config = await json.inputValue();
  await page.getByRole('button', { name: 'Aplicar JSON' }).click();
  await expect(preview).toHaveAttribute('style', /--mkb-card-gap: 24px/);

  // design file SEM theme: descreve o design inteiro, então volta ao padrão
  await json.fill(JSON.stringify({ version: 1, config: JSON.parse(config) }));
  await page.getByRole('button', { name: 'Aplicar JSON' }).click();
  await expect(preview).toHaveAttribute('style', '');
  await expect(page.getByRole('button', { name: 'Exportar CSS' })).toBeDisabled();
  // e o textarea passa a mostrar a config canônica, não o wrapper aplicado
  await expect(json).not.toHaveValue(/"version"/);
});

test('token de tema alterado aplica no preview e habilita Exportar CSS', async ({ page }) => {
  const exportCss = page.getByRole('button', { name: 'Exportar CSS' });
  await expect(exportCss).toBeDisabled();

  await page.getByRole('tab', { name: 'Tema' }).click();
  await page.getByLabel('Entre cartões').fill('24px');

  await expect(page.locator('.mkbd-preview-board')).toHaveAttribute(
    'style',
    /--mkb-card-gap: 24px/,
  );
  await expect(exportCss).toBeEnabled();
});
