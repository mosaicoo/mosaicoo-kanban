import { expect, Page, test } from '@playwright/test';

/**
 * Designer do Board (entry point opt-in @mosaicoo/kanban/designer):
 * edição → preview ao vivo, validação que rejeita sem derrubar, tema por token.
 */

/** Abre o menu Exportar e devolve o item "Exportar CSS". */
async function openExportMenu(page: Page) {
  await page.getByRole('button', { name: 'Exportar', exact: true }).click();
  return page.getByRole('menuitem', { name: /Exportar CSS/ });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('toggle-designer').click();
  await expect(page.getByText('Designer do Board')).toBeVisible();
  await expect(page.getByText('Config válida')).toBeVisible();
});

/** Ids das linhas de coluna, na ordem em que aparecem no editor. */
const rowIds = (page: Page) =>
  page
    .locator('.mkbd-row-group .mkbd-field-mono input')
    .evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value));

test('arrastar a alça reordena a coluna (mesma ordem das setas)', async ({ page }) => {
  expect(await rowIds(page)).toEqual(['backlog', 'todo', 'doing', 'done', 'archived']);

  const handle = page.locator('.mkbd-row-group').first().locator('.mkbd-handle');
  const target = page.locator('.mkbd-row-group').nth(2);
  const from = await handle.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error('alça ou linha alvo sem bounding box');

  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  // passa do threshold e desce até a 3ª linha; pausa antes do up para o
  // sort do CDK assentar (mesma armadilha dos E2E do board)
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 + 14, { steps: 4 });
  await page.mouse.move(from.x + from.width / 2, to.y + to.height / 2, { steps: 16 });
  await page.waitForTimeout(200);
  await page.mouse.up();
  await page.waitForTimeout(320);

  expect(await rowIds(page)).toEqual(['todo', 'doing', 'backlog', 'done', 'archived']);
  // e o preview acompanha a nova ordem
  await expect(page.locator('[data-column-header]').first()).toContainText('A Fazer');
});

test('arrastar reordena os blocos do cartão', async ({ page }) => {
  await page.getByRole('tab', { name: 'Cartão' }).click();
  const tipos = () =>
    page.locator('.mkbd-block .mkbd-block-type').evaluateAll((els) => els.map((e) => e.textContent!.trim()));

  expect((await tipos())[0]).toBe('Texto');

  const handle = page.locator('.mkbd-block').first().locator('.mkbd-handle');
  const target = page.locator('.mkbd-block').nth(1);
  const from = await handle.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error('alça ou bloco alvo sem bounding box');

  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 + 14, { steps: 4 });
  await page.mouse.move(from.x + from.width / 2, to.y + to.height / 2 + 6, { steps: 16 });
  await page.waitForTimeout(200);
  await page.mouse.up();
  await page.waitForTimeout(320);

  // o bloco de texto desceu uma posição
  expect((await tipos())[1]).toBe('Texto');
});

test('criar regra de transição não trava a tela e o destino é combobox', async ({ page }) => {
  await page.getByRole('button', { name: 'Adicionar transição' }).click();

  // a tela continua respondendo (o <select multiple> antigo realimentava a
  // detecção de mudanças com um array novo a cada ciclo e travava aqui)
  const para = page.getByRole('button', { name: 'Para', exact: true });
  await expect(para).toHaveText('Qualquer');
  // nenhum <select> nativo no designer: a lista do SO não aceita estilo do DS
  expect(await page.locator('mos-kanban-designer select').count()).toBe(0);

  await para.click();
  await page.getByRole('menuitemcheckbox', { name: 'todo', exact: true }).click();
  await page.getByRole('menuitemcheckbox', { name: 'doing', exact: true }).click();
  await page.keyboard.press('Escape');

  await expect(para).toHaveText('todo, doing');

  // e o painel segue o §11 do DS (superfície card, item selecionado tonal)
  await para.click();
  const marcado = page.getByRole('menuitemcheckbox', { name: 'todo', exact: true });
  await expect(marcado).toHaveAttribute('aria-checked', 'true');
});

test('lista longa: painel rola e ganha busca; lista curta não', async ({ page }) => {
  await page.getByRole('tab', { name: 'Cartão' }).click();
  const tipo = page.getByRole('button', { name: 'Tipo do novo bloco' });
  await tipo.click();

  // 18 tipos não podem esticar o painel: ele limita a altura e rola
  const conteudo = page.locator('.mkbd-menu .mat-mdc-menu-content');
  const [visivel, total] = await conteudo.evaluate((el) => [el.clientHeight, el.scrollHeight]);
  expect(total).toBeGreaterThan(visivel);

  // acima do limiar, busca — e ela ignora acento
  const busca = page.getByRole('textbox', { name: 'Filtrar Tipo do novo bloco' });
  await expect(busca).toBeVisible();
  await busca.fill('icone');
  await expect(page.getByRole('menuitemradio')).toHaveCount(2);

  await page.getByRole('menuitemradio', { name: 'Ícone', exact: true }).click();
  await expect(tipo).toHaveText('Ícone');

  // lista curta continua direta, sem busca
  await page.getByRole('tab', { name: 'Pipeline' }).click();
  await page.getByRole('button', { name: 'Modo' }).click();
  await expect(page.locator('.mkbd-menu-search')).toHaveCount(0);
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
  // exato: o botão de restaurar do token também contém esse texto no aria-label
  await page.getByLabel('Entre cartões', { exact: true }).fill('24px');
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
  // e o textarea passa a mostrar a config canônica, não o wrapper aplicado
  await expect(json).not.toHaveValue(/"version"/);

  await expect(await openExportMenu(page)).toBeDisabled();
});

test('token de tema alterado aplica no preview e habilita Exportar CSS', async ({ page }) => {
  await expect(await openExportMenu(page)).toBeDisabled();
  await page.keyboard.press('Escape');

  await page.getByRole('tab', { name: 'Tema' }).click();
  // exato: o botão de restaurar do token também contém esse texto no aria-label
  await page.getByLabel('Entre cartões', { exact: true }).fill('24px');

  await expect(page.locator('.mkbd-preview-board')).toHaveAttribute(
    'style',
    /--mkb-card-gap: 24px/,
  );
  await expect(await openExportMenu(page)).toBeEnabled();
});
