import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { createBoard, KanbanBoard } from '@mosaicoo/kanban/core';

import { MosKanbanCardDef } from '../card/kanban-card-def';
import { MosKanbanBoard } from './mos-kanban-board';

@Component({
  imports: [MosKanbanBoard, MosKanbanCardDef],
  template: `
    <mos-kanban-board [board]="board()" [loading]="loading()" [error]="error()">
      @if (useTemplate()) {
        <ng-template mosKanbanCard let-item>
          <em class="custom-card">{{ item['title'] }}!</em>
        </ng-template>
      }
    </mos-kanban-board>
  `,
})
class Host {
  readonly board = signal<KanbanBoard | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly useTemplate = signal(false);
}

const demoBoard = () =>
  createBoard({
    columns: [{ id: 'todo', title: 'A Fazer' }, { id: 'done', limit: 2 }],
    items: [
      { id: '1', column: 'todo', title: 'Primeira' },
      { id: '2', column: 'todo', title: 'Segunda' },
    ],
  });

describe('MosKanbanBoard', () => {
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

  it('sem board: estado vazio', async () => {
    await render();
    expect(el.textContent).toContain('Nenhum board configurado');
  });

  it('loading e error têm precedência', async () => {
    const fixture = await render();
    host.loading.set(true);
    await fixture.whenStable();
    expect(el.querySelector('[aria-busy="true"]')).toBeTruthy();
    host.error.set('falha na API');
    await fixture.whenStable();
    expect(el.textContent).toContain('falha na API');
  });

  it('renderiza colunas, contagens (com WIP) e cartões default', async () => {
    const fixture = await render();
    host.board.set(demoBoard());
    await fixture.whenStable();
    const columns = [...el.querySelectorAll('mos-kanban-column')];
    expect(columns).toHaveLength(2);
    expect(columns[0]?.textContent).toContain('A Fazer');
    expect(columns[0]?.textContent).toContain('2');
    expect(columns[1]?.textContent).toContain('0 / 2');
    expect(el.querySelector('[data-item="1"]')?.textContent).toContain('Primeira');
  });

  it('reflete comandos do core (ponte de reatividade)', async () => {
    const fixture = await render();
    const board = demoBoard();
    host.board.set(board);
    await fixture.whenStable();
    board.execute({ type: 'moveItem', itemId: '1', to: { column: 'done' } });
    await fixture.whenStable();
    expect(
      el.querySelector('[data-column="done"] [data-item="1"]'),
    ).toBeTruthy();
  });

  it('usa o template custom de cartão quando projetado', async () => {
    const fixture = await render();
    host.useTemplate.set(true);
    host.board.set(demoBoard());
    await fixture.whenStable();
    expect(el.querySelector('.custom-card')?.textContent).toBe('Primeira!');
  });

  it('readOnly: pill visível e drags desabilitados', async () => {
    const fixture = await render();
    const board = demoBoard();
    host.board.set(board);
    board.execute({ type: 'setReadOnly', readOnly: true });
    await fixture.whenStable();
    expect(el.textContent).toContain('somente leitura');
    expect(el.querySelector('.mkb-readonly')).toBeTruthy();
  });

  it('emite itemMove espelhando o after:move do core', async () => {
    const fixture = await render();
    const board = demoBoard();
    host.board.set(board);
    await fixture.whenStable();
    const moves: string[] = [];
    const boardCmp = fixture.debugElement.children[0]!
      .componentInstance as MosKanbanBoard;
    boardCmp.itemMove.subscribe((ev) => moves.push(ev.item.id));
    board.execute({ type: 'moveItem', itemId: '2', to: { column: 'done' } });
    expect(moves).toEqual(['2']);
  });
});
