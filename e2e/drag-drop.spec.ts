import { expect, Page, test } from '@playwright/test';

/** Arrasta um cartão até o corpo de uma coluna com passos de mouse reais
 * (o CDK exige mousemove além do threshold antes de iniciar o drag). */
async function dragCard(page: Page, itemId: string, targetColumn: string): Promise<void> {
  const card = page.locator(`[data-item="${itemId}"]`);
  const target = page.locator(`[data-column="${targetColumn}"]`);
  const from = await card.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error('cartão ou coluna sem bounding box');

  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height - 24, { steps: 16 });
  await page.mouse.up();
}

const itemsOf = (page: Page, column: string) =>
  page.locator(`[data-column="${column}"] [data-item]`);

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-column="todo"]')).toBeVisible();
});

test('arrasta cartão entre colunas e a contagem acompanha', async ({ page }) => {
  await dragCard(page, 'MKB-1', 'todo');
  await expect(itemsOf(page, 'todo')).toHaveCount(3);
  await expect(page.locator('[data-column="todo"] [data-item="MKB-1"]')).toBeVisible();
  await expect(itemsOf(page, 'backlog')).toHaveCount(1);
});

test('reordena dentro da coluna (ordem manual)', async ({ page }) => {
  const before = await itemsOf(page, 'todo').evaluateAll((els) =>
    els.map((el) => el.getAttribute('data-item')),
  );
  expect(before).toEqual(['MKB-3', 'MKB-4']);

  // arrasta MKB-4 para CIMA de MKB-3 (acima do topo do alvo, com pausa antes
  // do mouseup para o sort do CDK assentar)
  const card = page.locator('[data-item="MKB-4"]');
  const targetCard = page.locator('[data-item="MKB-3"]');
  const from = await card.boundingBox();
  const to = await targetCard.boundingBox();
  await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.mouse.move(from!.x + from!.width / 2 + 12, from!.y, { steps: 4 });
  await page.mouse.move(to!.x + to!.width / 2, to!.y - 8, { steps: 16 });
  await page.waitForTimeout(200);
  await page.mouse.up();

  const after = await itemsOf(page, 'todo').evaluateAll((els) =>
    els.map((el) => el.getAttribute('data-item')),
  );
  expect(after).toEqual(['MKB-4', 'MKB-3']);
});

test('WIP limit: coluna cheia recusa o drop e avisa', async ({ page }) => {
  // "Fazendo" tem limit 3 e começa com 2 — enche e tenta o quarto
  await dragCard(page, 'MKB-3', 'doing');
  await expect(itemsOf(page, 'doing')).toHaveCount(3);

  await dragCard(page, 'MKB-4', 'doing');
  await expect(itemsOf(page, 'doing')).toHaveCount(3); // recusado
  await expect(page.locator('[data-column="todo"] [data-item="MKB-4"]')).toBeVisible();
});

test('coluna travada (locked) não recebe nem libera cartões', async ({ page }) => {
  await dragCard(page, 'MKB-2', 'archived');
  await expect(itemsOf(page, 'archived')).toHaveCount(1); // só o MKB-9 original
  await expect(page.locator('[data-column="backlog"] [data-item="MKB-2"]')).toBeVisible();

  await dragCard(page, 'MKB-9', 'done');
  await expect(page.locator('[data-column="archived"] [data-item="MKB-9"]')).toBeVisible();
});

test('somente leitura desabilita o drag', async ({ page }) => {
  await page.getByLabel('Somente leitura').check();
  await expect(page.getByText('somente leitura').first()).toBeVisible();
  await dragCard(page, 'MKB-1', 'todo');
  await expect(page.locator('[data-column="backlog"] [data-item="MKB-1"]')).toBeVisible();
  await expect(itemsOf(page, 'todo')).toHaveCount(2);
});
