import { Component, signal, ChangeDetectionStrategy } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { createBoard, KanbanBoard } from '@mosaicoo/kanban/core';

import { MosKanbanCardDef } from '../card/kanban-card-def';
import { MosKanbanBoard } from './mos-kanban-board';

@Component({
  imports: [MosKanbanBoard, MosKanbanCardDef],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <mos-kanban-board
      [board]="board()"
      [loading]="loading()"
      [error]="error()"
      [itemActions]="actions()"
      (itemAction)="lastAction = $event.actionId + ':' + $event.item.id"
    >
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
  readonly actions = signal<{ id: string; label: string }[]>([]);
  lastAction = '';
}

const demoBoard = () =>
  createBoard({
    columns: [
      { id: 'todo', title: 'A Fazer' },
      { id: 'done', limit: 2 },
    ],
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
    expect(el.querySelector('[data-column="done"] [data-item="1"]')).toBeTruthy();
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

  it('com lanes: grade coluna × lane, células endereçáveis e headers', async () => {
    const fixture = await render();
    const board = createBoard({
      columns: ['fila', 'operando'],
      lanes: [{ id: 'T1', title: 'Terminal 1' }, { id: 'T2' }],
      items: [
        { id: 'n1', column: 'fila', lane: 'T1' },
        { id: 'n2', column: 'operando', lane: 'T2' },
      ],
    });
    host.board.set(board);
    await fixture.whenStable();
    expect(el.querySelectorAll('mos-kanban-cell')).toHaveLength(4);
    expect(el.querySelector('[data-lane-header="T1"]')?.textContent).toContain('Terminal 1');
    expect(el.querySelector('[data-column="fila"][data-lane="T1"] [data-item="n1"]')).toBeTruthy();
    expect(
      el.querySelector('[data-column="operando"][data-lane="T2"] [data-item="n2"]'),
    ).toBeTruthy();
  });

  it('agrupamento dinâmico: lanes derivadas somem/nascem com os valores', async () => {
    const fixture = await render();
    const board = createBoard({
      columns: ['fila'],
      lanes: { field: 'terminal' },
      items: [{ id: 'n1', column: 'fila', terminal: 'T1' }],
    });
    host.board.set(board);
    await fixture.whenStable();
    expect(el.querySelector('[data-lane-header="T1"]')).toBeTruthy();
    board.execute({ type: 'updateItem', itemId: 'n1', changes: { terminal: 'T9' } });
    await fixture.whenStable();
    expect(el.querySelector('[data-lane-header="T1"]')).toBeNull();
    expect(el.querySelector('[data-lane-header="T9"]')).toBeTruthy();
  });

  it('clique seleciona (e ctrl+clique alterna) refletindo no core', async () => {
    const fixture = await render();
    const board = demoBoard();
    host.board.set(board);
    await fixture.whenStable();
    (el.querySelector('[data-item="1"]') as HTMLElement).click();
    await fixture.whenStable();
    expect(board.state.selection).toEqual(['1']);
    expect(el.querySelector('[data-item="1"]')?.classList).toContain('is-selected');

    const card2 = el.querySelector('[data-item="2"]') as HTMLElement;
    card2.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true }));
    await fixture.whenStable();
    expect(board.state.selection).toEqual(['1', '2']);
  });

  it('menu contextual: abre com as ações, dispara itemAction e fecha', async () => {
    const fixture = await render();
    host.actions.set([{ id: 'open', label: 'Abrir' }]);
    host.board.set(demoBoard());
    await fixture.whenStable();
    const card = el.querySelector('[data-item="1"]') as HTMLElement;
    card.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 50, clientY: 60 }));
    await fixture.whenStable();
    const menuButton = el.querySelector('.mkb-menu button') as HTMLButtonElement;
    expect(menuButton?.textContent).toContain('Abrir');
    menuButton.click();
    await fixture.whenStable();
    expect(host.lastAction).toBe('open:1');
    expect(el.querySelector('.mkb-menu')).toBeNull();
  });

  it('teclado: Ctrl+setas movem o cartão (mesmo caminho de comando do mouse)', async () => {
    const fixture = await render();
    const board = demoBoard();
    host.board.set(board);
    await fixture.whenStable();
    const key = (id: string, key: string, init: KeyboardEventInit = {}) =>
      (el.querySelector(`[data-item="${id}"]`) as HTMLElement).dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, ...init }),
      );

    key('1', 'ArrowRight', { ctrlKey: true }); // todo → done
    await fixture.whenStable();
    expect(board.getItem('1')?.['column']).toBe('done');
    expect(el.textContent).toContain('Primeira movido para done');

    key('2', 'ArrowDown', { ctrlKey: true }); // única na célula: no-op
    await fixture.whenStable();
    expect(board.itemsIn('todo').map((i) => i.id)).toEqual(['2']);

    // foco volta ao cartão movido
    await new Promise((r) => setTimeout(r, 1));
    expect((document.activeElement as HTMLElement)?.dataset['item']).toBe('1');
  });

  it('teclado: reordena com Ctrl+↑ e anuncia recusa (WIP)', async () => {
    const fixture = await render();
    const board = createBoard({
      columns: [{ id: 'a' }, { id: 'b', limit: 0 }],
      items: [
        { id: 'x', column: 'a', title: 'Xis' },
        { id: 'y', column: 'a', title: 'Ípsilon' },
      ],
    });
    host.board.set(board);
    await fixture.whenStable();
    const key = (id: string, key: string) =>
      (el.querySelector(`[data-item="${id}"]`) as HTMLElement).dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, ctrlKey: true }),
      );

    key('y', 'ArrowUp');
    await fixture.whenStable();
    expect(board.itemsIn('a').map((i) => i.id)).toEqual(['y', 'x']);

    key('y', 'ArrowRight'); // b tem limit 0
    await fixture.whenStable();
    expect(board.getItem('y')?.['column']).toBe('a');
    expect(el.textContent).toContain('Movimento recusado: wip-limit');
  });

  it('teclado: setas SEM Ctrl navegam o foco entre células', async () => {
    const fixture = await render();
    host.board.set(demoBoard());
    await fixture.whenStable();
    const card1 = el.querySelector('[data-item="1"]') as HTMLElement;
    card1.focus();
    card1.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect((document.activeElement as HTMLElement)?.dataset['item']).toBe('2');
  });

  it('a11y: células são listbox e cartões options', async () => {
    const fixture = await render();
    host.board.set(demoBoard());
    await fixture.whenStable();
    expect(el.querySelector('[role="listbox"]')).toBeTruthy();
    expect(el.querySelector('[role="option"][data-item="1"]')).toBeTruthy();
    expect(el.querySelector('[aria-live="polite"]')).toBeTruthy();
  });

  it('emite itemMove espelhando o after:move do core', async () => {
    const fixture = await render();
    const board = demoBoard();
    host.board.set(board);
    await fixture.whenStable();
    const moves: string[] = [];
    const boardCmp = fixture.debugElement.children[0]!.componentInstance as MosKanbanBoard;
    boardCmp.itemMove.subscribe((ev) => moves.push(ev.item.id));
    board.execute({ type: 'moveItem', itemId: '2', to: { column: 'done' } });
    expect(moves).toEqual(['2']);
  });
});
