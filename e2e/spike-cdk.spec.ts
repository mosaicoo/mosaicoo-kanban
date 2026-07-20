import { expect, Page, test } from '@playwright/test';

/**
 * Spike D0 — veredito CDK: com listas ISOLADAS (connectedTo explícito, sem
 * cdkDropListGroup), os 4 níveis convivem? Tudo aqui é dirigido por MOUSE —
 * o que o HTML5 nativo não permitia testar.
 */

const columnOrder = (page: Page) =>
  page
    .locator('[data-column-header]')
    .evaluateAll((els) => els.map((el) => el.getAttribute('data-column-header')));

const laneOrder = (page: Page) =>
  page
    .locator('[data-lane-header]')
    .evaluateAll((els) => els.map((el) => el.getAttribute('data-lane-header')));

async function dragByMouse(
  page: Page,
  source: string,
  target: string,
  targetOffsetY = 0.5,
): Promise<void> {
  const from = await page.locator(source).boundingBox();
  const to = await page.locator(target).boundingBox();
  if (!from || !to) throw new Error(`sem bounding box: ${source} → ${target}`);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 10, from.y + from.height / 2, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height * targetOffsetY, { steps: 16 });
  await page.waitForTimeout(220);
  await page.mouse.up();
  // settle: o preview anima até o destino (~180ms) e os clones saem do DOM —
  // sem isto, o próximo mousedown é engolido e locators ficam ambíguos
  await page.waitForTimeout(320);
}

test('E1: coluna reordena por MOUSE (handle) e cards seguem intactos', async ({ page }) => {
  await page.goto('/');
  await expect.poll(() => columnOrder(page)).toEqual([
    'backlog', 'todo', 'doing', 'done', 'archived',
  ]);

  // arrasta a coluna 'todo' (pelo handle) para a posição do 'backlog'
  await dragByMouse(
    page,
    '[data-column-header="todo"] .mkb-col-grip',
    '[data-column-header="backlog"]',
  );
  await expect.poll(() => columnOrder(page)).toEqual([
    'todo', 'backlog', 'doing', 'done', 'archived',
  ]);

  // cards continuam arrastáveis DEPOIS do reorder de coluna
  await dragByMouse(page, '[data-item="MKB-1"]', '[data-column="todo"]', 0.9);
  await expect(page.locator('[data-column="todo"] [data-item="MKB-1"]')).toBeVisible();
});

test('E1: arrastar card NÃO move a coluna; arrastar coluna NÃO move cards', async ({ page }) => {
  await page.goto('/');
  const before = await columnOrder(page);
  // arrasta um card horizontalmente por cima dos headers de outras colunas
  await dragByMouse(page, '[data-item="MKB-5"]', '[data-column="done"]', 0.9);
  expect(await columnOrder(page)).toEqual(before); // colunas intactas
  await expect(page.locator('[data-column="done"] [data-item="MKB-5"]')).toBeVisible();

  // arrasta a coluna 'done' (com MKB-5 dentro) para a posição do 'todo' —
  // o elemento arrastado assume o índice do alvo
  await dragByMouse(
    page,
    '[data-column-header="done"] .mkb-col-grip',
    '[data-column-header="todo"]',
  );
  await expect.poll(() => columnOrder(page)).toEqual([
    'backlog', 'done', 'todo', 'doing', 'archived',
  ]);
  // o card permaneceu na coluna movida
  await expect(page.locator('[data-column="done"] [data-item="MKB-5"]')).toBeVisible();
});

test('E2: lane reordena por MOUSE na grade e a linha inteira acompanha', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Template de domínio').selectOption('portuario');
  await expect.poll(() => laneOrder(page)).toEqual([
    'T1 — Granéis', 'T2 — Contêineres', 'T3 — Líquidos',
  ]);

  await dragByMouse(
    page,
    '[data-lane-header="T3 — Líquidos"] .mkb-col-grip',
    '[data-lane-header="T1 — Granéis"]',
    0.2,
  );
  await expect.poll(() => laneOrder(page)).toEqual([
    'T3 — Líquidos', 'T1 — Granéis', 'T2 — Contêineres',
  ]);
  await expect(
    page.locator('[data-lane="T3 — Líquidos"][data-column="fila"] [data-item="NAV-107"]'),
  ).toBeVisible();

  // cards seguem movendo entre células após o reorder de lane
  const cell = (col: string, lane: string) =>
    page.locator(`[data-column="${col}"][data-lane="${lane}"]`);
  await dragByMouse(page, '[data-item="NAV-101"]', '[data-column="fila"][data-lane="T1 — Granéis"]', 0.5);
  await expect(cell('fila', 'T1 — Granéis').locator('[data-item="NAV-101"]')).toBeVisible();
});

test('E3: entry (bloco items declarativo) reordena no card sem movê-lo; check atualiza progresso', async ({ page }) => {
  await page.goto('/');
  const entryOrder = () =>
    page
      .locator('[data-item="MKB-1"] [data-entry]')
      .evaluateAll((els) => els.map((el) => el.getAttribute('data-entry')));
  await expect.poll(entryOrder).toEqual(['s1', 's2', 's3']);

  // arrasta a entry s3 (pelo handle próprio) para cima da s1
  const grip = page.locator('[data-entry="s3"] .mkb-entry-grip');
  const target = page.locator('[data-entry="s1"]');
  const from = await grip.boundingBox();
  const to = await target.boundingBox();
  await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.mouse.move(from!.x + 10, from!.y, { steps: 4 });
  await page.mouse.move(to!.x + to!.width / 2, to!.y - 4, { steps: 12 });
  await page.waitForTimeout(220);
  await page.mouse.up();
  await page.waitForTimeout(320);

  await expect.poll(entryOrder).toEqual(['s3', 's1', 's2']);
  // o CARD não saiu do lugar
  await expect(page.locator('[data-column="backlog"] [data-item="MKB-1"]')).toBeVisible();

  // check via comando updateEntry: progresso 1/3 → 2/3
  const progress = page.locator('[data-item="MKB-1"] .mkb-entries-count');
  await expect(progress).toHaveText('1/3');
  await page.locator('[data-entry="s2"] .mkb-entry-check').click();
  await expect(progress).toHaveText('2/3');
});

