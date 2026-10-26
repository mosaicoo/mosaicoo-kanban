import { Component, signal, ChangeDetectionStrategy } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { KanbanBlock, KanbanItem, KanbanRegistry } from '@mosaicoo/kanban/core';

import {
  KanbanBlockActionEvent,
  KanbanEntryActionEvent,
  KanbanEntryCheckEvent,
  MosKanbanCardBlocks,
} from './mos-kanban-card-blocks';

@Component({
  imports: [MosKanbanCardBlocks],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <mos-kanban-card-blocks
      [blocks]="blocks()"
      [item]="item()"
      [registry]="registry"
      [locale]="'pt-BR'"
      [column]="column()"
      (action)="last = $event"
      (entryCheck)="lastCheck = $event"
      (entryAction)="lastEntryAction = $event"
      (entryMove)="lastEntryMove = $event"
    />
  `,
})
class Host {
  readonly blocks = signal<KanbanBlock[]>([]);
  readonly item = signal<KanbanItem>({ id: '1' });
  readonly column = signal<string | undefined>(undefined);
  readonly registry = new KanbanRegistry();
  last: KanbanBlockActionEvent | null = null;
  lastCheck: KanbanEntryCheckEvent | null = null;
  lastEntryAction: KanbanEntryActionEvent | null = null;
  lastEntryMove: unknown = null;
}

describe('MosKanbanCardBlocks', () => {
  let host: Host;
  let el: HTMLElement;
  const render = async () => {
    const fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    return fixture;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
  });

  it('o MESMO tipo repete quantas vezes quiser (3 datetimes distintos)', async () => {
    const fixture = await render();
    host.item.set({
      id: '1',
      criado: '2026-03-01T09:00:00Z',
      visto: '2026-03-02T09:00:00Z',
      contato: '2026-03-03T09:00:00Z',
    });
    host.blocks.set([
      { type: 'date', field: 'criado', label: 'criado' },
      { type: 'date', field: 'visto', label: 'visto' },
      { type: 'date', field: 'contato', label: 'contato' },
    ]);
    await fixture.whenStable();
    const dates = el.querySelectorAll('.mkb-block-date');
    expect(dates).toHaveLength(3);
    expect(el.textContent).toContain('criado');
    expect(el.textContent).toContain('contato');
  });

  it('text/number/facts renderizam valor formatado', async () => {
    const fixture = await render();
    host.item.set({ id: '1', nome: 'Apto', valor: 3500, quartos: 2 });
    host.blocks.set([
      { type: 'text', field: 'nome', variant: 'title' },
      { type: 'number', field: 'valor', style: 'currency', currency: 'BRL', suffix: '/mês' },
      { type: 'facts', items: [{ field: 'quartos', icon: 'bed', suffix: ' q' }] },
    ]);
    await fixture.whenStable();
    expect(el.querySelector('.mkb-variant-title')?.textContent).toContain('Apto');
    expect(el.querySelector('.mkb-block-number')?.textContent).toContain('/mês');
    expect(el.querySelector('.mkb-block-facts')?.textContent).toContain('2 q');
  });

  it('classes-base + classes do host + tom (contrato de estilo)', async () => {
    const fixture = await render();
    host.item.set({ id: '1', nome: 'X' });
    host.blocks.set([{ type: 'text', field: 'nome', class: ['destaque', 'a-direita'] }]);
    await fixture.whenStable();
    const block = el.querySelector('.mkb-block-text')!;
    expect(block.classList).toContain('mkb-block');
    expect(block.classList).toContain('destaque');
    expect(block.classList).toContain('a-direita');
  });

  it('tag com map aplica label/tom/ícone por valor', async () => {
    const fixture = await render();
    host.registry.register('icon:check', '✓');
    host.item.set({ id: '1', status: 'ok' });
    host.blocks.set([
      {
        type: 'tag',
        field: 'status',
        map: { ok: { label: 'Fechado', tone: 'success', icon: 'check' } },
      },
    ]);
    await fixture.whenStable();
    const tag = el.querySelector('.mkb-block-tag')!;
    expect(tag.classList).toContain('mkb-tone-success');
    expect(tag.textContent).toContain('Fechado');
    expect(tag.textContent).toContain('✓');
  });

  it('bloco vazio sem valor não renderiza (hideWhenEmpty implícito)', async () => {
    const fixture = await render();
    host.item.set({ id: '1' });
    host.blocks.set([{ type: 'text', field: 'inexistente' }]);
    await fixture.whenStable();
    expect(el.querySelector('.mkb-block-text')).toBeNull();
  });

  it('row aninha blocos (recursivo)', async () => {
    const fixture = await render();
    host.item.set({ id: '1', a: 'A', b: 'B' });
    host.blocks.set([
      {
        type: 'row',
        align: 'between',
        blocks: [
          { type: 'text', field: 'a' },
          { type: 'text', field: 'b' },
        ],
      },
    ]);
    await fixture.whenStable();
    expect(el.querySelector('.mkb-block-row.mkb-row-between')).toBeTruthy();
    expect(el.querySelectorAll('.mkb-block-text')).toHaveLength(2);
  });

  it('actions respeita when.column e emite (action)', async () => {
    const fixture = await render();
    host.item.set({ id: '1' });
    host.column.set('qualificado');
    host.blocks.set([
      {
        type: 'actions',
        items: [
          { id: 'agendar', label: 'Agendar', when: { column: 'qualificado' } },
          { id: 'faturar', label: 'Faturar', when: { column: 'contrato' } },
        ],
      },
    ]);
    await fixture.whenStable();
    const buttons = el.querySelectorAll('.mkb-action');
    expect(buttons).toHaveLength(1); // só a que casa a coluna
    (buttons[0] as HTMLButtonElement).click();
    expect(host.last).toEqual({ item: host.item(), actionId: 'agendar' });
  });

  it('bloco items: entries, progresso, done e maxVisible', async () => {
    const fixture = await render();
    host.item.set({
      id: '1',
      tarefas: [
        { id: 't1', label: 'Primeira', done: true },
        { id: 't2', label: 'Segunda', done: false },
        { id: 't3', label: 'Terceira', done: false },
      ],
    });
    host.blocks.set([
      {
        type: 'items',
        field: 'tarefas',
        checkField: 'done',
        capabilities: ['check'],
        showProgress: true,
        maxVisible: 2,
      },
    ]);
    await fixture.whenStable();
    expect(el.querySelectorAll('[data-entry]')).toHaveLength(2); // maxVisible
    expect(el.querySelector('.mkb-entries-more')?.textContent).toContain('+1');
    expect(el.querySelector('.mkb-entries-count')?.textContent).toContain('1/3');
    expect(el.querySelector('[data-entry="t1"] .mkb-entry-label')?.classList).toContain('is-done');
    expect(el.querySelector('.mkb-entry-grip')).toBeNull(); // sem 'reorder'
  });

  it('bloco items: check emite entryCheck com o valor alternado', async () => {
    const fixture = await render();
    host.item.set({ id: 'c9', lista: [{ id: 'x', label: 'X', ok: false }] });
    host.blocks.set([{ type: 'items', field: 'lista', checkField: 'ok', capabilities: ['check'] }]);
    await fixture.whenStable();
    (el.querySelector('.mkb-entry-check') as HTMLInputElement).click();
    expect(host.lastCheck).toEqual({
      cardId: 'c9',
      field: 'lista',
      entryId: 'x',
      checkField: 'ok',
      value: true,
    });
  });

  it('bloco items: ação por entry emite entryAction', async () => {
    const fixture = await render();
    host.item.set({ id: 'c1', lista: [{ id: 'x', label: 'X' }] });
    host.blocks.set([
      {
        type: 'items',
        field: 'lista',
        capabilities: ['action'],
        actions: [{ id: 'abrir', label: 'Abrir' }],
      },
    ]);
    await fixture.whenStable();
    (el.querySelector('[data-entry-action="abrir"]') as HTMLButtonElement).click();
    expect(host.lastEntryAction).toMatchObject({
      card: { id: 'c1' },
      entry: { id: 'x' },
      actionId: 'abrir',
    });
  });

  it('bloco items: Ctrl+↓ move a entry focada e emite entryMove', async () => {
    const fixture = await render();
    host.item.set({
      id: 'c1',
      lista: [
        { id: 'x', label: 'X' },
        { id: 'y', label: 'Y' },
      ],
    });
    host.blocks.set([{ type: 'items', field: 'lista', capabilities: ['reorder'] }]);
    await fixture.whenStable();
    const row = el.querySelector('[data-entry="x"]') as HTMLElement;
    expect(row.getAttribute('tabindex')).toBe('0');
    row.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', ctrlKey: true, bubbles: true }),
    );
    expect(host.lastEntryMove).toEqual({
      cardId: 'c1',
      field: 'lista',
      entryId: 'x',
      index: 1,
    });
    // sem Ctrl não move
    host.lastEntryMove = null;
    row.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(host.lastEntryMove).toBeNull();
  });

  it("bloco items: 'move-across' implica reorder (grip presente)", async () => {
    const fixture = await render();
    host.item.set({ id: 'c1', lista: [{ id: 'x', label: 'X' }] });
    host.blocks.set([{ type: 'items', field: 'lista', capabilities: ['move-across'] }]);
    await fixture.whenStable();
    expect(el.querySelector('.mkb-entry-grip')).toBeTruthy();
  });

  it('custom renderer do registry injeta conteúdo do host', async () => {
    const fixture = await render();
    host.registry.register('renderer:mapa', (item: KanbanItem) => `<b>mapa ${item.id}</b>`);
    host.item.set({ id: '42' });
    host.blocks.set([{ type: 'custom', renderer: 'mapa' }]);
    await fixture.whenStable();
    expect(el.querySelector('.mkb-block-custom')?.innerHTML).toContain('mapa 42');
  });
});
