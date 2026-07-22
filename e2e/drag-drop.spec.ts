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
  await page.waitForTimeout(320); // settle do preview (clones saem do DOM)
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

  // poll: a animação de settle do preview (180ms) reinsere o item na lista
  await expect
    .poll(() =>
      itemsOf(page, 'todo').evaluateAll((els) =>
        els.map((el) => el.getAttribute('data-item')),
      ),
    )
    .toEqual(['MKB-4', 'MKB-3']);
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
  // ENTRAR: a célula travada nunca aceita o item — ele commita no último
  // container VÁLIDO do caminho (semântica CDK documentada no teste de
  // swimlanes), nunca em archived.
  await dragCard(page, 'MKB-2', 'archived');
  await expect(itemsOf(page, 'archived')).toHaveCount(1); // só o MKB-9 original
  await expect(
    page.locator('[data-column="archived"] [data-item="MKB-2"]'),
  ).toHaveCount(0);
  // segue no board (dentro de alguma coluna; o clone de preview fica fora)
  await expect(page.locator('[data-column] [data-item="MKB-2"]')).toBeVisible();

  // SAIR: item de coluna travada não arrasta para lugar nenhum
  await dragCard(page, 'MKB-9', 'done');
  await expect(page.locator('[data-column="archived"] [data-item="MKB-9"]')).toBeVisible();
});

test('swimlanes: move entre células e transição proibida é recusada', async ({ page }) => {
  await page.getByLabel('Template de domínio').selectOption('portuario');
  const cell = (col: string, lane: string) =>
    page.locator(`[data-column="${col}"][data-lane="${lane}"]`);
  await expect(cell('esperado', 'T1 — Granéis')).toBeVisible();

  // esperado → fila (permitida) dentro da lane T1
  const card = page.locator('[data-item="NAV-101"]');
  const target = cell('fila', 'T1 — Granéis');
  const from = await card.boundingBox();
  const to = await target.boundingBox();
  await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.mouse.move(from!.x + from!.width / 2 + 12, from!.y, { steps: 4 });
  await page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height / 2, { steps: 16 });
  await page.waitForTimeout(200);
  await page.mouse.up();
  await page.waitForTimeout(320); // settle: clones do preview saem do DOM
  await expect(
    cell('fila', 'T1 — Granéis').locator('[data-item="NAV-101"]'),
  ).toBeVisible();

  // fila → concluido é PROIBIDO (whitelist): a célula nem aceita o item.
  // Semântica do CDK: o placeholder (preview) fica no último container
  // VÁLIDO do caminho — 'atracado' — e é lá que o drop commita
  // (preview == commit; o usuário vê exatamente onde vai cair).
  const forbidden = cell('concluido', 'T1 — Granéis');
  const from2 = await page.locator('[data-item="NAV-101"]').boundingBox();
  const to2 = await forbidden.boundingBox();
  await page.mouse.move(from2!.x + from2!.width / 2, from2!.y + from2!.height / 2);
  await page.mouse.down();
  await page.mouse.move(from2!.x + from2!.width / 2 + 12, from2!.y, { steps: 4 });
  await page.mouse.move(to2!.x + to2!.width / 2, to2!.y + to2!.height / 2, { steps: 16 });
  await page.waitForTimeout(200);
  await page.mouse.up();
  await expect(forbidden.locator('[data-item="NAV-101"]')).toHaveCount(0);
  await expect(
    cell('atracado', 'T1 — Granéis').locator('[data-item="NAV-101"]'),
  ).toBeVisible();
});

test('teclado: Ctrl+setas movem, setas navegam o foco', async ({ page }) => {
  await page.locator('[data-item="MKB-1"]').focus();

  await page.keyboard.press('Control+ArrowRight'); // backlog → todo
  await expect(page.locator('[data-column="todo"] [data-item="MKB-1"]')).toBeVisible();
  await expect(page.locator('[data-item="MKB-1"]')).toBeFocused(); // foco preservado

  await page.keyboard.press('Control+ArrowUp'); // sobe na célula
  const readOrder = () =>
    page
      .locator('[data-column="todo"] [data-item]')
      .evaluateAll((els) => els.map((el) => el.getAttribute('data-item')));
  await expect.poll(readOrder).toEqual(['MKB-3', 'MKB-1', 'MKB-4']);

  await page.keyboard.press('ArrowDown'); // sem Ctrl: só navega o foco
  await expect(page.locator('[data-item="MKB-4"]')).toBeFocused();
  expect(await readOrder()).toEqual(['MKB-3', 'MKB-1', 'MKB-4']); // ordem intacta
});

test('coluna cheia rola por dentro (o fundo cobre todos os cartões)', async ({ page }) => {
  await page.getByLabel('Template de domínio').selectOption('stress');
  await expect(page.locator('[data-column="backlog"] [data-item]').first()).toBeVisible();

  const metricas = await page.locator('mos-kanban-column').first().evaluate((col) => {
    const corpo = col.querySelector('.mkb-cell-body')!;
    return {
      vazamentoDaColuna: col.scrollHeight - col.clientHeight,
      corpoRola: corpo.scrollHeight > corpo.clientHeight,
    };
  });

  // os cartões rolam DENTRO da célula; a coluna não transborda o próprio fundo
  expect(metricas.corpoRola).toBe(true);
  expect(metricas.vazamentoDaColuna).toBeLessThanOrEqual(2);
});

test('somente leitura desabilita o drag', async ({ page }) => {
  await page.getByLabel('Somente leitura').check();
  await expect(page.getByText('somente leitura').first()).toBeVisible();
  await dragCard(page, 'MKB-1', 'todo');
  await expect(page.locator('[data-column="backlog"] [data-item="MKB-1"]')).toBeVisible();
  await expect(itemsOf(page, 'todo')).toHaveCount(2);
});