test('D4: move-across — entry arrastada para OUTRO card', async ({ page }) => {
  await page.goto('/');
  const entriesOf = (card: string) =>
    page
      .locator(`[data-item="${card}"] [data-entry]`)
      .evaluateAll((els) => els.map((el) => el.getAttribute('data-entry')));
  await expect.poll(() => entriesOf('MKB-1')).toEqual(['s1', 's2', 's3']);
  await expect.poll(() => entriesOf('MKB-3')).toEqual(['s4', 's5']);

  // arrasta s2 (MKB-1/backlog) para a lista de entries do MKB-3 (todo)
  const grip = page.locator('[data-entry="s2"] .mkb-entry-grip');
  const target = page.locator('[data-item="MKB-3"] .mkb-entries-list');
  const from = await grip.boundingBox();
  const to = await target.boundingBox();
  await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.mouse.move(from!.x + 12, from!.y, { steps: 4 });
  await page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height / 2, { steps: 16 });
  await page.waitForTimeout(220);
  await page.mouse.up();
  await page.waitForTimeout(320);

  await expect.poll(() => entriesOf('MKB-1')).toEqual(['s1', 's3']);
  await expect.poll(() => entriesOf('MKB-3')).toContain('s2');
  // nenhum CARD mudou de coluna no processo
  await expect(page.locator('[data-column="backlog"] [data-item="MKB-1"]')).toBeVisible();
  await expect(page.locator('[data-column="todo"] [data-item="MKB-3"]')).toBeVisible();
});

test('D4: teclado — Ctrl+↓ move a entry focada dentro do card', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-entry="s1"]').focus();
  await page.keyboard.press('Control+ArrowDown');
  await expect
    .poll(() =>
      page
        .locator('[data-item="MKB-1"] [data-entry]')
        .evaluateAll((els) => els.map((el) => el.getAttribute('data-entry'))),
    )
    .toEqual(['s2', 's1', 's3']);
  await expect(page.locator('[data-entry="s1"]')).toBeFocused(); // foco preservado
});

test('D4: card.dragHandle — corpo não arrasta, alça arrasta', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Template de domínio').selectOption('imobiliario');
  await expect(page.locator('[data-item="IMB-01"] .mkb-card-grip')).toBeVisible();

  // press-and-drag pelo CORPO do card: não move
  const card = page.locator('[data-item="IMB-01"]');
  const target = page.locator('[data-column="qualificacao"]');
  let from = await card.boundingBox();
  let to = await target.boundingBox();
  await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height / 2, { steps: 12 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await expect(page.locator('[data-column="novo"] [data-item="IMB-01"]')).toBeVisible();

  // pela ALÇA: move (novo → qualificacao é transição permitida)
  const grip = page.locator('[data-item="IMB-01"] .mkb-card-grip');
  from = await grip.boundingBox();
  to = await target.boundingBox();
  await page.mouse.move(from!.x + 4, from!.y + 4);
  await page.mouse.down();
  await page.mouse.move(from!.x + 16, from!.y + 8, { steps: 4 });
  await page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height * 0.7, { steps: 16 });
  await page.waitForTimeout(220);
  await page.mouse.up();
  await expect(
    page.locator('[data-column="qualificacao"] [data-item="IMB-01"]'),
  ).toBeVisible();
});

test('E4: guarda — press-and-drag a partir de um BOTÃO não move o card', async ({ page }) => {
  await page.goto('/');
  const button = page.locator('[data-item="MKB-1"] .mkb-action');
  const target = page.locator('[data-column="todo"]');
  const from = await button.boundingBox();
  const to = await target.boundingBox();
  await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height * 0.8, { steps: 12 });
  await page.waitForTimeout(150);
  await page.mouse.up();

  await expect(page.locator('[data-column="backlog"] [data-item="MKB-1"]')).toBeVisible();
  await expect(page.locator('[data-column="todo"] [data-item="MKB-1"]')).toHaveCount(0);

  // e o clique normal no botão continua funcionando (dispara itemAction)
  await button.click();
  await expect(page.locator('.pg-toast')).toContainText('abrir');
});

test('E4: Esc cancela o drag de card em andamento', async ({ page }) => {
  await page.goto('/');
  const card = page.locator('[data-item="MKB-1"]');
  const target = page.locator('[data-column="todo"]');
  const from = await card.boundingBox();
  const to = await target.boundingBox();
  await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height * 0.8, { steps: 12 });
  await page.waitForTimeout(150);
  await page.keyboard.press('Escape'); // cancela no meio do gesto
  await page.mouse.up(); // mouseup residual (o sintético já encerrou)

  await expect(page.locator('[data-column="backlog"] [data-item="MKB-1"]')).toBeVisible();
  await expect(page.locator('[data-column="todo"] [data-item="MKB-1"]')).toHaveCount(0);
});
