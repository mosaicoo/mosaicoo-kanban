import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { KanbanBlock, KanbanItem, KanbanRegistry } from '@mosaicoo/kanban/core';

import {
  KanbanBlockActionEvent,
  MosKanbanCardBlocks,
} from './mos-kanban-card-blocks';

@Component({
  imports: [MosKanbanCardBlocks],
  template: `
    <mos-kanban-card-blocks
      [blocks]="blocks()"
      [item]="item()"
      [registry]="registry"
      [locale]="'pt-BR'"
      [column]="column()"
      (action)="last = $event"
    />
  `,
})
class Host {
  readonly blocks = signal<KanbanBlock[]>([]);
  readonly item = signal<KanbanItem>({ id: '1' });
  readonly column = signal<string | undefined>(undefined);
  readonly registry = new KanbanRegistry();
  last: KanbanBlockActionEvent | null = null;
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
      { type: 'tag', field: 'status', map: { ok: { label: 'Fechado', tone: 'success', icon: 'check' } } },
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
      { type: 'row', align: 'between', blocks: [
        { type: 'text', field: 'a' },
        { type: 'text', field: 'b' },
      ] },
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
      { type: 'actions', items: [
        { id: 'agendar', label: 'Agendar', when: { column: 'qualificado' } },
        { id: 'faturar', label: 'Faturar', when: { column: 'contrato' } },
      ] },
    ]);
    await fixture.whenStable();
    const buttons = el.querySelectorAll('.mkb-action');
    expect(buttons).toHaveLength(1); // só a que casa a coluna
    (buttons[0] as HTMLButtonElement).click();
    expect(host.last).toEqual({ item: host.item(), actionId: 'agendar' });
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
