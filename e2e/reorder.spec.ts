import { expect, Page, test } from '@playwright/test';

const columnOrder = (page: Page) =>
  page
    .locator('[data-column-header]')
    .evaluateAll((els) => els.map((el) => el.getAttribute('data-column-header')));

const laneOrder = (page: Page) =>
  page
    .locator('[data-lane-header]')
    .evaluateAll((els) => els.map((el) => el.getAttribute('data-lane-header')));

// O reorder por ARRASTE usa HTML5 DnD nativo (isolado do CDK dos cartões) — o
// page.mouse do Playwright não dispara esses eventos de forma confiável, então
// o E2E cobre o caminho por TECLADO (mesmo comando moveGroup do core; o arraste
// é validado manualmente no browser). A cobertura de commit/rollback/tempo real
// do drag mora nos specs de unidade dos adapters.

test('colunas: reordena por teclado (Ctrl+setas) com foco preservado', async ({ page }) => {
  await page.goto('/');
  await expect
    .poll(() => columnOrder(page))
    .toEqual(['backlog', 'todo', 'doing', 'done', 'archived']);

  await page.locator('[data-column-header="backlog"]').focus();
  await page.keyboard.press('Control+ArrowRight');

  await expect
    .poll(() => columnOrder(page))
    .toEqual(['todo', 'backlog', 'doing', 'done', 'archived']);
  await expect(page.locator('[data-column-header="backlog"]')).toBeFocused();
});

test('colunas: a nova ordem persiste após recarregar', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-column-header="done"]').focus();
  await page.keyboard.press('Control+ArrowLeft'); // done sobe uma posição
  await expect
    .poll(() => columnOrder(page))
    .toEqual(['backlog', 'todo', 'done', 'doing', 'archived']);

  await page.reload();
  await expect
    .poll(() => columnOrder(page))
    .toEqual(['backlog', 'todo', 'done', 'doing', 'archived']);
});

test('lanes: reordena por teclado (Ctrl+↑/↓) na grade de swimlanes', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Template de domínio').selectOption('portuario');
  await expect
    .poll(() => laneOrder(page))
    .toEqual(['T1 — Granéis', 'T2 — Contêineres', 'T3 — Líquidos']);

  await page.locator('[data-lane-header="T1 — Granéis"]').focus();
  await page.keyboard.press('Control+ArrowDown');

  await expect
    .poll(() => laneOrder(page))
    .toEqual(['T2 — Contêineres', 'T1 — Granéis', 'T3 — Líquidos']);
  // a célula acompanha a lane (NAV-101 seguiu na Fila/Esperado de T1)
  await expect(
    page.locator('[data-lane="T1 — Granéis"][data-column="esperado"] [data-item="NAV-101"]'),
  ).toBeVisible();
});

test('cartões continuam arrastáveis com reorder habilitado (não regrediu)', async ({ page }) => {
  await page.goto('/');
  const itemsIn = (col: string) =>
    page.locator(`[data-column="${col}"] [data-item]`);
  // arrasta MKB-1 (backlog) para 'todo' — o card DnD do CDK segue intacto
  const card = page.locator('[data-item="MKB-1"]');
  const target = page.locator('[data-column="todo"]');
  const from = await card.boundingBox();
  const to = await target.boundingBox();
  await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.mouse.move(from!.x + from!.width / 2 + 12, from!.y + from!.height / 2, { steps: 4 });
  await page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height - 20, { steps: 16 });
  await page.waitForTimeout(200);
  await page.mouse.up();
  await expect(itemsIn('todo')).toHaveCount(3);
  await expect(page.locator('[data-column="todo"] [data-item="MKB-1"]')).toBeVisible();
});
